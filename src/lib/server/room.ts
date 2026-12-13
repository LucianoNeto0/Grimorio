import { createHash, createHmac, randomInt, randomUUID } from "node:crypto";
import {
  resolveRoll,
  type RoomState,
  type RoomRequest,
  type RoomEvent,
  type Member,
  type Reply,
} from "../rpg/room";

type Seat = Member & { proof: string; seen: number };
export type Room = {
  channel: string;
  limit: number;
  password: string;
  seats: Seat[];
  version: number;
};
export const ttl = 75;
export function roomCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return Array.from({ length: 6 }, () => alphabet[randomInt(alphabet.length)]).join("");
}
const hash = (value: string) => createHash("sha256").update(value).digest("hex");
export function publicState(room: Room): RoomState {
  return {
    limit: room.limit,
    locked: !!room.password,
    version: room.version,
    members: room.seats
      .filter((s) => s.seen)
      .map(({ id, nickname, characters, avatar }) => ({ id, nickname, characters, avatar })),
  };
}
type Change = { reply: Reply; events: RoomEvent[]; write: boolean };
function fail(error: string, flags: { ended?: boolean; duplicate?: boolean } = {}): Change {
  return { reply: { ok: false, error, ...flags }, events: [], write: false };
}
// Runs on a private snapshot. Only the successful compare-and-set may publish events.
export function changeRoom(
  room: Room,
  code: string,
  input: RoomRequest,
  pepper: string,
  now = Date.now(),
): Change {
  const seal = (value: string) =>
    value
      ? createHmac("sha256", pepper)
          .update(code + ":" + value)
          .digest("hex")
      : "";
  const events: RoomEvent[] = [];
  const oldMaster = room.seats.find((s) => s.seen)?.id;
  let notice = "";
  for (const s of room.seats) {
    if (s.seen && now - s.seen >= ttl * 1000) {
      s.seen = 0;
      notice = "Participante desconectado.";
    }
  }
  const active = room.seats.filter((s) => s.seen);
  const secret = "secret" in input ? input.secret : randomUUID();
  const proof = hash(secret);
  let seat = room.seats.find((s) => s.proof === proof);
  if (input.action !== "create" && !active.length)
    return fail("Sala encerrada ou código inválido.", { ended: true });
  if (input.action === "create" || input.action === "join") {
    if (input.action === "create") room.password = seal(input.password);
    if (seal(input.password) !== room.password) return fail("Senha incorreta.");
    if (active.length >= room.limit) return fail("A sala está cheia.");
    if (
      input.action === "join" &&
      !input.acceptDuplicate &&
      active.some((s) => s.nickname.toLowerCase() === input.nickname.toLowerCase())
    )
      return fail("Já existe alguém com esse apelido. Troque ou confirme para continuar.", {
        duplicate: true,
      });
    seat = { id: randomUUID(), proof, seen: now, nickname: input.nickname, ...input.profile };
    room.seats.push(seat);
    notice = seat.nickname + " entrou.";
  } else {
    if (!seat) return fail("Você saiu ou foi removido da sala.", { ended: true });
    if (!seat.seen && input.action !== "leave") {
      if (active.length >= room.limit) return fail("A sala está cheia.", { ended: true });
      room.seats = room.seats.filter((s) => s !== seat);
      room.seats.push(seat);
      notice = seat.nickname + " voltou.";
    }
    seat.seen = now;
    if ((input.action === "kick" || input.action === "password") && seat.id !== active[0]?.id)
      return fail("Somente o mestre pode fazer isso.");
    const author = { id: randomUUID(), nickname: seat.nickname, character: seat.characters[0]! };
    switch (input.action) {
      case "kick":
      case "leave": {
        const target = input.action === "kick" ? room.seats.find((s) => s.id === input.id) : seat;
        if (!target || (input.action === "kick" && seat === target))
          return fail("Participante inválido.");
        room.seats = room.seats.filter((s) => s !== target);
        notice = target.nickname + (input.action === "leave" ? " saiu." : " foi removido.");
        room.channel = randomUUID();
        break;
      }
      case "password":
        room.password = seal(input.password);
        notice = room.password ? "Senha atualizada." : "Senha removida.";
        break;
      case "profile":
        if (
          seat.avatar === input.profile.avatar &&
          JSON.stringify(seat.characters) === JSON.stringify(input.profile.characters)
        )
          break;
        Object.assign(seat, input.profile);
        notice = seat.nickname + " atualizou os personagens.";
        break;
      case "chat":
        events.push({ ...author, kind: "chat", text: input.text });
        break;
      case "roll":
        events.push({
          ...author,
          kind: "roll",
          result: resolveRoll(input.roll, (n) => randomInt(1, n + 1)),
        });
        break;
    }
  }
  // Retain a bounded number of disconnected seats for automatic reconnection.
  room.seats = [
    ...room.seats.filter((s) => s.seen),
    ...room.seats.filter((s) => !s.seen).slice(-15),
  ];
  if (notice) room.version++;
  const state = publicState(room);
  if (oldMaster && state.members.length && state.members[0]?.id !== oldMaster)
    notice += " " + state.members[0]!.nickname + " assumiu como mestre.";
  if (notice) events.unshift({ kind: "state", state, notice });
  return {
    reply: { ok: true, session: { code, secret, id: seat.id }, channel: room.channel, state },
    events,
    write: !!notice || input.action === "pulse",
  };
}
