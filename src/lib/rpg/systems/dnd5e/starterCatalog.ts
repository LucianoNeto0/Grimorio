import type { GeneratedCharacter } from "../../ai/types";
import { DND5E_EDITION, normalizeTerm } from "../catalog";

// Scope: D&D 5e (2014), SRD 5.1. Original descriptions, standard array and racial adjustments.
type Starter = {
  id: string;
  race: string;
  characterClass: string;
  playStyle: string;
  pitch: string;
  abilities: [number, number, number, number, number, number];
  hitDie: number;
  armorClass: number;
  items: string[];
};

const starters: Starter[] = [
  {
    id: "human-fighter",
    race: "Humano",
    characterClass: "Guerreiro",
    playStyle: "Espada e escudo",
    pitch:
      "Uma opção simples para lutar na linha de frente. O escudo ajuda a proteger você enquanto aprende o combate.",
    abilities: [16, 13, 15, 9, 14, 11],
    hitDie: 10,
    armorClass: 18,
    items: ["Espada longa", "Escudo", "Cota de malha"],
  },
  {
    id: "half-orc-barbarian",
    race: "Meio-orc",
    characterClass: "Bárbaro",
    playStyle: "Impacto e resistência",
    pitch:
      "Use um machado grande e entre em Fúria nos combates mais duros. É uma boa opção se você quer chegar perto e aguentar pressão.",
    abilities: [17, 13, 15, 8, 12, 10],
    hitDie: 12,
    armorClass: 13,
    items: ["Machado grande", "Machadinha"],
  },
  {
    id: "lightfoot-rogue",
    race: "Halfling pés-leves",
    characterClass: "Ladino",
    playStyle: "Agilidade e furtividade",
    pitch:
      "Lute de perto com uma rapieira e aproveite as aberturas criadas pelos aliados. Combina com quem quer agir com agilidade e discrição.",
    abilities: [8, 17, 14, 12, 13, 11],
    hitDie: 8,
    armorClass: 14,
    items: ["Rapieira", "Armadura de couro", "Adaga", "Ferramentas de ladrão"],
  },
];

export function recommendDndStarters(briefing: string): Starter[] {
  const idea = normalizeTerm(briefing);
  const preferredId = /\b(?:ladin[oa]|halfling|furtiv\w*|discret\w*|agil\w*)\b/.test(idea)
    ? "lightfoot-rogue"
    : /\b(?:barbar[oa]|meio[ -]orc|furia|machado|aguentar dano)\b/.test(idea)
      ? "half-orc-barbarian"
      : "human-fighter";
  const preferred = starters.find(({ id }) => id === preferredId);
  return preferred ? [preferred, ...starters.filter(({ id }) => id !== preferredId)] : starters;
}

export function createDndStarter(starter: Starter): GeneratedCharacter {
  const { race, characterClass, abilities, hitDie, armorClass, items } = starter;
  const constitution = abilities[2];
  return {
    nome: "Nome a escolher",
    raca: race,
    classe: characterClass,
    nivel: 1,
    vida: hitDie + Math.floor((constitution - 10) / 2),
    mana: 0,
    atributos: ["FOR", "DES", "CON", "INT", "SAB", "CAR"].map((nome, i) => ({
      nome,
      valor: abilities[i]!,
    })),
    pericias: [],
    habilidades: [],
    itens: items.map((nome) => ({ nome, quantidade: 1, bonus: "", dano: "", descricao: "" })),
    historia: "",
    systemId: "dnd5e",
    edition: DND5E_EDITION,
    validationStatus: "unchecked",
    systemData: { bonusProficiencia: 2, classeArmadura: armorClass },
  };
}
