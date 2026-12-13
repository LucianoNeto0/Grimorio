import { randomInt, randomUUID } from "node:crypto";
import {
  presenceDataSchema,
  requestSchema,
  resolveRoll,
  stateFromPresence,
  type PresenceItem,
  type Reply,
  type RoomEvent,
} from "../rpg/room";
import { readBoundedJson } from "./body";
import {
  channelFor,
  checkAdmission,
  makeVerifier,
  roomCode,
  signToken,
  verifyPassword,
} from "./room";

const ABLY_BASE = "https://main.realtime.ably.net";

function ablyKey() {
  const key = process.env["ABLY_API_KEY"]?.trim();
  if (!key || !key.includes(":"))
    throw Error("ABLY_API_KEY ausente ou fora do formato esperado no servidor.");
  return key;
}

async function ably(path: string, init: RequestInit = {}) {
  const response = await fetch(ABLY_BASE + path, {
    ...init,
    redirect: "error",
    signal: AbortSignal.timeout(5000),
    headers: {
      Authorization: "Basic " + Buffer.from(ablyKey()).toString("base64"),
      // A consulta de presença exige cliente identificado; sem este cabeçalho
      // o Ably recusa com o erro 40161. O mesmo identificador marca as
      // publicações do servidor, que os clientes usam para reconhecer as
      // rolagens oficiais da sala.
      "X-Ably-ClientId": Buffer.from("grimorio-server").toString("base64"),
      Accept: "application/json",
      ...init.headers,
    },
  });
  if (!response.ok) {
    // O detalhe vai só para o log do servidor, sem chave nem código da sala,
    // para a causa aparecer nos logs da Vercel em vez de sumir no erro genérico.
    const body = await response.text().catch(() => "");
    let detail = body.slice(0, 300);
    try {
      const parsed = JSON.parse(body) as { error?: { code?: number; message?: string } };
      if (parsed.error) detail = `código ${parsed.error.code}: ${parsed.error.message}`;
    } catch {
      // Corpo não JSON: fica o trecho bruto acima.
    }
    const operation = path.includes("/presence") ? "consulta de presença" : "publicação";
    throw Error(`Ably recusou a ${operation} (HTTP ${response.status}): ${detail}`);
  }
  return response;
}

// A presença atual do canal é a única fonte de participantes e configuração.
// Nada da sala é guardado no servidor nem no Upstash.
async function presence(channel: string): Promise<PresenceItem[]> {
  const response = await ably("/channels/" + encodeURIComponent(channel) + "/presence?limit=100");
  const data = await readBoundedJson(response, 256 * 1024);
  if (!Array.isArray(data)) throw Error("Resposta de presença do Ably fora do formato esperado.");
  const items: PresenceItem[] = [];
  for (const raw of data) {
    if (!raw || typeof raw !== "object") continue;
    const item = raw as { clientId?: unknown; data?: unknown };
    if (typeof item.clientId !== "string") continue;
    const payload = typeof item.data === "string" ? safeParse(item.data) : item.data;
    const parsed = presenceDataSchema.safeParse(payload);
    if (parsed.success) items.push({ id: item.clientId, data: parsed.data });
  }
  return items;
}

function safeParse(value: string) {
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

async function publish(channel: string, event: RoomEvent) {
  await ably("/channels/" + encodeURIComponent(channel) + "/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ name: "room", data: event }),
  });
}

// Limite de abuso em memória por instância. Não é estado da sala e não usa
// Upstash, que fica isolado na contagem do limite da IA por IP.
const hits = new Map<string, { count: number; reset: number }>();
function rateLimited(bucket: string, limit: number) {
  const now = Date.now();
  if (hits.size > 10000) {
    for (const [key, value] of hits) if (value.reset <= now) hits.delete(key);
  }
  const current = hits.get(bucket);
  if (!current || current.reset <= now) {
    hits.set(bucket, { count: 1, reset: now + 60_000 });
    return false;
  }
  current.count++;
  return current.count > limit;
}

const error = (message: string, flags: { duplicate?: boolean; ended?: boolean } = {}) =>
  Response.json({ ok: false, error: message, ...flags } satisfies Reply);

export async function roomApi(request: Request) {
  const parsed = requestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return error("Confira o código, os campos e os valores dos dados.");
  const input = parsed.data;
  try {
    const key = ablyKey();
    const ip = request.headers.get("x-vercel-forwarded-for") || "local";
    const entry = input.action === "create" || input.action === "join";
    if (rateLimited((entry ? "entry:" : "action:") + ip, entry ? 30 : 360))
      return error("Muitas solicitações. Aguarde um minuto.");

    if (input.action === "create") {
      for (let attempt = 0; attempt < 6; attempt++) {
        const code = roomCode();
        const channel = channelFor(code);
        if ((await presence(channel)).length) continue;
        const id = randomUUID();
        const room = {
          name: input.roomName?.trim() ?? "",
          limit: input.limit,
          verifier: makeVerifier(input.password),
        };
        return Response.json({
          ok: true,
          action: "create",
          joined: {
            code,
            id,
            channel,
            token: signToken(key, channel, id),
            nickname: input.nickname,
            profile: input.profile,
            joinedAt: Date.now(),
            created: true,
            room,
          },
        } satisfies Reply);
      }
      return error("Sala ocupada. Tente novamente.");
    }

    const channel = channelFor(input.code);
    const current = stateFromPresence(await presence(channel));
    if (!current) return error("Sala encerrada ou código inválido.", { ended: true });
    const { state, config } = current;

    switch (input.action) {
      case "join": {
        if (!verifyPassword(input.password, config.verifier)) return error("Senha incorreta.");
        const admission = checkAdmission(state, input.nickname, input.acceptDuplicate);
        if (!admission.ok)
          return error(admission.error, admission.duplicate ? { duplicate: true } : {});
        const id = randomUUID();
        return Response.json({
          ok: true,
          action: "join",
          joined: {
            code: input.code,
            id,
            channel,
            token: signToken(key, channel, id),
            nickname: input.nickname,
            profile: input.profile,
            joinedAt: Date.now(),
            created: false,
            room: config,
          },
        } satisfies Reply);
      }
      case "token": {
        // Renovação só para quem continua presente; senha e limite não são
        // reconferidos para não derrubar quem já está na sala.
        if (!state.members.some((m) => m.id === input.id))
          return error("Você saiu ou foi removido da sala.", { ended: true });
        return Response.json({
          ok: true,
          action: "token",
          token: signToken(key, channel, input.id),
        } satisfies Reply);
      }
      case "password": {
        if (state.members[0]?.id !== input.id) return error("Somente o mestre pode fazer isso.");
        return Response.json({
          ok: true,
          action: "password",
          verifier: makeVerifier(input.password),
        } satisfies Reply);
      }
      case "roll": {
        const member = state.members.find((m) => m.id === input.id);
        if (!member) return error("Você saiu ou foi removido da sala.", { ended: true });
        await publish(channel, {
          id: randomUUID(),
          sender: member.id,
          nickname: member.nickname,
          character:
            input.character && member.characters.includes(input.character)
              ? input.character
              : member.characters[0]!,
          kind: "roll",
          at: Date.now(),
          result: resolveRoll(input.roll, (n) => randomInt(1, n + 1)),
        });
        return Response.json({ ok: true, action: "roll" } satisfies Reply);
      }
    }
  } catch (cause) {
    console.error("[sala]", cause instanceof Error ? cause.message : cause);
    return error("Serviço de salas indisponível. Tente novamente em instantes.");
  }
}
