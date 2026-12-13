import { createHmac, randomUUID } from "node:crypto";
import { requestSchema, type RoomEvent } from "../rpg/room";
import { readBoundedJson } from "./body";
import { changeRoom, roomCode, ttl, type Room } from "./room";

function config() {
  const env = process.env;
  const url = new URL(
    env["UPSTASH_REDIS_REST_URL"] || env["UPSTASH_REDIS_REST_KV_REST_API_URL"] || "",
  );
  const token = env["UPSTASH_REDIS_REST_TOKEN"] || env["UPSTASH_REDIS_REST_KV_REST_API_TOKEN"];
  if (!token || !url.hostname.endsWith(".upstash.io")) throw Error();
  return { base: "https://" + url.hostname, token, ably: env["ABLY_API_KEY"]?.trim() };
}
type Config = ReturnType<typeof config>;
async function redis(c: Config, ...command: (string | number)[]) {
  const response = await fetch(c.base, {
    method: "POST",
    body: JSON.stringify(command),
    redirect: "error",
    signal: AbortSignal.timeout(5000),
    headers: { Authorization: "Bearer " + c.token, "Content-Type": "application/json" },
  });
  const data = await readBoundedJson(response, 256 * 1024);
  if (!response.ok || !data || typeof data !== "object" || !("result" in data)) throw Error();
  return data.result;
}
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
      exp: iat + 300,
      "x-ably-clientId": id,
      "x-ably-capability": JSON.stringify({ [channel]: ["subscribe"] }),
    });
  return payload + "." + createHmac("sha256", secret).update(payload).digest("base64url");
}
async function publish(c: Config, channel: string, event: RoomEvent) {
  const data = JSON.stringify(event);
  if (!c.ably) {
    await redis(c, "PUBLISH", channel, data);
    return;
  }
  const res = await fetch("https://main.realtime.ably.net/channels/" + channel + "/messages", {
    method: "POST",
    headers: {
      Authorization: "Basic " + Buffer.from(c.ably).toString("base64"),
      "X-Ably-ClientId": Buffer.from("grimorio-server").toString("base64"),
      "Content-Type": "application/json",
    },
    redirect: "error",
    body: JSON.stringify({ name: "room", data }),
    signal: AbortSignal.timeout(5000),
  });
  if (!res.ok) throw Error();
}
const compareAndSet = `
if (redis.call('GET',KEYS[1]) or '') ~= ARGV[1] then return 0 end
if ARGV[2] == '' then redis.call('DEL',KEYS[1])
else redis.call('SET',KEYS[1],ARGV[2],'EX',ARGV[3]) end
return 1`;
const rate = `local hits=redis.call('INCR',KEYS[1])
if hits==1 then redis.call('EXPIRE',KEYS[1],60) end
return hits`;
const error = (message: string) => Response.json({ ok: false, error: message });
export async function roomApi(request: Request) {
  const parsed = requestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return error("Confira o código, os campos e os valores dos dados.");
  const input = parsed.data;
  try {
    const c = config();
    const prefix = "grimorio:room:" + (process.env["VERCEL_ENV"] || "local") + ":";
    const ip = request.headers.get("x-vercel-forwarded-for") || "local";
    const entry = input.action === "create" || input.action === "join";
    const bucket = createHmac("sha256", c.token).update(ip).digest("hex");
    if (
      Number(await redis(c, "EVAL", rate, 1, prefix + (entry ? "entry:" : "action:") + bucket)) >
      (entry ? 30 : 360)
    )
      return error("Muitas solicitações. Aguarde um minuto.");
    for (let i = 0; i < 6; i++) {
      const code = input.action === "create" ? roomCode() : input.code;
      const key = prefix + code;
      const raw = input.action === "create" ? null : await redis(c, "GET", key);
      if (!raw && input.action !== "create")
        return Response.json({
          ok: false,
          error: "Sala encerrada ou código inválido.",
          ended: true,
        });
      const room: Room =
        typeof raw === "string"
          ? JSON.parse(raw)
          : {
              seats: [],
              limit: input.action === "create" ? input.limit : 0,
              channel: randomUUID(),
              password: "",
              version: 0,
            };
      const before = room.channel;
      const { reply, write, events } = changeRoom(room, code, input, c.token);
      if (!reply.ok) return Response.json(reply);
      if (write) {
        const next = reply.state.members.length ? JSON.stringify(room) : "";
        if (!(await redis(c, "EVAL", compareAndSet, 1, key, String(raw ?? ""), next, ttl)))
          continue;
      }
      for (const event of events) {
        if (event.kind === "state") {
          // Presence is also reconciled on every heartbeat.
          if (reply.state.members.length && input.action !== "create")
            await publish(c, before, event).catch(() => undefined);
        } else await publish(c, room.channel, event);
      }
      if (input.action === "listen") {
        if (c.ably) reply.token = signToken(c.ably, room.channel, reply.session.id);
        else {
          const stream = await fetch(c.base + "/subscribe/" + room.channel, {
            method: "POST",
            headers: { Authorization: "Bearer " + c.token, Accept: "text/event-stream" },
            redirect: "error",
            signal: AbortSignal.any([request.signal, AbortSignal.timeout(240000)]),
          });
          if (!stream.ok || !stream.body) throw Error();
          return new Response(stream.body, {
            headers: { "Content-Type": "text/event-stream", "X-Accel-Buffering": "no" },
          });
        }
      }
      return Response.json(reply);
    }
    return error("Sala ocupada. Tente novamente.");
  } catch {
    return error("Serviço de salas indisponível. Tente novamente em instantes.");
  }
}
