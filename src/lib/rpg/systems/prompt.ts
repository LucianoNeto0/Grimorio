import { SYSTEMS } from "./catalog";
import type { GenerationInput, resolveGeneration } from "./registry";
import type { RpgSystemId, RuleViolation } from "./types";

const legacyGuides: Record<RpgSystemId, string> = {
  generic: "Adapte a ficha à ideia do jogador.",
  dnd5e:
    "Use D&D 5e (2014). Registre pontuações, não modificadores, em FOR, DES, CON, INT, SAB e CAR. Use proficiências e equipamento da edição e preencha mana com zero.",
  tormenta20:
    "Use a escala de atributos do Tormenta20 Jogo do Ano (valores diretos, inclusive negativos e zero), pontos de vida, pontos de mana, Defesa, origem e perícias adequadas ao nível.",
  ordem_paranormal: "Use AGI, FOR, INT, PRE e VIG, com origem, perícias e habilidades coerentes.",
  pathfinder2e: "Use FOR, DES, CON, INT, SAB e CAR, perícias treinadas, ancestralidade e talentos.",
};

export function buildSystemPrompt(
  input: GenerationInput,
  selection: NonNullable<ReturnType<typeof resolveGeneration>>,
) {
  const { id, profile } = selection;
  const { mechanical, narrative } = profile;
  const keys = Object.keys(mechanical.attributes);
  const extras = Object.keys(profile.extra?.outputFields ?? {});
  return [
    `IDENTIDADE DO SISTEMA\nSistema: ${SYSTEMS[id].label}\nID: ${id}\n${profile.id === id ? `Edição: ${profile.edition}\n` : ""}Nível: ${input.level}`,
    [
      "REGRAS MECÂNICAS DOCUMENTADAS",
      ...mechanical.creationSteps,
      mechanical.dice,
      ...(keys.length
        ? [`Use exatamente uma entrada para cada atributo obrigatório: ${keys.join(", ")}.`]
        : [legacyGuides[id]]),
      ...(mechanical.resources.length ? [`Recursos: ${mechanical.resources.join(", ")}.`] : []),
      ...(mechanical.incompatibleTerms.length
        ? [`Evite em campos de regras: ${mechanical.incompatibleTerms.join(", ")}.`]
        : []),
    ].join("\n"),
    [
      "DIREÇÃO NARRATIVA",
      narrative.setting,
      narrative.tone,
      ...narrative.themes,
      narrative.uncertaintyPolicy,
      "Faça a história, as habilidades e o equipamento refletirem o conflito da ideia.",
    ].join("\n"),
    [
      "CONTRATO DE SAÍDA",
      "Retorne apenas JSON com os campos comuns da ficha, sem misturar sistemas.",
      "O jogador pode fazer uma pergunta ou indicar somente um estilo de jogo, por exemplo, combate corpo a corpo. Trate perguntas, dúvidas e escolhas em aberto como pedidos de recomendação. Escolha uma raça e uma classe adequadas para o rascunho e explique a recomendação em linguagem de iniciante.",
      "Preserve escolhas explícitas de nome, raça, classe e história. Use o nível selecionado. Em sugestoes, indique uma alternativa de raça, classe ou estilo quando o jogador pedir ajuda para escolher e explique a diferença em termos de jogo.",
      "Em sugestoes, dê 2 a 4 dicas em português simples. Cada dica tem campo, sugestao e motivo em frases curtas.",
      "Indique uma escolha provisória ou um próximo passo concreto para finalizar a ficha, relacionado à classe, ao nível ou à história. Explique por que importa. Aponte incompatibilidades ou opções incertas para revisão com o mestre. Nunca declare a ficha validada.",
      ...(extras.length
        ? [
            `Inclua systemId "${id}", edition "${profile.edition}" e systemData com ${extras.join(", ")}.`,
          ]
        : []),
    ].join("\n"),
    `PEDIDO DO JOGADOR\n${input.idea}`,
  ].join("\n\n");
}

export function correctionFeedback(violations: RuleViolation[]) {
  return violations
    .filter(({ severity }) => severity === "error")
    .slice(0, 12)
    .map(({ path, message }) => `- ${path}: ${message}`)
    .join("\n");
}
