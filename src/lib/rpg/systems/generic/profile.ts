import type { RpgSystemProfile } from "../types";

export const genericProfile: RpgSystemProfile = {
  id: "generic",
  edition: "generic-v1",
  schemaVersion: "1",
  status: "active",
  source: {
    title: "Grimório",
    edition: "generic-v1",
    license: "Perfil original do Grimório",
    notes: "Convenções flexíveis de criação.",
  },
  mechanical: {
    attributes: {},
    forbiddenAttributes: [],
    maxLevel: 30,
    creationSteps: ["Adapte atributos, perícias, habilidades e equipamento à ideia do jogador."],
    dice: "Use dados adequados ao conceito.",
    resources: [],
    incompatibleTerms: [],
    usesMana: true,
  },
  narrative: {
    setting: "Use o cenário indicado pelo jogador.",
    tone: "Adapte o tom ao conceito.",
    themes: [],
    uncertaintyPolicy: "Trate detalhes incertos como sugestões.",
  },
};
