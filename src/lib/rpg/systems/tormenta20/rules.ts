import type { GeneratedCharacter } from "../../ai/types";
import { normalizeTerm } from "../catalog";
import type { RuleViolation } from "../types";

export const t20Attributes = ["FOR", "DES", "CON", "INT", "SAB", "CAR"] as const;

const classes = {
  guerreiro: { pv: 20, pm: 3 },
  barbaro: { pv: 24, pm: 3 },
  ladino: { pv: 12, pm: 4 },
};

const pointCosts = [-1, 0, 1, 2, 4, 7];
const dwarfAdjustments = [0, -1, 2, 0, 1, 0];
const minotaurAdjustments = [2, 0, 1, 0, -1, 0];

export function t20FixedRaceAdjustments(race: string) {
  const key = normalizeTerm(race)
    .replace(/^ana$/, "anao")
    .replace(/^minotaura$/, "minotauro");
  return key === "anao" ? dwarfAdjustments : key === "minotauro" ? minotaurAdjustments : undefined;
}

export function t20PointCost(base: number[]) {
  if (
    base.length !== t20Attributes.length ||
    base.some((n) => !Number.isInteger(n) || n < -1 || n > 4)
  )
    return null;
  return base.reduce((sum, n) => sum + pointCosts[n + 1]!, 0);
}

export function t20LevelOneStats(race: string, characterClass: string, con: number, dex: number) {
  const classId = normalizeTerm(characterClass).replace(/a$/, "o");
  const ancestry = normalizeTerm(race)
    .replace(/^ana$/, "anao")
    .replace(/^humana$/, "humano")
    .replace(/^minotaura$/, "minotauro");
  if (!Object.hasOwn(classes, classId) || !["humano", "anao", "minotauro"].includes(ancestry))
    return null;
  const stats = classes[classId as keyof typeof classes];
  return {
    pv: stats.pv + con + (ancestry === "anao" ? 3 : 0),
    pm: stats.pm,
    defesaBase: 10 + dex + (ancestry === "minotauro" ? 1 : 0),
  };
}

const skills = new Map<string, (typeof t20Attributes)[number]>([
  ["luta", "FOR"],
  ["atletismo", "FOR"],
  ["acrobacia", "DES"],
  ["cavalgar", "DES"],
  ["furtividade", "DES"],
  ["iniciativa", "DES"],
  ["ladinagem", "DES"],
  ["pilotagem", "DES"],
  ["pontaria", "DES"],
  ["reflexos", "DES"],
  ["fortitude", "CON"],
  ["conhecimento", "INT"],
  ["guerra", "INT"],
  ["investigacao", "INT"],
  ["misticismo", "INT"],
  ["nobreza", "INT"],
  ["oficio", "INT"],
  ["cura", "SAB"],
  ["intuicao", "SAB"],
  ["percepcao", "SAB"],
  ["religiao", "SAB"],
  ["sobrevivencia", "SAB"],
  ["vontade", "SAB"],
  ["adestramento", "CAR"],
  ["atuacao", "CAR"],
  ["diplomacia", "CAR"],
  ["enganacao", "CAR"],
  ["intimidacao", "CAR"],
  ["jogatina", "CAR"],
]);

export function t20TrainedSkills(names: string[], attributes: readonly number[]) {
  return names.flatMap((nome) => {
    const key = skills.get(normalizeTerm(nome).replace(/^oficio\s*\(.+\)$/, "oficio"));
    return key ? [{ nome, valor: attributes[t20Attributes.indexOf(key)]! + 2 }] : [];
  });
}

export function reviewT20LevelOne(
  character: GeneratedCharacter,
  report: (issue: RuleViolation) => void,
): GeneratedCharacter {
  const issue = (
    code: string,
    path: string,
    message: string,
    severity: RuleViolation["severity"] = "warning",
  ) => report({ code, path, message, severity, source: "mechanical" });
  const final = t20Attributes.map(
    (name) => character.atributos.find(({ nome }) => nome === name)!.valor,
  );
  const race = normalizeTerm(character.raca);
  const baseText = String(character.systemData?.["atributosBase"] ?? "");
  const parts = baseText.split(",").map((s) => s.trim());
  const base = parts.every((s) => /^-?\d+$/.test(s)) ? parts.map(Number) : [];
  const cost = t20PointCost(base);
  if (cost === null || cost > 10) {
    issue(
      "T20_POINT_BUY",
      "systemData.atributosBase",
      "Informe seis atributos comprados, de −1 a 4, dentro de 10 pontos.",
      "error",
    );
    return character;
  }
  const adjustment = final.map((n, i) => n - base[i]!);
  if (
    ["humano", "humana"].includes(race) &&
    (adjustment.some((n) => n !== 0 && n !== 1) || adjustment.filter((n) => n === 1).length !== 3)
  ) {
    issue(
      "T20_HUMAN_ATTRIBUTES",
      "atributos",
      "Para humano, aplique +1 em três atributos diferentes.",
      "error",
    );
    return character;
  }
  const fixed = t20FixedRaceAdjustments(race);
  if (fixed && adjustment.some((n, i) => n !== fixed[i])) {
    issue(
      ["anao", "ana"].includes(race) ? "T20_DWARF_ATTRIBUTES" : "T20_MINOTAUR_ATTRIBUTES",
      "atributos",
      ["anao", "ana"].includes(race)
        ? "Para anão, ajuste DES −1, CON +2 e SAB +1."
        : "Para minotauro, ajuste FOR +2, CON +1 e SAB −1.",
      "error",
    );
    return character;
  }
  const stats = t20LevelOneStats(character.raca, character.classe, final[2]!, final[1]!);
  if (!stats) {
    issue(
      "T20_SCOPE",
      "classe",
      "O cálculo automático de PV e PM cobre humanos, anões e minotauros guerreiros, bárbaros ou ladinos.",
    );
    return character;
  }
  if (character.vida !== stats.pv)
    issue(
      "T20_PV",
      "vida",
      `PV iniciais recalculados para ${stats.pv}, antes de poderes adicionais.`,
    );
  if (character.mana !== stats.pm)
    issue(
      "T20_PM",
      "mana",
      `PM iniciais recalculados para ${stats.pm}, antes de poderes adicionais.`,
    );
  if (character.systemData?.["defesaBase"] !== stats.defesaBase)
    issue(
      "T20_DEFENSE",
      "systemData.defesaBase",
      `Defesa sem equipamento recalculada para ${stats.defesaBase}.`,
    );
  const computed = t20TrainedSkills(
    character.pericias.map(({ nome }) => nome),
    final,
  );
  const byName = new Map(computed.map(({ nome, valor }) => [nome, valor]));
  let revisedSkills = false;
  const pericias = character.pericias.map((skill) => {
    const valor = byName.get(skill.nome);
    if (valor === undefined || valor === skill.valor) return skill;
    revisedSkills = true;
    return { ...skill, valor };
  });
  if (revisedSkills)
    issue(
      "T20_SKILL",
      "pericias",
      "Recalculados os bônus das perícias listadas como treinadas, antes de penalidades de equipamento ou poderes.",
    );
  if (computed.length !== character.pericias.length)
    issue(
      "T20_SKILL_NAME",
      "pericias",
      "Há nomes de perícias fora da lista reconhecida. Confira esses nomes no livro.",
    );
  return {
    ...character,
    vida: stats.pv,
    mana: stats.pm,
    pericias,
    systemData: { ...character.systemData, defesaBase: stats.defesaBase },
  };
}
