import { expect, it } from "vitest";
import { raceGuides } from "../raceGuide";
import { createDndStarter, recommendDndStarters } from "./starterCatalog";

it("calculates the four starter classes for every core ancestry group", () => {
  for (const { name } of raceGuides.dnd5e.races) {
    const starters = recommendDndStarters("", name);
    expect(new Set(starters.map(({ race }) => race)).size).toBe(1);
    expect(starters.map(({ characterClass }) => characterClass)).toEqual([
      "Guerreiro",
      "Bárbaro",
      "Ladino",
      "Clérigo",
    ]);
    for (const starter of starters) {
      const character = createDndStarter(starter);
      expect(character.vida).toBeGreaterThan(0);
      expect(character.atributos).toHaveLength(6);
      expect(character.pericias).toHaveLength(18);
      expect(character.itens[0]?.bonus).toMatch(/^[+-]\d+$/);
      expect(character.systemData?.["classeArmadura"]).toEqual(expect.any(Number));
    }
  }
});
