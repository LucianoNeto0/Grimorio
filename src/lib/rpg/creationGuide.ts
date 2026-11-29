import type { GeneratedCharacter } from "./ai/types";
import type { RpgSystemId, RuleViolation } from "./systems/types";

export function creationGuide(
  character: GeneratedCharacter,
  systemId: RpgSystemId,
  level: number,
  violations: RuleViolation[] = [],
  source: "ai" | "catalog" | "template" = "ai",
) {
  const checks =
    systemId === "dnd5e"
      ? [
          level === 1
            ? "Confira no Livro do Jogador (2014) como distribuir os atributos e aplicar os ajustes de raça e sub-raça."
            : `Confira quais escolhas sua classe oferece até o nível ${level}, como subclasse, melhorias de atributos e novas habilidades.`,
          "Confira o que classe e antecedente concedem: perícias, proficiências, equipamento inicial e Dados de Vida.",
          "Confira PV máximos, Classe de Armadura e bônus de ataque. Se o personagem conjura, confira também truques, magias e espaços por círculo.",
        ]
      : systemId === "tormenta20"
        ? [
            "Confira seus benefícios de raça e origem e as escolhas de perícia da classe.",
            "Escolha equipamento e poderes iniciais. A Defesa base é calculada antes de armadura, escudo e outros bônus.",
            "Confira devoção, magias quando aplicáveis e demais escolhas do nível no livro Jogo do Ano.",
          ]
        : [
            "Confira quais escolhas são obrigatórias na criação e quais opções a mesa permite.",
            "Revise atributos, habilidades e equipamento inicial conforme o sistema e o nível escolhido.",
          ];
  const summaries = {
    catalog:
      systemId === "tormenta20"
        ? "Este rascunho vem do catálogo de Tormenta20. Escolha um nome e confira os poderes e o equipamento para continuar."
        : "Este rascunho vem do catálogo de D&D. Escolha um nome, um antecedente e as perícias para continuar.",
    template:
      "Você começou com uma ficha básica. Preencha o que já decidiu e use a lista abaixo para completar o restante.",
    valid:
      systemId === "tormenta20"
        ? "O Grimório conferiu o recorte de nível 1. Use a lista abaixo para revisar as escolhas de treino, poderes e equipamento."
        : "O Grimório conferiu nível, atributos, uso de mana e dados do perfil. Use a lista abaixo para revisar as demais regras.",
    review:
      "O Grimório fez uma conferência parcial do rascunho. Os avisos mostram o que foi ajustado automaticamente e o que vale revisar.",
    unchecked:
      "A IA montou um rascunho a partir da sua ideia. Neste modo, a conferência das regras é manual. Use a lista abaixo para saber o que revisar.",
  };
  const summary = summaries[source === "ai" ? (character.validationStatus ?? "unchecked") : source];
  return { checks, summary, tips: character.sugestoes ?? [], violations };
}

export function creationGuideText({
  checks,
  summary,
  tips,
  violations,
}: ReturnType<typeof creationGuide>) {
  return [
    summary,
    ...(violations.length
      ? ["Pontos sinalizados na geração", ...violations.map(({ message }) => `• ${message}`)]
      : []),
    ...(tips.length
      ? [
          "Sugestões da IA",
          ...tips.map(({ campo, sugestao, motivo }) => `• ${campo}: ${sugestao} ${motivo}`),
        ]
      : []),
    "O que conferir no livro ou com o mestre",
    ...checks.map((check) => `• ${check}`),
  ].join("\n\n");
}
