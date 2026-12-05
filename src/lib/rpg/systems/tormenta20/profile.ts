import { z } from "zod";
import { T20_EDITION } from "../catalog";
import type { RpgSystemProfile } from "../types";
import { reviewT20LevelOne } from "./rules";

export const tormenta20Profile: RpgSystemProfile = {
  id: "tormenta20",
  edition: T20_EDITION,
  schemaVersion: "1",
  status: "review",
  source: {
    title: "Tormenta20 — Livro Básico, Jogo do Ano",
    edition: "2ª edição, setembro de 2022",
    url: "https://jamboeditora.com.br/produto/tormenta20-edicao-jogo-do-ano/",
    license: "Referência editorial. A licença aberta da Jambô tem restrições para aplicativos.",
    notes: "Implementação própria de regras de nível 1. Consulte o livro para completar a ficha.",
  },
  mechanical: {
    attributes: {
      FOR: ["força"],
      DES: ["destreza"],
      CON: ["constituição"],
      INT: ["inteligência"],
      SAB: ["sabedoria"],
      CAR: ["carisma"],
    },
    forbiddenAttributes: ["AGI", "PRE", "VIG"],
    attributeRange: [-3, 6],
    maxLevel: 1,
    creationSteps: [
      "Use valores de atributo diretamente, inclusive negativos ou zero. Compre os valores-base com 10 pontos: −1 devolve 1 ponto, e 0, 1, 2, 3, 4 custam 0, 1, 2, 4, 7.",
      "Em atributosBase, use seis inteiros separados por vírgula, na ordem FOR, DES, CON, INT, SAB, CAR, antes de aplicar raça. Humanos recebem +1 em três distintos. Anões recebem DES −1, CON +2, SAB +1.",
      "Registre origem e defesaBase (10 + DES, com o bônus racial de +1 para minotauro, antes de equipamento ou poderes). Nas perícias, liste somente escolhas treinadas e use atributo-chave + 2 para o bônus básico de nível 1.",
      "Para este piloto, calcule PV e PM basais de humanos, anões e minotauros: guerreiro 20 + CON e 3 PM, bárbaro 24 + CON e 3 PM, ladino 12 + CON e 4 PM. Some 3 PV se for anão. Minotauros ajustam FOR +2, CON +1 e SAB −1. Preserve escolhas expressas fora desse recorte e indique revisão.",
    ],
    dice: "Para testes, use d20 + valor do atributo ou bônus da perícia aplicável.",
    resources: ["Pontos de Vida (PV)", "Pontos de Mana (PM)"],
    incompatibleTerms: ["bonus de proficiencia", "espacos de magia", "classe de armadura", "nex"],
    usesMana: true,
  },
  narrative: {
    setting: "Fantasia heroica. Use a história e o cenário indicados pelo jogador.",
    tone: "Aventureiro, em português claro.",
    themes: ["aventura", "trabalho em equipe"],
    uncertaintyPolicy: "Trate detalhes não informados como sugestões para a mesa.",
  },
  extra: {
    schema: z.strictObject({
      origem: z.string().trim().min(1).max(80),
      atributosBase: z.string().trim().min(1).max(35),
      defesaBase: z.number().int(),
    }),
    outputFields: {
      origem: { type: "string" },
      atributosBase: { type: "string" },
      defesaBase: { type: "integer" },
    },
  },
  normalizeRules: reviewT20LevelOne,
};
