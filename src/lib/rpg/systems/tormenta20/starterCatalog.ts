import type { GeneratedCharacter } from "../../ai/types";
import { normalizeTerm, T20_EDITION } from "../catalog";
import { t20Attributes, t20LevelOneStats, t20TrainedSkills } from "./rules";

const starters = [
  {
    id: "dwarf-fighter",
    race: "Anão",
    characterClass: "Guerreiro",
    origin: "Soldado",
    playStyle: "Linha de frente",
    pitch:
      "Para proteger o grupo e aprender a atacar de perto. A Constituição e a herança anã aumentam os PV iniciais.",
    base: [3, 2, 2, 0, 1, 1],
    scores: [3, 1, 4, 0, 2, 1],
    trained: ["Luta", "Fortitude", "Iniciativa", "Reflexos", "Guerra", "Pontaria"],
  },
  {
    id: "human-barbarian",
    race: "Humano",
    characterClass: "Bárbaro",
    origin: "Selvagem",
    playStyle: "Impacto e resistência",
    pitch: "Para quem quer enfrentar o perigo de perto e sobreviver longe das cidades.",
    base: [3, 2, 3, 0, 0, 0],
    scores: [4, 3, 4, 0, 0, 0],
    trained: [
      "Luta",
      "Fortitude",
      "Atletismo",
      "Iniciativa",
      "Intimidação",
      "Vontade",
      "Reflexos",
      "Sobrevivência",
      "Percepção",
      "Cavalgar",
    ],
  },
  {
    id: "human-rogue",
    race: "Humano",
    characterClass: "Ladino",
    origin: "Pivete",
    playStyle: "Furtividade e exploração",
    pitch:
      "Para quem quer abrir caminho ao grupo, explorar lugares perigosos e agir com discrição.",
    base: [-1, 4, 1, 2, 1, 0],
    scores: [-1, 5, 2, 2, 2, 0],
    trained: [
      "Ladinagem",
      "Reflexos",
      "Acrobacia",
      "Atletismo",
      "Cavalgar",
      "Conhecimento",
      "Diplomacia",
      "Enganação",
      "Percepção",
      "Luta",
      "Furtividade",
      "Iniciativa",
      "Vontade",
      "Fortitude",
      "Cura",
      "Investigação",
    ],
  },
];

type Starter = (typeof starters)[number];

export function recommendT20Starters(briefing: string) {
  const idea = normalizeTerm(briefing);
  const first = /furtiv|ladin|discret|armadilh/.test(idea)
    ? 2
    : /barbar|selvag|furia|machado/.test(idea)
      ? 1
      : 0;
  return [starters[first]!, ...starters.filter((_, index) => index !== first)];
}

export function createT20Starter(starter: Starter): GeneratedCharacter {
  const stats = t20LevelOneStats(
    starter.race,
    starter.characterClass,
    starter.scores[2]!,
    starter.scores[1]!,
  )!;
  return {
    nome: "Nome a escolher",
    raca: starter.race,
    classe: starter.characterClass,
    nivel: 1,
    vida: stats.pv,
    mana: stats.pm,
    atributos: t20Attributes.map((nome, index) => ({ nome, valor: starter.scores[index]! })),
    pericias: t20TrainedSkills(starter.trained, starter.scores),
    habilidades: [],
    itens: [],
    historia: "",
    systemId: "tormenta20",
    edition: T20_EDITION,
    validationStatus: "unchecked",
    systemData: {
      origem: starter.origin,
      atributosBase: starter.base.join(","),
      defesaBase: stats.defesaBase,
    },
  };
}
