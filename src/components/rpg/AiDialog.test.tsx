import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { AiDialog } from "./AiDialog";

const { generate, replaceSheet } = vi.hoisted(() => ({
  generate: vi.fn(),
  replaceSheet: vi.fn(),
}));

vi.mock("@tanstack/react-start", () => ({ useServerFn: () => generate }));
vi.mock("@/lib/rpg/ai.functions", () => ({ generateCharacter: vi.fn() }));
vi.mock("@/lib/rpg/useRpg", () => ({
  useRpg: () => ({ sheet: {}, replaceSheet, setActiveId: vi.fn() }),
}));

beforeEach(() => {
  generate.mockReset();
  replaceSheet.mockReset();
});

it("opens local D&D recommendations on quota rejection and applies a local draft", async () => {
  generate.mockResolvedValue({ ok: false, category: "rate_limit", requestId: "test-quota" });
  render(<AiDialog open onOpenChange={vi.fn()} />);
  fireEvent.change(screen.getByRole("textbox", { name: "Sua ideia" }), {
    target: {
      value: "Quero combate corpo a corpo, sem raça ou classe em mente. O que você sugere?",
    },
  });
  fireEvent.click(screen.getByRole("button", { name: "D&D 5e" }));
  fireEvent.click(screen.getByRole("button", { name: "Gerar ficha" }));
  expect(await screen.findByText(/O Grimório atingiu o limite/)).toBeInTheDocument();
  const options = screen.getByRole("region", { name: "Opções locais de D&D 5e" });
  expect(within(options).getAllByRole("button")).toHaveLength(4);
  fireEvent.click(within(options).getByRole("button", { name: "Ver rascunho · Guerreiro" }));
  expect(screen.getByText(/Este rascunho vem do catálogo de D&D/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Usar rascunho" }));
  expect(generate).toHaveBeenCalledTimes(1);
  expect(replaceSheet).toHaveBeenCalledWith(
    expect.objectContaining({
      systemId: "dnd5e",
      systemData: expect.objectContaining({ bonusProficiencia: 2, classeArmadura: 19 }),
      secs: expect.arrayContaining([
        expect.objectContaining({
          t: "Guia de criação",
          text: expect.stringContaining("Este rascunho vem do catálogo de D&D"),
        }),
        expect.objectContaining({
          t: "Barras",
          rows: [expect.objectContaining({ v: 12, max: 12 })],
        }),
      ]),
    }),
  );
});

it("lets beginners explore local options without a briefing or server call", () => {
  render(<AiDialog open onOpenChange={vi.fn()} />);
  fireEvent.click(screen.getByRole("button", { name: "D&D 5e" }));
  fireEvent.click(screen.getByRole("button", { name: "Ver opções de D&D sem IA" }));
  expect(screen.getByText("Humano · Guerreiro")).toBeInTheDocument();
  expect(generate).not.toHaveBeenCalled();
});

it("renders angle brackets returned by the provider as text", async () => {
  const historia = "A carta dizia <b>Boa viagem</b>.";
  generate.mockResolvedValue({
    ok: true,
    requestId: "text-fixture",
    usedFallback: false,
    character: {
      nome: "Aria",
      raca: "Humana",
      classe: "Exploradora",
      nivel: 1,
      vida: 8,
      mana: 0,
      historia,
      atributos: [],
      pericias: [],
      habilidades: [],
      itens: [],
    },
  });
  render(<AiDialog open onOpenChange={vi.fn()} />);
  fireEvent.change(screen.getByRole("textbox", { name: "Sua ideia" }), {
    target: { value: "Uma arqueira" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Gerar ficha" }));
  const paragraph = await screen.findByText(historia);
  expect(paragraph.querySelector("b")).toBeNull();
});

it("applies a Tormenta20 draft through the local catalog without a server call", () => {
  render(<AiDialog open onOpenChange={vi.fn()} />);
  fireEvent.click(screen.getByRole("button", { name: "Tormenta20" }));
  fireEvent.click(screen.getByRole("button", { name: "Ver opções de Tormenta20 sem IA" }));
  fireEvent.click(screen.getByRole("button", { name: "Ver rascunho · Guerreiro" }));
  expect(screen.getByText("Tormenta20 · Jogo do Ano")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Usar rascunho" }));
  expect(generate).not.toHaveBeenCalled();
  expect(replaceSheet).toHaveBeenCalledWith(
    expect.objectContaining({
      edition: "jogo-do-ano-2022",
      systemId: "tormenta20",
      head: expect.arrayContaining([
        expect.objectContaining({ l: "Origem", v: "Soldado" }),
        expect.objectContaining({ l: "Defesa", v: "13" }),
      ]),
    }),
  );
});

it("applies the chosen name, class skill and two-handed equipment to the D&D sheet", () => {
  render(<AiDialog open onOpenChange={vi.fn()} />);
  fireEvent.click(screen.getByRole("button", { name: "D&D 5e" }));
  fireEvent.click(screen.getByRole("button", { name: "Ver opções de D&D sem IA" }));
  fireEvent.change(screen.getByLabelText("Nome do personagem (opcional)"), {
    target: { value: "Lina" },
  });
  fireEvent.change(screen.getAllByLabelText("Perícia da classe")[0]!, {
    target: { value: "Sobrevivência" },
  });
  fireEvent.click(screen.getByRole("checkbox", { name: "Usar a espada com as duas mãos" }));
  fireEvent.click(screen.getByRole("button", { name: "Ver rascunho · Guerreiro" }));
  fireEvent.click(screen.getByRole("button", { name: "Usar rascunho" }));
  expect(generate).not.toHaveBeenCalled();
  expect(replaceSheet).toHaveBeenCalledWith(
    expect.objectContaining({
      head: expect.arrayContaining([
        expect.objectContaining({ l: "Nome", v: "Lina" }),
        expect.objectContaining({ l: "Classe de Armadura", v: "17" }),
      ]),
      secs: expect.arrayContaining([
        expect.objectContaining({
          t: "Perícias",
          rows: expect.arrayContaining([
            expect.objectContaining({ l: "Percepção", v: 2 }),
            expect.objectContaining({ l: "Sobrevivência", v: 4 }),
          ]),
        }),
        expect.objectContaining({
          t: "Itens",
          rows: expect.arrayContaining([
            expect.objectContaining({ l: "Espada longa", tags: ["+5", "1d10+3"] }),
          ]),
        }),
      ]),
    }),
  );
});

it("keeps an unarmored Tormenta20 starter's defense at its base value", () => {
  render(<AiDialog open onOpenChange={vi.fn()} />);
  fireEvent.click(screen.getByRole("button", { name: "Tormenta20" }));
  fireEvent.click(screen.getByRole("button", { name: "Ver opções de Tormenta20 sem IA" }));
  fireEvent.click(screen.getAllByRole("checkbox", { name: "Começar sem armadura" })[0]!);
  fireEvent.click(screen.getByRole("button", { name: "Ver rascunho · Guerreiro" }));
  fireEvent.click(screen.getByRole("button", { name: "Usar rascunho" }));
  expect(replaceSheet).toHaveBeenCalledWith(
    expect.objectContaining({
      head: expect.arrayContaining([expect.objectContaining({ l: "Defesa", v: "11" })]),
    }),
  );
});

it("applies a level-one cleric with life-domain spells and casting stats", () => {
  render(<AiDialog open onOpenChange={vi.fn()} />);
  fireEvent.click(screen.getByRole("button", { name: "D&D 5e" }));
  fireEvent.click(screen.getByRole("button", { name: "Ver opções de D&D sem IA" }));
  fireEvent.click(screen.getByRole("button", { name: "Ver rascunho · Clérigo" }));
  fireEvent.click(screen.getByRole("button", { name: "Usar rascunho" }));
  expect(generate).not.toHaveBeenCalled();
  expect(replaceSheet).toHaveBeenCalledWith(
    expect.objectContaining({
      systemData: expect.objectContaining({
        cdMagia: 13,
        ataqueMagico: 5,
        espacosCirculo1: 2,
        classeArmadura: 18,
      }),
      secs: expect.arrayContaining([
        expect.objectContaining({
          t: "Barras",
          rows: expect.arrayContaining([expect.objectContaining({ l: "Vida", v: 12 })]),
        }),
        expect.objectContaining({
          t: "Habilidades e traços",
          rows: expect.arrayContaining([
            expect.objectContaining({
              l: "Magias preparadas",
              d: expect.stringContaining("Curar Ferimentos e Bênção"),
            }),
          ]),
        }),
      ]),
    }),
  );
});
it.each([["Tormenta20", "Tormenta20", "Osteon", 17, "tormenta20", "jogo-do-ano-2022"]])(
  "lets players browse all core %s races and start a manual sheet offline",
  (label, catalog, race, count, id, edition) => {
    render(<AiDialog open onOpenChange={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: label }));
    fireEvent.click(screen.getByRole("button", { name: `Ver opções de ${catalog} sem IA` }));
    const selector = screen.getByLabelText("Raça do personagem");
    expect(within(selector).getAllByRole("option")).toHaveLength(count + 1);
    fireEvent.change(selector, { target: { value: race } });
    expect(
      screen.queryByRole("button", { name: "Ver rascunho · Guerreiro" }),
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: `Começar ficha manual · ${race}` }));
    fireEvent.click(screen.getByRole("button", { name: "Usar rascunho" }));
    expect(generate).not.toHaveBeenCalled();
    expect(replaceSheet).toHaveBeenCalledWith(
      expect.objectContaining({
        systemId: id,
        edition,
        validationStatus: "unchecked",
        head: expect.arrayContaining([expect.objectContaining({ l: "Raça", v: race })]),
        secs: expect.arrayContaining([expect.objectContaining({ type: "bar", rows: [] })]),
      }),
    );
  },
);

it.each([
  ["Tormenta20", "Tormenta20", "Minotauro", "Minotauro", 23, 5, "Defesa", "15"],
  ["D&D 5e", "D&D", "Tiefling", "Tiefling", 12, 15, "Classe de Armadura", "19"],
])(
  "calculates %s race and class choices without Groq",
  (label, catalog, race, resultRace, hp, strength, defenseLabel, defense) => {
    render(<AiDialog open onOpenChange={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: label }));
    fireEvent.click(screen.getByRole("button", { name: `Ver opções de ${catalog} sem IA` }));
    fireEvent.change(screen.getByLabelText("Raça do personagem"), { target: { value: race } });
    expect(
      screen.queryByRole("button", { name: `Começar ficha manual · ${race}` }),
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Ver rascunho · Guerreiro" }));
    expect(screen.getByText("Como a ficha foi calculada")).toBeInTheDocument();
    expect(screen.getByText(new RegExp(`PV: .* = ${hp}\\.`))).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Usar rascunho" }));
    expect(generate).not.toHaveBeenCalled();
    expect(replaceSheet).toHaveBeenCalledWith(
      expect.objectContaining({
        head: expect.arrayContaining([
          expect.objectContaining({ l: "Raça", v: resultRace }),
          expect.objectContaining({ l: "Classe / Arquétipo", v: "Guerreiro" }),
          expect.objectContaining({ l: defenseLabel, v: defense }),
        ]),
        secs: expect.arrayContaining([
          expect.objectContaining({
            t: "Barras",
            rows: expect.arrayContaining([expect.objectContaining({ v: hp })]),
          }),
          expect.objectContaining({
            t: "Atributos",
            rows: expect.arrayContaining([expect.objectContaining({ l: "FOR", v: strength })]),
          }),
          expect.objectContaining({
            t: "Guia de criação",
            text: expect.stringContaining("Como a ficha foi calculada"),
          }),
          ...(race === "Minotauro"
            ? [
                expect.objectContaining({
                  t: "Itens",
                  rows: expect.arrayContaining([
                    expect.objectContaining({ l: "Chifres", tags: ["+7", "1d6+5"] }),
                  ]),
                }),
              ]
            : []),
        ]),
      }),
    );
  },
);
