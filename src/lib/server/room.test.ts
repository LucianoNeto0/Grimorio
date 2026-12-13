import { afterEach, describe, expect, it, vi } from "vitest";
import { requestSchema, resolveRoll, stateFromPresence, type PresenceData } from "../rpg/room";
import { channelFor, checkAdmission, makeVerifier, signToken, verifyPassword } from "./room";
import { roomApi } from "./room-api";

const code = "G7R2MO";
const profile = { characters: ["Kael"], avatar: "" };
function presenceData(over: Partial<PresenceData> = {}): PresenceData {
  return {
    nickname: "Lia",
    joinedAt: 1000,
    room: { name: "A cripta esquecida", limit: 2, verifier: "" },
    ...profile,
    ...over,
  };
}

describe("sala com presença do Ably", () => {
  it("ordena por entrada, deduplica e usa a configuração do mestre", () => {
    const current = stateFromPresence([
      {
        id: "b",
        data: presenceData({
          nickname: "Bia",
          joinedAt: 2000,
          room: { name: "Outra sala", limit: 15, verifier: "x" },
        }),
      },
      { id: "a", data: presenceData() },
      { id: "a", data: presenceData({ joinedAt: 3000 }) },
    ]);
    expect(current?.state.members.map((m) => m.id)).toEqual(["a", "b"]);
    expect(current?.state).toMatchObject({ name: "A cripta esquecida", limit: 2, locked: false });
    expect(stateFromPresence([])).toBeNull();
  });

  it("confere limite e apelido duplicado antes do token", () => {
    const current = stateFromPresence([{ id: "a", data: presenceData() }])!;
    expect(checkAdmission(current.state, "lia", false)).toMatchObject({ duplicate: true });
    expect(checkAdmission(current.state, "lia", true)).toEqual({ ok: true });
    const full = stateFromPresence([
      { id: "a", data: presenceData() },
      { id: "b", data: presenceData({ nickname: "Bia", joinedAt: 2000 }) },
    ])!;
    expect(checkAdmission(full.state, "Caio", false).ok).toBe(false);
  });

  it("verifica senha com scrypt sem guardar texto puro", () => {
    const verifier = makeVerifier("senha");
    expect(verifier).not.toContain("senha");
    expect(verifyPassword("senha", verifier)).toBe(true);
    expect(verifyPassword("errada", verifier)).toBe(false);
    expect(makeVerifier("")).toBe("");
    expect(verifyPassword("", "")).toBe(true);
    expect(verifyPassword("x", "")).toBe(false);
  });

  it("limita o token ao canal da sala por trinta minutos", () => {
    const channel = channelFor(code, "production");
    const token = signToken("demo.key:secret", channel, "me");
    const body = JSON.parse(Buffer.from(token.split(".")[1]!, "base64url").toString());
    expect(channel).toBe("grimorio:room:production:G7R2MO");
    expect(JSON.parse(body["x-ably-capability"])).toEqual({
      [channel]: ["publish", "subscribe", "presence"],
    });
    expect(body["x-ably-clientId"]).toBe("me");
    expect(body.exp - body.iat).toBe(1800);
  });

  it("limita dados, jogadores e fichas na entrada", () => {
    const join = {
      action: "join",
      nickname: "Lia",
      password: "",
      profile,
      code,
      acceptDuplicate: false,
    };
    expect(
      requestSchema.safeParse({ ...join, profile: { avatar: "", characters: Array(6).fill("A") } })
        .success,
    ).toBe(false);
    expect(
      requestSchema.safeParse({
        action: "create",
        nickname: "Lia",
        password: "",
        profile,
        limit: 16,
      }).success,
    ).toBe(false);
    expect(
      requestSchema.safeParse({
        action: "create",
        nickname: "Lia",
        password: "",
        profile,
        limit: 8,
        roomName: "x".repeat(49),
      }).success,
    ).toBe(false);
    expect(
      requestSchema.safeParse({
        action: "roll",
        code,
        id: "00000000-0000-4000-8000-000000000000",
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

describe("endpoint da sala sem Upstash", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  function mockAbly(members: { clientId: string; data: PresenceData }[]) {
    const calls: { url: string; init: RequestInit | undefined }[] = [];
    vi.stubEnv("ABLY_API_KEY", "demo.key:secret");
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        calls.push({ url, init });
        if (url.endsWith("/presence?limit=100")) return Response.json(members);
        if (url.endsWith("/messages")) return Response.json({ serial: "1" });
        throw Error("unexpected " + url);
      }),
    );
    return calls;
  }
  const post = (body: unknown) =>
    roomApi(
      new Request("https://grimorio.example/api/sala", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      }),
    );

  it("cria sala só com Ably e devolve token e verificador", async () => {
    const calls = mockAbly([]);
    const reply = await (
      await post({
        action: "create",
        nickname: "Lia",
        password: "senha",
        profile,
        limit: 8,
        roomName: "  A cripta esquecida  ",
      })
    ).json();
    expect(reply).toMatchObject({ ok: true, action: "create" });
    expect(reply.joined).toMatchObject({
      created: true,
      room: { name: "A cripta esquecida", limit: 8 },
    });
    expect(reply.joined.room.verifier).not.toContain("senha");
    expect(reply.joined.token).toBeTruthy();
    expect(calls.every((c) => c.url.includes("ably.net"))).toBe(true);
  });

  it("barra senha errada, duplicidade e sala cheia na entrada", async () => {
    const verifier = makeVerifier("senha");
    mockAbly([
      {
        clientId: "a",
        data: presenceData({ room: { name: "A cripta esquecida", limit: 2, verifier } }),
      },
    ]);
    const join = { action: "join", nickname: "Bia", profile, code, acceptDuplicate: false };
    expect(await (await post({ ...join, password: "errada" })).json()).toMatchObject({
      ok: false,
      error: "Senha incorreta.",
    });
    expect(
      await (await post({ ...join, nickname: "lia", password: "senha" })).json(),
    ).toMatchObject({ ok: false, duplicate: true });
    const joined = await (await post({ ...join, password: "senha" })).json();
    expect(joined).toMatchObject({
      ok: true,
      action: "join",
      joined: { created: false, room: { name: "A cripta esquecida" } },
    });
  });

  it("renova token só de quem está presente e rola no servidor", async () => {
    const id = "00000000-0000-4000-8000-000000000001";
    const calls = mockAbly([{ clientId: id, data: presenceData() }]);
    expect(await (await post({ action: "token", code, id })).json()).toMatchObject({
      ok: true,
      action: "token",
    });
    expect(
      await (
        await post({ action: "token", code, id: "00000000-0000-4000-8000-000000000002" })
      ).json(),
    ).toMatchObject({ ok: false, ended: true });
    expect(
      await (
        await post({
          action: "roll",
          code,
          id,
          roll: { sides: 20, count: 1, mod: 2, mode: "normal", test: "FOR" },
        })
      ).json(),
    ).toEqual({ ok: true, action: "roll" });
    const published = calls.find((c) => c.url.endsWith("/messages"));
    const body = JSON.parse(String(published?.init?.body));
    expect(body.name).toBe("room");
    expect(body.data).toMatchObject({
      kind: "roll",
      sender: id,
      nickname: "Lia",
      character: "Kael",
      result: { test: "FOR", mod: 2 },
    });
    expect(body.data.result.total).toBe(body.data.result.kept + 2);
  });

  it("só o mestre troca a senha", async () => {
    const master = "00000000-0000-4000-8000-000000000001";
    const other = "00000000-0000-4000-8000-000000000002";
    mockAbly([
      { clientId: master, data: presenceData() },
      { clientId: other, data: presenceData({ nickname: "Bia", joinedAt: 2000 }) },
    ]);
    expect(
      await (await post({ action: "password", code, id: other, password: "nova" })).json(),
    ).toMatchObject({ ok: false });
    const reply = await (
      await post({ action: "password", code, id: master, password: "nova" })
    ).json();
    expect(reply).toMatchObject({ ok: true, action: "password" });
    expect(verifyPassword("nova", reply.verifier)).toBe(true);
  });
});
