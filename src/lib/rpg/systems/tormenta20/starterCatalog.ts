import type { GeneratedCharacter } from "../../ai/types";
import { normalizeTerm, T20_EDITION } from "../catalog";
import {
  t20Attributes,
  t20FixedRaceAdjustments,
  t20LevelOneStats,
  t20TrainedSkills,
} from "./rules";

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

export function recommendT20Starters(briefing: string, race?: string) {
  const idea = normalizeTerm(briefing);
  const first = /furtiv|ladin|discret|armadilh/.test(idea)
    ? 2
    : /barbar|selvag|furia|machado/.test(idea)
      ? 1
      : 0;
  const ordered = [starters[first]!, ...starters.filter((_, index) => index !== first)];
  if (!race || !["Anão", "Humano", "Minotauro"].includes(race)) return ordered;
  return ordered.map((starter) => {
    if (starter.race === race) return starter;
    const adjustment = t20FixedRaceAdjustments(race) ?? [1, 1, 1, 0, 0, 0];
    const trained =
      starter.race === "Humano"
        ? starter.trained.slice(0, -2)
        : [...starter.trained, "Atletismo", "Percepção"];
    return {
      ...starter,
      race,
      scores: starter.base.map((value, index) => value + adjustment[index]!),
      trained,
      pitch: `Comece como ${race.toLowerCase()} com a classe e a origem sugerida ${starter.origin}.`,
    };
  });
}

export function createT20Starter(starter: Starter): GeneratedCharacter {
  return buildT20Starter(starter);
}

export function createGuidedT20Starter(
  starter: Starter,
  withoutArmor: boolean,
): GeneratedCharacter {
  const character = buildT20Starter(starter, withoutArmor);
  const baseDefense = Number(character.systemData?.["defesaBase"]);
  return {
    ...character,
    systemData: { ...character.systemData, defesa: baseDefense + (withoutArmor ? 0 : 2) },
  };
}

function buildT20Starter(starter: Starter, withoutArmor = false): GeneratedCharacter {
  const stats = t20LevelOneStats(
    starter.race,
    starter.characterClass,
    starter.scores[2]!,
    starter.scores[1]!,
  )!;
  const fighter = starter.id === "dwarf-fighter";
  const barbarian = starter.id === "human-barbarian";
  const minotaur = starter.race === "Minotauro";
  const weapon = fighter ? "Espada longa" : barbarian ? "Machado grande" : "Adaga";
  const die = fighter ? "1d8" : barbarian ? "1d12" : "1d4";
  const strength = starter.scores[0]!;
  const signed = (bonus: number) => (bonus >= 0 ? `+${bonus}` : String(bonus));
  const character: GeneratedCharacter = {
    nome: "Nome a escolher",
    raca: starter.race,
    classe: starter.characterClass,
    nivel: 1,
    vida: stats.pv,
    mana: stats.pm,
    atributos: t20Attributes.map((nome, index) => ({ nome, valor: starter.scores[index]! })),
    pericias: t20TrainedSkills(starter.trained, starter.scores),
    habilidades: fighter
      ? [
          {
            nome: "Ataque Especial",
            origem: "Classe",
            descricao:
              "Você pode gastar 1 PM para ganhar +4 no teste de ataque ou na rolagem de dano.",
          },
        ]
      : barbarian
        ? [
            {
              nome: "Fúria",
              origem: "Classe",
              descricao:
                "Ao entrar em fúria, considere o bônus de +2 em ataques corpo a corpo e no dano. Confira custo, duração e restrições no livro.",
            },
          ]
        : [
            {
              nome: "Ataque Furtivo",
              origem: "Classe",
              descricao:
                "Acrescente 1d6 de dano quando o ataque cumprir as condições da habilidade.",
            },
          ],
    itens: [
      {
        nome: weapon,
        quantidade: 1,
        bonus: signed(strength + 2),
        dano: `${die}${signed(strength)}`,
        descricao: "Ataque corpo a corpo com Força, sem efeitos situacionais.",
      },
      ...(minotaur
        ? [
            {
              nome: "Chifres",
              quantidade: 1,
              bonus: signed(strength + 2),
              dano: `1d6${signed(strength)}`,
              descricao:
                "Arma natural perfurante. Pode complementar o ataque com outra arma mediante gasto de 1 PM, uma vez por rodada.",
            },
          ]
        : []),
      ...(!withoutArmor
        ? [
            {
              nome: "Armadura de couro",
              quantidade: 1,
              bonus: "+2 Defesa",
              dano: "",
              descricao: "",
            },
          ]
        : []),
    ],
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
  if (minotaur) {
    character.habilidades.push(
      {
        nome: "Couro Rígido",
        origem: "Raça",
        descricao: "O bônus racial de +1 já está incluído na Defesa base.",
      },
      {
        nome: "Faro",
        origem: "Raça",
        descricao:
          "O olfato ajuda a perceber inimigos próximos que você não consegue enxergar. Confira as condições no livro.",
      },
      {
        nome: "Medo de Altura",
        origem: "Raça",
        descricao: "Você fica abalado ao lado de uma queda de pelo menos 3 metros.",
      },
    );
  }
  return character;
}
