import type { RpgSystemProfile } from "../systems/types";

const string = { type: "string" };
const number = { type: "number" };
const integer = { type: "integer" };

const nameValueRow = {
  type: "object",
  additionalProperties: false,
  properties: { nome: string, valor: number },
  required: ["nome", "valor"],
};

const abilityRow = {
  type: "object",
  additionalProperties: false,
  properties: { nome: string, origem: string, descricao: string },
  required: ["nome", "origem", "descricao"],
};

const itemRow = {
  type: "object",
  additionalProperties: false,
  properties: {
    nome: string,
    quantidade: integer,
    bonus: string,
    dano: string,
    descricao: string,
  },
  required: ["nome", "quantidade", "bonus", "dano", "descricao"],
};

const creationTip = {
  type: "object",
  additionalProperties: false,
  properties: { campo: string, sugestao: string, motivo: string },
  required: ["campo", "sugestao", "motivo"],
};

/**
 * Strict Structured Outputs contract supported by Groq's GPT-OSS models.
 * Keep it deliberately limited to the JSON Schema subset accepted by Groq.
 */
export const groqCharacterSchema = {
  type: "object",
  additionalProperties: false,
  properties: {
    nome: string,
    raca: string,
    classe: string,
    nivel: integer,
    vida: number,
    mana: number,
    atributos: { type: "array", items: nameValueRow },
    pericias: { type: "array", items: nameValueRow },
    habilidades: { type: "array", items: abilityRow },
    itens: { type: "array", items: itemRow },
    historia: string,
    sugestoes: { type: "array", items: creationTip },
  },
  required: [
    "nome",
    "raca",
    "classe",
    "nivel",
    "vida",
    "mana",
    "atributos",
    "pericias",
    "habilidades",
    "itens",
    "historia",
    "sugestoes",
  ],
};

export function groqSchemaForProfile(profile?: RpgSystemProfile) {
  if (!profile?.extra) return groqCharacterSchema;
  const fields = profile.extra.outputFields;
  return {
    ...groqCharacterSchema,
    properties: {
      ...groqCharacterSchema.properties,
      systemId: string,
      edition: string,
      systemData: {
        type: "object",
        additionalProperties: false,
        properties: fields,
        required: Object.keys(fields),
      },
    },
    required: [...groqCharacterSchema.required, "systemId", "edition", "systemData"],
  };
}
