import { createHmac, randomBytes, randomInt, scryptSync, timingSafeEqual } from "node:crypto";
import type { RoomState } from "../rpg/room";

export function roomCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return Array.from({ length: 6 }, () => alphabet[randomInt(alphabet.length)]).join("");
}

export function channelFor(code: string, environment = process.env["VERCEL_ENV"] || "local") {
  return "grimorio:room:" + environment + ":" + code;
}

// A senha é uma barreira leve: o verificador scrypt viaja na presença do
// Ably para o servidor conferir a entrada sem guardar estado da sala.
// O custo alto do scrypt dificulta força bruta offline contra o verificador.
const SCRYPT = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
export function makeVerifier(password: string) {
  if (!password) return "";
  const salt = randomBytes(16);
  const hash = scryptSync(password, salt, 32, SCRYPT);
  return [
    "scrypt",
    SCRYPT.N,
    SCRYPT.r,
    SCRYPT.p,
    salt.toString("base64url"),
    hash.toString("base64url"),
  ].join("$");
}

export function verifyPassword(password: string, verifier: string) {
  if (!verifier) return password === "";
  const parts = verifier.split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt") return false;
  const [, n, r, p, salt, expected] = parts;
  try {
    const hash = scryptSync(password, Buffer.from(salt!, "base64url"), 32, {
      N: Number(n),
      r: Number(r),
      p: Number(p),
      maxmem: SCRYPT.maxmem,
    });
    const wanted = Buffer.from(expected!, "base64url");
    return hash.length === wanted.length && timingSafeEqual(hash, wanted);
  } catch {
    return false;
  }
}

export const TOKEN_TTL_SECONDS = 30 * 60;
export function signToken(key: string, channel: string, id: string) {
  const [kid, secret] = key.split(":");
  if (!kid || !secret) throw Error();
  const encode = (v: unknown) => Buffer.from(JSON.stringify(v)).toString("base64url");
  const iat = Math.floor(Date.now() / 1000);
  const payload =
    encode({ alg: "HS256", typ: "JWT", kid }) +
    "." +
    encode({
      iat,
      exp: iat + TOKEN_TTL_SECONDS,
      "x-ably-clientId": id,
      "x-ably-capability": JSON.stringify({
        [channel]: ["publish", "subscribe", "presence"],
      }),
    });
  return payload + "." + createHmac("sha256", secret).update(payload).digest("base64url");
}

export type Admission = { ok: true } | { ok: false; error: string; duplicate?: boolean };

// Limite e apelido duplicado são conferidos contra a presença atual do Ably
// antes de emitir o token. Sem trava distribuída, duas entradas simultâneas
// podem passar; o cliente confere de novo ao entrar e sai se exceder o limite.
export function checkAdmission(
  state: RoomState,
  nickname: string,
  acceptDuplicate: boolean,
): Admission {
  if (state.members.length >= state.limit) return { ok: false, error: "A sala está cheia." };
  if (
    !acceptDuplicate &&
    state.members.some((m) => m.nickname.toLowerCase() === nickname.toLowerCase())
  )
    return {
      ok: false,
      error: "Já existe alguém com esse apelido. Troque ou confirme para continuar.",
      duplicate: true,
    };
  return { ok: true };
}
