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
    items: ["Rapieira", "Armadura de couro", "Adaga", "Ferramentas de ladrão"],
  },
  {
    id: "hill-dwarf-cleric",
    race: "Anão da colina",
    characterClass: "Clérigo",
    playStyle: "Cura e proteção",
    pitch: "Proteja o grupo com armadura e magias de cura do Domínio da Vida.",
    abilities: [13, 10, 16, 8, 16, 12],
    hitDie: 8,
    items: ["Maça", "Escudo", "Cota de malha", "Símbolo sagrado"],
  },
];

const ancestries: Record<string, { race: string; bonus: number[] }> = {
  Anão: { race: "Anão da colina", bonus: [0, 0, 2, 0, 1, 0] },
  Draconato: { race: "Draconato", bonus: [2, 0, 0, 0, 0, 1] },
  Elfo: { race: "Alto elfo", bonus: [0, 2, 0, 1, 0, 0] },
  Gnomo: { race: "Gnomo das rochas", bonus: [0, 0, 1, 2, 0, 0] },
  Halfling: { race: "Halfling pés-leves", bonus: [0, 2, 0, 0, 0, 1] },
  Humano: { race: "Humano", bonus: [1, 1, 1, 1, 1, 1] },
  "Meio-elfo": { race: "Meio-elfo", bonus: [0, 1, 1, 0, 0, 2] },
  "Meio-orc": { race: "Meio-orc", bonus: [2, 0, 1, 0, 0, 0] },
  Tiefling: { race: "Tiefling", bonus: [0, 0, 0, 1, 0, 2] },
};

export function recommendDndStarters(briefing: string, ancestry?: string): Starter[] {
  const idea = normalizeTerm(briefing);
  const preferredId = /\b(?:ladin[oa]|halfling|furtiv\w*|discret\w*|agil\w*)\b/.test(idea)
    ? "lightfoot-rogue"
    : /\b(?:barbar[oa]|meio[ -]orc|furia|machado|aguentar dano)\b/.test(idea)
      ? "half-orc-barbarian"
      : /\b(?:clerig[oa]|curar?|curandeir[oa]|conjur\w*)\b/.test(idea)
        ? "hill-dwarf-cleric"
        : "human-fighter";
  const preferred = starters.find(({ id }) => id === preferredId);
  const ordered = preferred
    ? [preferred, ...starters.filter(({ id }) => id !== preferredId)]
    : starters;
  const chosen = ancestry ? ancestries[ancestry] : undefined;
  if (!chosen) return ordered;
  return ordered.map((starter) => {
    if (starter.race === chosen.race) return starter;
    const previous = Object.values(ancestries).find(({ race }) => race === starter.race)!;
    const [str, dex, con, int, wis, cha] = starter.abilities.map(
      (value, index) => value - previous.bonus[index]! + chosen.bonus[index]!,
    ) as Starter["abilities"];
    return {
      ...starter,
      race: chosen.race,
      abilities: [str, dex, con, int, wis, cha],
      pitch: `Use o conjunto padrão de atributos desta classe com os ajustes de ${chosen.race}.`,
    };
  });
}

const skillNames = [
  ["Atletismo"],
  ["Acrobacia", "Furtividade", "Prestidigitação"],
  [],
  ["Arcanismo", "História", "Investigação", "Natureza", "Religião"],
  ["Adestrar Animais", "Intuição", "Medicina", "Percepção", "Sobrevivência"],
  ["Atuação", "Enganação", "Intimidação", "Persuasão"],
];

const training = {
  "human-fighter": ["Atletismo", "Percepção"],
  "half-orc-barbarian": ["Atletismo", "Sobrevivência"],
  "lightfoot-rogue": ["Acrobacia", "Furtividade", "Prestidigitação", "Investigação"],
  "hill-dwarf-cleric": ["Medicina", "Persuasão"],
};

export const dndStarterSkillChoices: Record<string, [string, string]> = {
  "human-fighter": ["Percepção", "Sobrevivência"],
  "half-orc-barbarian": ["Sobrevivência", "Natureza"],
  "lightfoot-rogue": ["Investigação", "Percepção"],
  "hill-dwarf-cleric": ["Medicina", "História"],
};

const modifier = (score: number) => Math.floor((score - 10) / 2);
const signed = (bonus: number) => (bonus >= 0 ? `+${bonus}` : String(bonus));

export function createDndStarter(
  starter: Starter,
  alternate = false,
  skillChoice?: string,
): GeneratedCharacter {
  const { race, characterClass, abilities, hitDie, items } = starter;
  const constitution = abilities[2];
  const fighter = starter.id === "human-fighter";
  const barbarian = starter.id === "half-orc-barbarian";
  const rogue = starter.id === "lightfoot-rogue";
  const cleric = starter.id === "hill-dwarf-cleric";
  const choices = dndStarterSkillChoices[starter.id]!;
  const racialSkills =
    race === "Alto elfo" ? ["Percepção"] : race === "Meio-orc" ? ["Intimidação"] : [];
  const proficiencies = new Set([
    "Intuição",
    "Religião",
    ...racialSkills,
    ...training[starter.id as keyof typeof training].map((skill) =>
      skill === choices[0]
        ? (skillChoice === choices[1] && !racialSkills.includes(choices[1])) ||
          racialSkills.includes(skill)
          ? choices[1]
          : skill
        : skill,
    ),
  ]);
  if (race === "Meio-elfo") {
    for (const skill of ["Percepção", "Persuasão", "Enganação"]
      .filter((skill) => !proficiencies.has(skill))
      .slice(0, 2)) {
      proficiencies.add(skill);
    }
  }
  const small = race === "Halfling pés-leves" || race === "Gnomo das rochas";
  const weaponModifier = modifier(abilities[rogue ? 1 : 0]);
  const [weapon, damageDie] = fighter
    ? ["Espada longa", alternate ? "1d10" : "1d8"]
    : barbarian
      ? small
        ? ["Machado de batalha", "1d10"]
        : ["Machado grande", "1d12"]
      : cleric
        ? ["Maça", "1d6"]
        : ["Rapieira", "1d8"];
  const dexterity = modifier(abilities[1]);
  const currentArmor =
    fighter || cleric
      ? 16 + (fighter && alternate ? 0 : 2)
      : rogue
        ? 11 + dexterity
        : 10 + dexterity + modifier(constitution);
  const wisdom = modifier(abilities[4]);
  const prepared = ["Palavra Curativa", "Santuário", "Escudo da Fé", "Detectar Magia"].slice(
    0,
    1 + wisdom,
  );
  return {
    nome: "Nome a escolher",
    raca: race,
    classe: characterClass,
    nivel: 1,
    vida: hitDie + modifier(constitution) + (race === "Anão da colina" ? 1 : 0),
    mana: 0,
    atributos: ["FOR", "DES", "CON", "INT", "SAB", "CAR"].map((nome, i) => ({
      nome,
      valor: abilities[i]!,
    })),
    pericias: skillNames.flatMap((names, index) =>
      names.map((nome) => ({
        nome,
        valor:
          modifier(abilities[index]!) +
          (proficiencies.has(nome) ? 2 : 0) +
          (rogue && ["Furtividade", "Prestidigitação"].includes(nome) ? 2 : 0),
      })),
    ),
    habilidades: fighter
      ? [
          {
            nome: "Retomar o Fôlego",
            origem: "Classe",
            descricao: "Como ação bônus, recupere 1d10 + 1 PV. Um uso por descanso curto ou longo.",
          },
          {
            nome: "Defesa",
            origem: "Estilo de luta",
            descricao: "Recebe +1 na CA enquanto usa armadura.",
          },
        ]
      : barbarian
        ? [
            {
              nome: "Fúria",
              origem: "Classe",
              descricao:
                "Dois usos por descanso longo. Em fúria, acrescente +2 ao dano de ataques corpo a corpo com Força e confira os demais efeitos.",
            },
          ]
        : cleric
          ? [
              {
                nome: "Conjuração",
                origem: "Classe",
                descricao: `Sabedoria. CD ${10 + wisdom}, ataque mágico ${signed(2 + wisdom)} e dois espaços de 1º círculo por descanso longo.`,
              },
              {
                nome: "Truques",
                origem: "Magias",
                descricao: "Orientação, Chama Sagrada e Taumaturgia.",
              },
              {
                nome: "Magias preparadas",
                origem: "Magias",
                descricao: `Curar Ferimentos e Bênção pelo domínio. Escolhas de classe: ${prepared.join(", ")}.`,
              },
              {
                nome: "Discípulo da Vida",
                origem: "Domínio",
                descricao:
                  "Magias de cura de 1º círculo ou superior recuperam PV adicionais iguais a 2 + círculo da magia.",
              },
            ]
          : [
              {
                nome: "Ataque Furtivo",
                origem: "Classe",
                descricao:
                  "Acrescente 1d6 ao dano uma vez por turno quando as condições do ataque furtivo forem atendidas.",
              },
            ],
    itens: items
      .map((nome) => (small && nome === "Machado grande" ? weapon : nome))
      .filter((nome) => !(fighter && alternate && nome === "Escudo"))
      .map((nome) => ({
        nome,
        quantidade: 1,
        bonus: nome === weapon ? signed(weaponModifier + 2) : "",
        dano: nome === weapon ? `${damageDie}${signed(weaponModifier)}` : "",
        descricao:
          nome === weapon && ((fighter && alternate) || (barbarian && small))
            ? "Empunhada com as duas mãos."
            : "",
      })),
    historia: "",
    systemId: "dnd5e",
    edition: DND5E_EDITION,
    validationStatus: "unchecked",
    systemData: {
      antecedente: "Acólito",
      dadoVida: hitDie,
      bonusProficiencia: 2,
      classeArmadura: currentArmor + (fighter ? 1 : 0),
      periciasProficientes: [...proficiencies].join(", "),
      ...(cleric ? { cdMagia: 10 + wisdom, ataqueMagico: 2 + wisdom, espacosCirculo1: 2 } : {}),
    },
  };
}
