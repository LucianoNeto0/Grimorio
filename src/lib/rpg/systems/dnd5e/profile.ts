import { z } from "zod";
import { DND5E_EDITION } from "../catalog";
import type { MechanicalProfile, NarrativeProfile, RpgSystemProfile } from "../types";

const mechanical: MechanicalProfile = {
  attributes: {
    FOR: ["força", "str", "strength"],
    DES: ["destreza", "dex", "dexterity"],
    CON: ["constituição", "constitution"],
    INT: ["inteligência", "intelligence"],
    SAB: ["sabedoria", "wis", "wisdom"],
    CAR: ["carisma", "cha", "charisma"],
  },
  forbiddenAttributes: ["AGI", "agilidade", "PRE", "presença", "VIG", "vigor"],
  maxLevel: 20,
  creationSteps: [
    "Escolha raça, classe e antecedente do SRD 5.1 e siga as escolhas da classe no nível solicitado.",
    "Use pontuações de atributo (não modificadores). Como base, distribua 15, 14, 13, 12, 10 e 8 antes dos ajustes.",
    "Preencha PV, perícias, traços e equipamento de acordo com as escolhas. Use espaços de magia quando aplicável e mana igual a zero.",
  ],
  dice: "Testes usam d20. Dados de Vida e de dano variam conforme classe e equipamento.",
  resources: ["Pontos de vida", "Dados de Vida", "Espaços de magia"],
  incompatibleTerms: [
    "nex",
    "pontos de esforço",
    "pontos de mana",
    "pontos de ação heroica",
    "elemento paranormal",
    "pathfinder society",
  ],
  usesMana: false,
};

const narrative: NarrativeProfile = {
  setting: "Fantasia de aventura em um mundo próprio ou no cenário solicitado pelo jogador.",
  tone: "Aventura fantástica coerente com a ideia do jogador.",
  themes: ["exploração", "magia", "escolhas difíceis"],
  uncertaintyPolicy: "Apresente detalhes de cenário inventados como sugestões de campanha.",
};

export const dnd5eProfile: RpgSystemProfile = {
  id: "dnd5e",
  edition: DND5E_EDITION,
  schemaVersion: "1",
  status: "review",
  mechanical,
  narrative,
  source: {
    title: "System Reference Document 5.1",
    edition: "D&D 5e (2014), SRD 5.1",
    url: "https://media.dndbeyond.com/compendium-images/srd/5.1/SRD_CC_v5.1.pdf",
    license: "CC-BY-4.0",
    notes: "Regras resumidas para criação de personagens. Perfil simplificado.",
  },
  extra: {
    schema: z.strictObject({
      antecedente: z.string().trim().min(1).max(80),
      bonusProficiencia: z.number().int(),
    }),
    outputFields: { antecedente: { type: "string" }, bonusProficiencia: { type: "integer" } },
    derive: ({ nivel }) => ({ bonusProficiencia: 2 + Math.floor((nivel - 1) / 4) }),
  },
};
