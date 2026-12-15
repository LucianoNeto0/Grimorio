import { afterEach, describe, expect, it, vi } from "vitest";
import { requestSchema, resolveRoll, stateFromPresence, type PresenceData } from "../rpg/room";
import {
  channelFor,
  checkAdmission,
  issueIdentity,
  makeVerifier,
  signToken,
  verifyIdentity,
  verifyPassword,
} from "./room";
import { roomApi } from "./room-api";

const code = "G7R2MO";
const KEY = "demo.key:secret";
// Participante como o servidor o emite na entrada: segredo só com o cliente,
// prova assinada na presença.
function member(id: string, over: Partial<PresenceData> = {}) {
  const data = presenceData(over);
  const identity = issueIdentity(KEY, code, id, data.joinedAt);
  return {
    clientId: id,
    secret: identity.secret,
    data: { ...data, proof: identity.proof },
  };
}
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
        verified: true,
        data: presenceData({
          nickname: "Bia",
          joinedAt: 2000,
          room: { name: "Outra sala", limit: 15, verifier: "x" },
        }),
      },
      { id: "a", verified: true, data: presenceData() },
      { id: "a", data: presenceData({ joinedAt: 3000 }) },
    ]);
    expect(current?.state.members.map((m) => m.id)).toEqual(["a", "b"]);
    expect(current?.state).toMatchObject({ name: "A cripta esquecida", limit: 2, locked: false });
    expect(stateFromPresence([])).toBeNull();
  });

  it("presença sem prova válida não vira mestre nem define configuração", () => {
    const current = stateFromPresence([
      {
        id: "invasor",
        verified: false,
        data: presenceData({
          nickname: "Invasor",
          joinedAt: 0,
          room: { name: "Sala tomada", limit: 15, verifier: "" },
        }),
      },
      { id: "a", verified: true, data: presenceData() },
    ]);
    expect(current?.state.members.map((m) => m.id)).toEqual(["a", "invasor"]);
    expect(current?.state).toMatchObject({ name: "A cripta esquecida", limit: 2 });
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
    const adulterado = verifier.replace("scrypt$32768$8$1", "scrypt$1048576$8$1");
    expect(verifyPassword("senha", adulterado)).toBe(false);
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
    expect(reply.joined.secret).toBeTruthy();
    expect(reply.joined.proof.hash).not.toContain(reply.joined.secret);
    expect(
      verifyIdentity(KEY, reply.joined.code, {
        id: reply.joined.id,
        data: presenceData({
          joinedAt: reply.joined.joinedAt,
          proof: reply.joined.proof,
        }),
      }),
    ).toBe(true);
    expect(calls.every((c) => c.url.includes("ably.net"))).toBe(true);
  });

  it("barra senha errada, duplicidade e sala cheia na entrada", async () => {
    const verifier = makeVerifier("senha");
    const master = member("00000000-0000-4000-8000-000000000001", {
      room: { name: "A cripta esquecida", limit: 2, verifier },
    });
    mockAbly([master]);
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

  it("renova token e rola só com o segredo do próprio participante", async () => {
    const id = "00000000-0000-4000-8000-000000000001";
    const other = member("00000000-0000-4000-8000-000000000002", {
      nickname: "Bia",
      joinedAt: 2000,
    });
    const me = member(id);
    const calls = mockAbly([me, other]);
    const roll = { sides: 20, count: 1, mod: 2, mode: "normal", test: "FOR" };
    // Sem segredo, com segredo inventado e com o segredo de outro: recusa.
    expect(await (await post({ action: "token", code, id })).json()).toMatchObject({
      ok: false,
    });
    expect(
      await (await post({ action: "token", code, id, secret: "segredo-inventado-123456" })).json(),
    ).toMatchObject({ ok: false, ended: true });
    expect(
      await (await post({ action: "token", code, id, secret: other.secret })).json(),
    ).toMatchObject({ ok: false, ended: true });
    expect(
      await (await post({ action: "roll", code, id, secret: other.secret, roll })).json(),
    ).toMatchObject({ ok: false, ended: true });
    expect(calls.some((c) => c.url.endsWith("/messages"))).toBe(false);
    // Com o próprio segredo, renova e rola.
    expect(
      await (await post({ action: "token", code, id, secret: me.secret })).json(),
    ).toMatchObject({ ok: true, action: "token" });
    expect(
      await (await post({ action: "roll", code, id, secret: me.secret, roll })).json(),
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

  it("só o mestre de verdade muda configuração e expulsa, pelo servidor", async () => {
    const master = member("00000000-0000-4000-8000-000000000001");
    const other = member("00000000-0000-4000-8000-000000000002", {
      nickname: "Bia",
      joinedAt: 2000,
    });
    const calls = mockAbly([master, other]);
    const config = { action: "config", code, roomName: "Nova cripta", limit: 8 };
    // Outro participante, mesmo com o próprio segredo, não muda nem expulsa.
    expect(
      await (
        await post({ ...config, id: other.clientId, secret: other.secret, password: "nova" })
      ).json(),
    ).toMatchObject({ ok: false });
    expect(
      await (
        await post({
          action: "kick",
          code,
          id: other.clientId,
          secret: other.secret,
          target: master.clientId,
        })
      ).json(),
    ).toMatchObject({ ok: false });
    // Nem se passando pelo mestre com o segredo dele emprestado de outro.
    expect(
      await (
        await post({ ...config, id: master.clientId, secret: other.secret, password: "" })
      ).json(),
    ).toMatchObject({ ok: false, ended: true });
    expect(calls.some((c) => c.url.endsWith("/messages"))).toBe(false);
    // O mestre troca nome e senha e expulsa; eventos saem pelo servidor.
    const reply = await (
      await post({ ...config, id: master.clientId, secret: master.secret, password: "nova" })
    ).json();
    expect(reply).toMatchObject({
      ok: true,
      action: "config",
      room: { name: "Nova cripta", limit: 8 },
    });
    expect(verifyPassword("nova", reply.room.verifier)).toBe(true);
    expect(
      await (
        await post({
          action: "kick",
          code,
          id: master.clientId,
          secret: master.secret,
          target: other.clientId,
        })
      ).json(),
    ).toEqual({ ok: true, action: "kick" });
    const events = calls
      .filter((c) => c.url.endsWith("/messages"))
      .map((c) => JSON.parse(String(c.init?.body)).data);
    expect(events).toMatchObject([
      { kind: "config", room: { name: "Nova cripta" } },
      { kind: "kick", target: other.clientId },
    ]);
  });

  it("joinedAt adulterado não toma a sala nem tira a senha", async () => {
    const verifier = makeVerifier("senha");
    const master = member("00000000-0000-4000-8000-000000000001", {
      room: { name: "A cripta esquecida", limit: 8, verifier },
    });
    const intruder = member("00000000-0000-4000-8000-000000000002", {
      nickname: "Invasor",
      joinedAt: 2000,
    });
    // O invasor reescreve a própria presença como se tivesse entrado antes
    // de todo mundo, com configuração sem senha. A assinatura não fecha.
    intruder.data = {
      ...intruder.data,
      joinedAt: 0,
      room: { name: "Sala tomada", limit: 15, verifier: "" },
    };
    mockAbly([master, intruder]);
    // A entrada continua exigindo a senha da configuração verdadeira.
    expect(
      await (
        await post({
          action: "join",
          nickname: "Caio",
          password: "",
          profile,
          code,
          acceptDuplicate: false,
        })
      ).json(),
    ).toMatchObject({ ok: false, error: "Senha incorreta." });
    // E o invasor não vira mestre para mudar a configuração.
    expect(
      await (
        await post({
          action: "config",
          code,
          id: intruder.clientId,
          secret: intruder.secret,
          roomName: "Sala tomada",
          limit: 15,
          password: "",
        })
      ).json(),
    ).toMatchObject({ ok: false });
  });

  it("sucessão: o próximo provado assume quando o mestre sai", async () => {
    const successor = member("00000000-0000-4000-8000-000000000002", {
      nickname: "Bia",
      joinedAt: 2000,
    });
    const third = member("00000000-0000-4000-8000-000000000003", {
      nickname: "Caio",
      joinedAt: 3000,
    });
    mockAbly([successor, third]);
    const reply = await (
      await post({
        action: "config",
        code,
        id: successor.clientId,
        secret: successor.secret,
        roomName: "Cripta da Bia",
        limit: 8,
      })
    ).json();
    expect(reply).toMatchObject({ ok: true, action: "config", room: { name: "Cripta da Bia" } });
    // Sem senha no pedido, o verificador atual é mantido.
    expect(reply.room.verifier).toBe("");
  });

  it("cliente antigo sem prova fica na sala, mas sem poderes", async () => {
    const master = member("00000000-0000-4000-8000-000000000001", {
      room: { name: "A cripta esquecida", limit: 8, verifier: "" },
    });
    const legacy = {
      clientId: "00000000-0000-4000-8000-000000000009",
      data: presenceData({
        nickname: "Antigo",
        joinedAt: 500,
        room: { name: "A cripta esquecida", limit: 8, verifier: "" },
      }),
    };
    mockAbly([master, legacy]);
    // A sala continua existindo e aceitando entrada com a configuração do mestre.
    expect(
      await (
        await post({
          action: "join",
          nickname: "Caio",
          password: "",
          profile,
          code,
          acceptDuplicate: false,
        })
      ).json(),
    ).toMatchObject({ ok: true, action: "join" });
    // E quem entrou com o cliente novo não toma o controle da sala antiga
    // enquanto o mestre sem prova estiver nela.
    const newcomer = member("00000000-0000-4000-8000-000000000010", {
      nickname: "Novo",
      joinedAt: 4000,
    });
    mockAbly([master, legacy, newcomer]);
    expect(
      await (
        await post({
          action: "config",
          code,
          id: newcomer.clientId,
          secret: newcomer.secret,
          roomName: "Sala tomada",
          limit: 8,
          password: "",
        })
      ).json(),
    ).toMatchObject({ ok: false });
    mockAbly([master, legacy]);
    // Mas o cliente antigo não renova token nem rola pelo servidor.
    expect(
      await (
        await post({
          action: "roll",
          code,
          id: legacy.clientId,
          secret: "segredo-que-ele-nao-tem-123",
          roll: { sides: 20, count: 1, mod: 0, mode: "normal" },
        })
      ).json(),
    ).toMatchObject({ ok: false, ended: true });
  });
});
