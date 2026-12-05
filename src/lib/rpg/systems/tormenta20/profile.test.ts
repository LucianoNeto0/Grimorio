import { describe, expect, it } from "vitest";
import { sheetFromAi } from "../../fromAi";
import { validateCharacter } from "../validation";
import { tormenta20Profile } from "./profile";
import { t20LevelOneStats, t20PointCost } from "./rules";
import { createT20Starter, recommendT20Starters } from "./starterCatalog";

describe("Tormenta20 Jogo do Ano", () => {
  it.each(["Anão", "Humano", "Minotauro"])("combines %s with all three starter classes", (race) => {
    const characters = recommendT20Starters("", race).map(createT20Starter);
    expect(characters.map(({ classe }) => classe)).toEqual(["Guerreiro", "Bárbaro", "Ladino"]);
    for (const character of characters) {
      expect(character.raca).toBe(race);
      expect(validateCharacter(character, tormenta20Profile, 1)).toMatchObject({
        ok: true,
        violations: [],
      });
    }
  });
  it("builds the catalog with valid point buy, race adjustments and base stats", () => {
    const options = recommendT20Starters("Quero defender o grupo");
    expect(options.map(({ base }) => t20PointCost(base))).toEqual([10, 10, 10]);
    const characters = options.map(createT20Starter);
    expect(
      characters.map(({ vida, mana, systemData }) => [vida, mana, systemData?.["defesaBase"]]),
    ).toEqual([
      [27, 3, 11],
      [28, 3, 13],
      [14, 4, 15],
    ]);
    for (const character of characters) {
      expect(validateCharacter(character, tormenta20Profile, 1)).toMatchObject({
        ok: true,
        violations: [],
      });
    }
    expect(characters[0]?.pericias).toContainEqual({ nome: "Luta", valor: 5 });
    const sheet = sheetFromAi(characters[0]!);
    expect(sheet.head).toContainEqual(expect.objectContaining({ l: "Origem", v: "Soldado" }));
    expect(sheet.secs[0]).toMatchObject({
      rows: [
        { l: "PV", max: 27 },
        { l: "PM", max: 3 },
      ],
    });
    expect(recommendT20Starters("furtividade")[0]?.characterClass).toBe("Ladino");
  });

  it("corrects wrong PV, PM, defense and trained bonuses without using D&D modifiers", () => {
    const character = createT20Starter(recommendT20Starters("proteger")[0]!);
    const result = validateCharacter(
      {
        ...character,
        vida: 100,
        mana: 0,
        pericias: [{ nome: "Luta", valor: 12 }],
        systemData: { ...character.systemData, defesaBase: 20 },
      },
      tormenta20Profile,
      1,
    );
    expect(result.normalizedCharacter).toMatchObject({
      vida: 27,
      mana: 3,
      systemData: { defesaBase: 11 },
      pericias: [{ nome: "Luta", valor: 5 }],
    });
    expect(result.violations.map(({ code }) => code)).toEqual([
      "T20_PV",
      "T20_PM",
      "T20_DEFENSE",
      "T20_SKILL",
    ]);
  });

  it("flags purchases and race adjustments that exceed the pilot rules", () => {
    const character = createT20Starter(recommendT20Starters("furtividade")[0]!);
    expect(
      validateCharacter(
        { ...character, systemData: { ...character.systemData, atributosBase: "4,4,4,4,4,4" } },
        tormenta20Profile,
        1,
      ).violations,
    ).toContainEqual(expect.objectContaining({ code: "T20_POINT_BUY", severity: "error" }));
    expect(
      validateCharacter(
        { ...character, atributos: character.atributos.map((a) => ({ ...a, valor: a.valor + 1 })) },
        tormenta20Profile,
        1,
      ).violations,
    ).toContainEqual(expect.objectContaining({ code: "T20_HUMAN_ATTRIBUTES", severity: "error" }));
    expect(t20LevelOneStats("Humana", "Clériga", 2, 1)).toBeNull();
  });
});
