import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { generateWithGroq } from "../ai/orchestrator";
import { generateCharacter } from "../ai.functions";
import { parseCharacterOutput } from "../ai/output";
import { reserveAiRequest } from "../ai/rateLimit";
import { creationGuide, creationGuideText } from "../creationGuide";
import { rollCheck, sheetRollModifier } from "../dice";
import { sheetFromAi } from "../fromAi";
import { normalizeSheet } from "../sheet";
import { DND5E_EDITION, normalizeSystem, SYSTEMS } from "./catalog";
import { getSystemProfile, resolveGeneration } from "./registry";
import type { GenerationInput } from "./registry";
import { validateCharacter } from "./validation";
import type { GeneratedCharacter } from "../ai/types";
import { createT20Starter, recommendT20Starters } from "./tormenta20/starterCatalog";

vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => ({ validator: () => ({ handler: (handler: unknown) => handler }) }),
}));
vi.mock("../ai/rateLimit", () => ({ reserveAiRequest: vi.fn() }));
vi.mock("@tanstack/react-start/server", () => ({
  getRequest: () => new Request("https://grimorio.example"),
}));

const input = {
  idea: "Um cavaleiro que protege viajantes",
  systemId: "dnd5e",
  level: 5,
} satisfies GenerationInput;
const character = {
  nome: "Aurora",
  raca: "Humana",
  classe: "Guerreira",
  nivel: 5,
  vida: 32,
  mana: 0,
  atributos: ["Força", "DES", "CON", "INT", "SAB", "CAR"].map((nome) => ({ nome, valor: 12 })),
  pericias: [],
  habilidades: [],
  itens: [],
  historia: "Uma guerreira errante protege peregrinos.",
  systemId: "dnd5e",
  edition: DND5E_EDITION,
  systemData: { antecedente: "Acólita", bonusProficiencia: 3 },
} satisfies GeneratedCharacter;
const mixed = {
  ...character,
  mana: 4,
  classe: "Especialista com elemento paranormal",
  atributos: [{ nome: "AGI", valor: 2 }, ...character.atributos.slice(1)],
  systemData: { bonusProficiencia: 1, pontosDeEsforco: 4 },
};

function mockGroq(...responses: GeneratedCharacter[]) {
  const fetch = vi.fn(async (_url: string, _init: RequestInit) => {
    const response = responses.shift();
    if (!response) throw new Error("Unexpected regeneration");
    return Response.json({ choices: [{ message: { content: JSON.stringify(response) } }] });
  });
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

beforeEach(() => {
  vi.stubEnv("GROQ_API_KEY", "test-key");
  vi.stubEnv("GROQ_MODEL", "test-profile-model");
  vi.stubEnv("RPG_SYSTEM_PROFILES_ENABLED", "true");
  vi.stubEnv("RPG_RULE_VALIDATION_MODE", "block");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.mocked(reserveAiRequest).mockReset();
});

describe("RPG system profiles", () => {
  it("selects the Tormenta20 edition and recalculates a Groq draft at level 1 only", async () => {
    const { validationStatus: _status, ...starter } = createT20Starter(
      recommendT20Starters("proteger o grupo")[0]!,
    );
    const fetch = mockGroq({
      ...starter,
      nome: "Mara",
      historia: "Uma guarda veterana protege sua vila.",
      vida: 100,
      mana: 15,
    });
    const t20 = {
      idea: "Quero um guerreiro resistente",
      systemId: "tormenta20",
      level: 1,
    } as const;
    const result = await generateWithGroq(t20, "t20-contract");
    expect(result).toMatchObject({
      ok: true,
      character: { vida: 27, mana: 3, edition: "jogo-do-ano-2022" },
    });
    expect(fetch).toHaveBeenCalledTimes(1);
    const body = JSON.parse(String(fetch.mock.calls[0]?.[1].body));
    expect(body.response_format.json_schema.schema.properties.systemData.required).toContain(
      "atributosBase",
    );
    expect(resolveGeneration({ ...t20, level: 2 })?.profile.id).toBe("generic");
  });
  it("resolves each catalog system and normalizes legacy names", () => {
    expect(normalizeSystem("  GENÉRICO ")).toBe("generic");
    expect(normalizeSystem("D&D")).toBe("dnd5e");
    expect(normalizeSystem("Pathfinder")).toBe("pathfinder2e");
    expect(normalizeSystem("Sistema da minha mesa")).toBe("generic");
    for (const label of Object.values(SYSTEMS)) {
      expect(getSystemProfile(normalizeSystem(label.label))?.source.edition).toBeTruthy();
    }
    expect(resolveGeneration({ ...input, edition: "2024" })).toBeNull();
    expect(resolveGeneration({ ...input, level: 21 })).toBeNull();
  });

  it("canonicalizes aliases, distinguishes narrative warnings and corrects proficiency", () => {
    const result = validateCharacter(
      {
        ...character,
        historia: "Investigou o termo NEX. Tem carisma.",
        systemData: { ...character.systemData, bonusProficiencia: 1 },
      },
      getSystemProfile("dnd5e")!,
      5,
    );
    expect(result.ok).toBe(true);
    expect(result.normalizedCharacter.atributos[0]?.nome).toBe("FOR");
    expect(result.normalizedCharacter.systemData?.["bonusProficiencia"]).toBe(3);
    expect(result.violations.map(({ code, severity }) => [code, severity])).toEqual([
      ["NARRATIVE_TERM", "warning"],
      ["DERIVED_CORRECTED", "warning"],
    ]);
    const profile = getSystemProfile("dnd5e")!;
    expect(
      [1, 4, 5, 8, 9, 13, 17, 20].map(
        (nivel) => profile.extra?.derive?.({ ...character, nivel })["bonusProficiencia"],
      ),
    ).toEqual([2, 2, 3, 3, 4, 5, 6, 6]);
  });

  it("detects missing or forbidden attributes, incompatible resources and structured terms", () => {
    const result = validateCharacter(mixed, getSystemProfile("dnd5e")!, 5);
    expect(result.ok).toBe(false);
    expect(result.violations.map(({ code }) => code)).toEqual(
      expect.arrayContaining([
        "ATTRIBUTE_FORBIDDEN",
        "ATTRIBUTE_REQUIRED",
        "RESOURCE",
        "CROSS_SYSTEM_TERM",
        "SYSTEM_DATA",
      ]),
    );
  });

  it("uses Groq once for a valid ficha and preserves metadata in the editor", async () => {
    const tip = {
      campo: "Perícias",
      sugestao: "Confira se Aurora pode escolher Percepção.",
      motivo: "Ela costuma vigiar estradas e perceber perigos antes do grupo.",
    };
    const fetch = mockGroq({ ...character, sugestoes: [tip] });
    const result = await generateWithGroq(input, "valid");
    expect(result).toMatchObject({
      ok: true,
      character: { systemId: "dnd5e", validationStatus: "valid" },
    });
    expect(fetch).toHaveBeenCalledTimes(1);
    const [url, request] = fetch.mock.calls[0]!;
    const body = JSON.parse(String(request.body));
    expect(url).toMatch(/^https:\/\/api\.groq\.com\//);
    expect(body.response_format.json_schema.schema.required).toContain("systemData");
    expect(body.response_format.json_schema.schema.required).toContain("sugestoes");
    expect(body.messages[1].content).toContain("REGRAS MECÂNICAS DOCUMENTADAS");
    expect(body.messages[1].content).toContain("DIREÇÃO NARRATIVA");
    expect(body.messages[1].content).not.toContain("test-key");
    if (result.ok) {
      const guide = creationGuide(result.character, input.systemId, input.level);
      expect(guide.tips).toEqual([tip]);
      expect(guide.checks[0]).toContain("nível 5");
      const sheet = sheetFromAi(result.character, undefined, creationGuideText(guide));
      expect(sheet).toMatchObject({
        systemId: "dnd5e",
        edition: DND5E_EDITION,
        systemData: character.systemData,
      });
      expect(sheet.secs.find(({ t }) => t === "Guia de criação")).toMatchObject({
        type: "text",
        text: expect.stringContaining(tip.sugestao),
      });
    }
  });

  it("keeps a usable guide when the provider sends old, invalid or duplicate tips", () => {
    const tip = {
      campo: "Equipamento",
      sugestao: "Confira a armadura.",
      motivo: "Ela define sua proteção.",
    };
    const parsed = parseCharacterOutput(
      JSON.stringify({ ...character, sugestoes: [tip, null, tip, { campo: "Incompleta" }] }),
    );
    expect(parsed).toMatchObject({ ok: true, character: { sugestoes: [tip] } });
    const guide = creationGuide(character, "dnd5e", 1);
    expect(guide.tips).toEqual([]);
    expect(guide.checks[0]).toContain("Livro do Jogador");
    expect(guide.summary).toContain("Neste modo, a conferência das regras é manual");
  });

  it("rolls D&D ability modifiers while preserving skill bonuses and legacy generic sheets", () => {
    const dnd = sheetFromAi({ ...character, atributos: [{ nome: "FOR", valor: 16 }] });
    const attributes = dnd.secs.find((section) => section.t === "Atributos");
    expect(attributes).toMatchObject({ rollMode: "dnd5e-score" });
    if (attributes?.type !== "num") throw new Error("Missing attribute section");
    expect(
      rollCheck("Força", sheetRollModifier(attributes.rows[0]!.v, attributes.rollMode)!, () => 0.5)
        .total,
    ).toBe(14);
    expect(sheetRollModifier("9", attributes.rollMode)).toBe(-1);
    expect(sheetRollModifier("", attributes.rollMode)).toBeNull();
    expect(sheetRollModifier("7")).toBe(7);
    delete attributes.rollMode;
    expect(normalizeSheet(dnd).secs.find((section) => section.t === "Atributos")).toMatchObject({
      rollMode: "dnd5e-score",
    });
    expect(
      normalizeSheet({ ...dnd, systemId: "generic" }).secs.find(
        (section) => section.t === "Atributos",
      ),
    ).not.toHaveProperty("rollMode");
  });

  it("does not regenerate in warn mode or send private text to telemetry", async () => {
    vi.stubEnv("RPG_RULE_VALIDATION_MODE", "warn");
    const fetch = mockGroq(mixed);
    const log = vi.spyOn(console, "info").mockImplementation(() => undefined);
    const result = await generateWithGroq(input, "warn");
    expect(result).toMatchObject({ ok: true, character: { validationStatus: "review" } });
    expect(fetch).toHaveBeenCalledTimes(1);
    const telemetry = log.mock.calls.flat().join("\n");
    expect(telemetry).toContain("ATTRIBUTE_FORBIDDEN");
    expect(telemetry).not.toContain(input.idea);
    expect(telemetry).not.toContain(mixed.historia);
  });

  it.each([true, false])("limits correction to one request (corrected = %s)", async (corrected) => {
    const fetch = mockGroq(mixed, corrected ? character : mixed);
    const result = await generateWithGroq(input, "correction");
    expect(result).toMatchObject(
      corrected ? { ok: true } : { ok: false, category: "rule_validation" },
    );
    expect(fetch).toHaveBeenCalledTimes(2);
    const messages = JSON.parse(String(fetch.mock.calls[1]?.[1].body)).messages;
    expect(messages[1].content).toContain("CORRIJA A FICHA COMPLETA");
    expect(messages[1].content).not.toContain(mixed.classe);
  });

  it("reserves quota once for a generation and its correction, including rejected output", async () => {
    vi.mocked(reserveAiRequest).mockResolvedValue({ ok: true });
    const fetch = mockGroq(mixed, mixed);
    await expect(generateCharacter({ data: input })).resolves.toMatchObject({
      ok: false,
      category: "rule_validation",
    });
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(reserveAiRequest).toHaveBeenCalledTimes(1);
  });

  it("does not call Groq when quota is exhausted or the edition is invalid", async () => {
    vi.mocked(reserveAiRequest).mockResolvedValue({
      ok: false,
      category: "rate_limit",
      retryable: true,
    });
    const fetch = mockGroq();
    await expect(generateCharacter({ data: { ...input, edition: "2024" } })).resolves.toMatchObject(
      { ok: false, category: "invalid_input" },
    );
    expect(reserveAiRequest).not.toHaveBeenCalled();
    await expect(generateCharacter({ data: input })).resolves.toMatchObject({
      ok: false,
      category: "rate_limit",
    });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("reports a Groq 429 separately from Grimório quota and accepts open questions", async () => {
    vi.mocked(reserveAiRequest).mockResolvedValue({ ok: true });
    const fetch = vi.fn(
      async (_url: string, _init: RequestInit) =>
        new Response("", { status: 429, headers: { "Retry-After": "120" } }),
    );
    vi.stubGlobal("fetch", fetch);
    const idea = "Quero atacar corpo a corpo, mas não sei raça nem classe. O que você sugere?";
    await expect(generateCharacter({ data: { ...input, idea, level: 1 } })).resolves.toMatchObject({
      ok: false,
      category: "provider_rate_limit",
    });
    expect(fetch).toHaveBeenCalledTimes(1);
    const body = JSON.parse(String(fetch.mock.calls[0]?.[1].body));
    expect(body.messages[1].content).toContain(idea);
    expect(body.messages[1].content).toContain("pedidos de recomendação");
  });

  it("blocks preview generation before reserving quota unless explicitly enabled", async () => {
    vi.stubEnv("VERCEL_ENV", "preview");
    vi.stubEnv("AI_ALLOW_PREVIEW", "false");
    const fetch = mockGroq();
    await expect(generateCharacter({ data: input })).resolves.toMatchObject({
      ok: false,
      retryable: false,
    });
    expect(reserveAiRequest).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("counts retries and rule corrections in the same two-call budget", async () => {
    vi.stubEnv("AI_MAX_RETRIES", "2");
    vi.stubEnv("AI_BACKOFF_BASE_MS", "1");
    vi.stubEnv("AI_BACKOFF_JITTER_MS", "1");
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(new Response("", { status: 503 }))
      .mockResolvedValueOnce(
        Response.json({ choices: [{ message: { content: JSON.stringify(mixed) } }] }),
      );
    vi.stubGlobal("fetch", fetch);
    await expect(generateWithGroq(input, "combined-budget")).resolves.toMatchObject({
      ok: false,
      category: "rule_validation",
    });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("rejects a truncated provider result even if its draft looks complete", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        Response.json({
          choices: [{ finish_reason: "length", message: { content: JSON.stringify(character) } }],
        }),
      ),
    );
    await expect(generateWithGroq(input, "truncated")).resolves.toMatchObject({
      ok: false,
      category: "invalid_output",
    });
  });

  it("does not call Groq when the request has already been cancelled", async () => {
    const fetch = mockGroq();
    const abort = new AbortController();
    abort.abort();
    await expect(
      generateWithGroq(input, "cancelled", undefined, abort.signal),
    ).resolves.toMatchObject({ ok: false });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("keeps the flag opt-in and normalizes older sheets without assigning an edition", async () => {
    vi.stubEnv("RPG_SYSTEM_PROFILES_ENABLED", "false");
    const fetch = mockGroq(character);
    const result = await generateWithGroq(input, "off");
    expect(result).toMatchObject({ ok: true, character: { validationStatus: "unchecked" } });
    if (result.ok) expect(result.character.systemData).toBeUndefined();
    expect(fetch).toHaveBeenCalledTimes(1);
    const old = normalizeSheet({ head: [{ id: "1", l: "Nome", v: "Aurora" }], secs: [] });
    expect(old).toMatchObject({ systemId: "generic", head: [{ v: "Aurora" }] });
    expect(old.edition).toBeUndefined();
  });
});
