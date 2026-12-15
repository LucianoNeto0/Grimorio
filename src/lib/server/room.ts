import {
  createHash,
  createHmac,
  randomBytes,
  randomInt,
  scryptSync,
  timingSafeEqual,
} from "node:crypto";
import type { IdentityProof, PresenceItem, RoomState } from "../rpg/room";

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
  // Os parâmetros são fixos, os mesmos que o servidor gera. O verificador
  // viaja na presença e pode ser adulterado; aceitar parâmetros vindos dele
  // deixaria um participante impor custo de CPU a cada tentativa de entrada.
  if (Number(n) !== SCRYPT.N || Number(r) !== SCRYPT.r || Number(p) !== SCRYPT.p) return false;
  try {
    const saltBytes = Buffer.from(salt!, "base64url");
    const wanted = Buffer.from(expected!, "base64url");
    if (saltBytes.length !== 16 || wanted.length !== 32) return false;
    const hash = scryptSync(password, saltBytes, 32, SCRYPT);
    return timingSafeEqual(hash, wanted);
  } catch {
    return false;
  }
}

// Identidade do participante: na entrada o servidor gera um segredo de sessão
// e devolve só para aquele cliente. A presença carrega o hash do segredo e
// uma assinatura HMAC sobre código da sala, id, joinedAt definido pelo
// servidor e hash. A chave de assinatura é derivada da ABLY_API_KEY, que já
// vive só no servidor, então não nasce segredo novo em variável de ambiente.
// Sem a assinatura válida, joinedAt adulterado e prova copiada não valem
// para ordem, mestre nem configuração; sem o segredo, ninguém age em nome
// de outro participante.
function identityKey(ablyKey: string) {
  const secret = ablyKey.split(":")[1];
  if (!secret) throw Error();
  return createHash("sha256")
    .update("grimorio-room-identity-v1:" + secret)
    .digest();
}

export function secretHash(secret: string) {
  return createHash("sha256").update(secret).digest("hex");
}

function signIdentity(ablyKey: string, code: string, id: string, joinedAt: number, hash: string) {
  return createHmac("sha256", identityKey(ablyKey))
    .update(JSON.stringify([code, id, joinedAt, hash]))
    .digest("base64url");
}

export function issueIdentity(ablyKey: string, code: string, id: string, joinedAt: number) {
  const secret = randomBytes(32).toString("base64url");
  const hash = secretHash(secret);
  const proof: IdentityProof = { hash, sig: signIdentity(ablyKey, code, id, joinedAt, hash) };
  return { secret, proof };
}

export function verifyIdentity(ablyKey: string, code: string, item: PresenceItem) {
  const proof = item.data.proof;
  if (!proof) return false;
  const expected = Buffer.from(
    signIdentity(ablyKey, code, item.id, item.data.joinedAt, proof.hash),
  );
  const given = Buffer.from(proof.sig);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

// Confere o segredo apresentado contra o hash da prova já assinada. Só passa
// quem recebeu o segredo na entrada; o id sozinho, visível para a sala, não
// autoriza ação nenhuma.
export function checkSecret(item: PresenceItem, secret: string) {
  const proof = item.data.proof;
  if (!proof) return false;
  const expected = Buffer.from(proof.hash, "hex");
  const given = Buffer.from(secretHash(secret), "hex");
  return expected.length === given.length && timingSafeEqual(expected, given);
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
