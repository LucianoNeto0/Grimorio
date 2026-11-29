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
  expect(within(options).getAllByRole("button")).toHaveLength(3);
  fireEvent.click(within(options).getByRole("button", { name: "Ver rascunho · Guerreiro" }));
  expect(screen.getByText(/Este rascunho vem do catálogo de D&D/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Usar rascunho" }));
  expect(generate).toHaveBeenCalledTimes(1);
  expect(replaceSheet).toHaveBeenCalledWith(
    expect.objectContaining({
      systemId: "dnd5e",
      systemData: { bonusProficiencia: 2, classeArmadura: 18 },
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
      head: expect.arrayContaining([expect.objectContaining({ l: "Origem", v: "Soldado" })]),
    }),
  );
});
