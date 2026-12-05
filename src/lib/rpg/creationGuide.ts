import type { GeneratedCharacter } from "./ai/types";
import type { RpgSystemId, RuleViolation } from "./systems/types";

export function localCalculationNotes(character: GeneratedCharacter): string[] {
  const ability = (name: string) => character.atributos.find(({ nome }) => nome === name)?.valor;
  const constitution = ability("CON");
  const dexterity = ability("DES");
  if (constitution === undefined || dexterity === undefined) return [];
  const data = character.systemData;
  const attack = character.itens.find(({ bonus, dano }) => bonus && dano);

  if (character.systemId === "tormenta20") {
    const raceHp = character.raca === "Anão" ? 3 : 0;
    const raceDefense = character.raca === "Minotauro" ? 1 : 0;
    const startingHp = character.vida - constitution - raceHp;
    const baseDefense = Number(data?.["defesaBase"]);
    const armor = Number(data?.["defesa"]) - baseDefense;
    const initial = String(data?.["atributosBase"] ?? "")
      .split(",")
      .map(Number);
    const adjustments = character.atributos.flatMap(({ nome, valor }, index) => {
      const change = valor - initial[index]!;
      return change ? [`${nome} ${change > 0 ? "+" : "−"}${Math.abs(change)}`] : [];
    });

    return [
      `Atributos: compra de 10 pontos. Ajustes de ${character.raca}: ${adjustments.join(", ")}.`,
      `PV: ${startingHp} da classe, CON ${constitution}${raceHp ? " e 3 PV de anão" : ""} = ${character.vida}. PM iniciais da classe: ${character.mana}.`,
      `Defesa: 10 de base, DES ${dexterity}${raceDefense ? ", +1 de Couro Rígido" : ""} e ${armor} do equipamento = ${data?.["defesa"]}.`,
      ...(attack
        ? [`Ataque com ${attack.nome}: ${attack.bonus} no teste de Luta e ${attack.dano} de dano.`]
        : []),
      "No livro Jogo do Ano, confira as seções Atributos Básicos, Raças, Classes, Perícias e Equipamento.",
    ];
  }

  if (character.systemId === "dnd5e") {
    const constitutionModifier = Math.floor((constitution - 10) / 2);
    const dexterityModifier = Math.floor((dexterity - 10) / 2);
    const hasItem = (name: string) => character.itens.some(({ nome }) => nome === name);
    const armor = hasItem("Cota de malha")
      ? "16 da cota de malha"
      : hasItem("Armadura de couro")
        ? `11 do couro e modificador de DES ${dexterityModifier}`
        : `10 de base, modificador de DES ${dexterityModifier} e modificador de CON ${constitutionModifier} pela Defesa sem Armadura`;
    const shield = hasItem("Escudo") ? ", +2 de escudo" : "";
    const style = character.habilidades.some(
      ({ nome, origem }) => nome === "Defesa" && origem === "Estilo de luta",
    )
      ? ", +1 do estilo Defesa"
      : "";
    return [
      `Atributos: conjunto padrão de nível 1 com os ajustes de ${character.raca}.`,
      `PV: ${data?.["dadoVida"]} do Dado de Vida da classe, modificador de CON ${constitutionModifier}${character.raca === "Anão da colina" ? " e 1 PV racial" : ""} = ${character.vida}.`,
      `Classe de Armadura: ${armor}${shield}${style} = ${data?.["classeArmadura"]}. Bônus de proficiência do nível 1: +2.`,
      ...(attack
        ? [`Ataque com ${attack.nome}: ${attack.bonus} no teste e ${attack.dano} de dano.`]
        : []),
      "No Livro do Jogador (2014), confira os capítulos Criação de Personagem, Raças, Classes, Equipamento e Usando Atributos.",
    ];
  }
  return [];
}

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
        ? "Este rascunho vem do catálogo de Tormenta20. PV, PM, Defesa e ataque inicial foram calculados. Confira os benefícios da origem e os poderes que se aplicam."
        : "Este rascunho vem do catálogo de D&D. PV, Classe de Armadura, perícias e ataque inicial foram calculados. Confira os traços da raça, as demais proficiências e o equipamento.",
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
  const calculations = source === "catalog" ? localCalculationNotes(character) : [];
  return { checks, summary, tips: character.sugestoes ?? [], violations, calculations };
}

export function creationGuideText({
  calculations,
  checks,
  summary,
  tips,
  violations,
}: ReturnType<typeof creationGuide>) {
  return [
    summary,
    ...(calculations.length
      ? ["Como a ficha foi calculada", ...calculations.map((line) => `• ${line}`)]
      : []),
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
