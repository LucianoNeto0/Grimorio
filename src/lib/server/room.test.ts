import { describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { changeRoom, publicState, type Room, ttl } from "./room";
import { signToken } from "./room-api";
import { requestSchema, resolveRoll, type Reply, type RoomRequest } from "../rpg/room";

const code = "G7R2MO";
const player = {
  nickname: "Lia",
  password: "senha",
  profile: { characters: ["Kael"], avatar: "" },
};
const join = { action: "join" as const, ...player, code, acceptDuplicate: false };
function success(reply: Reply) {
  if (!reply.ok) throw Error(reply.error);
  return reply.session;
}
function setup(limit = 3) {
  const room: Room = { channel: randomUUID(), limit, seats: [], version: 0, password: "" };
  const act = (input: RoomRequest, time = 1000) => {
    const copy = structuredClone(room);
    const change = changeRoom(copy, code, input, "test", time);
    if (change.write) Object.assign(room, copy);
    return change.reply;
  };
  const master = success(act({ action: "create", ...player, limit }));
  return { room, act, master };
}
describe("salas temporárias", () => {
  it("confere senha, duplicidade, limite e privacidade", () => {
    const { act, room, master } = setup(2);
    expect(act({ ...join, password: "errada" })).toMatchObject({ ok: false });
    expect(act(join)).toMatchObject({ duplicate: true });
    const second = success(act({ ...join, acceptDuplicate: true }));
    expect(act({ ...join, nickname: "Rui" })).toMatchObject({ ok: false });
    const state = JSON.stringify(publicState(room));
    for (const value of [master.secret, second.secret, "senha", "proof", "password"])
      expect(state).not.toContain(value);
    expect(room.password).not.toEqual("senha");
  });
  it("restringe poderes e troca o canal ao expulsar", () => {
    const { act, room, master } = setup();
    const second = success(act({ ...join, nickname: "Bia" }));
    const old = room.channel;
    expect(act({ ...second, action: "password", password: "" }).ok).toBe(false);
    expect(act({ ...second, action: "kick", id: master.id }).ok).toBe(false);
    expect(act({ ...master, action: "password", password: "" }).ok).toBe(true);
    expect(act({ ...master, action: "kick", id: second.id }).ok).toBe(true);
    expect(room.channel).not.toBe(old);
    expect(act({ ...second, action: "pulse" })).toMatchObject({ ended: true });
  });
  it("promove por ordem de chegada, aceita reconexão e encerra vazia", () => {
    const { act, room, master } = setup();
    const second = success(act({ ...join, nickname: "Bia" }, 5000));
    const third = success(act({ ...join, nickname: "Caio" }, 7000));
    const now = 1000 + ttl * 1000;
    act({ ...third, action: "pulse" }, now);
    expect(publicState(room).members[0]?.id).toBe(second.id);
    act({ ...master, action: "pulse" }, now);
    expect(publicState(room).members.map((x) => x.id)).toEqual([second.id, third.id, master.id]);
    for (const s of [second, third, master]) act({ ...s, action: "leave" }, now);
    expect(act(join, now)).toMatchObject({ ended: true });
  });
  it("não inclui chat ou rolagens no estado", () => {
    const { room, act, master } = setup();
    const before = JSON.stringify(room);
    act({ ...master, action: "chat", text: "olá" });
    act({ ...master, action: "roll", roll: { mode: "normal", sides: 20, mod: 2, count: 5 } });
    expect(JSON.stringify(room)).toBe(before);
  });
  it("limita o token à leitura da sala por cinco minutos", () => {
    const token = signToken("demo.key:secret", "teste", "me");
    const body = JSON.parse(Buffer.from(token.split(".")[1]!, "base64url").toString());
    expect(JSON.parse(body["x-ably-capability"])).toEqual({ teste: ["subscribe"] });
    expect(body.exp - body.iat).toBe(300);
  });
  it("limita dados, jogadores e fichas na entrada", () => {
    expect(
      requestSchema.safeParse({ ...join, profile: { avatar: "", characters: Array(6).fill("A") } })
        .success,
    ).toBe(false);
    expect(requestSchema.safeParse({ ...player, action: "create", limit: 16 }).success).toBe(false);
    expect(
      requestSchema.safeParse({
        action: "roll",
        code,
        secret: randomUUID(),
        roll: { count: 100, sides: 20, mod: 0, mode: "adv" },
      }).success,
    ).toBe(false);
  });
  it.each([
    ["adv", 18],
    ["dis", 7],
    ["normal", 25],
  ] as const)("calcula %s no servidor", (mode, kept) => {
    const dice = [7, 18];
    expect(
      resolveRoll({ mode, count: 2, sides: 20, mod: -2, test: "FOR" }, () => dice.shift()!),
    ).toMatchObject({ dice: [7, 18], kept, total: kept - 2 });
  });
});
