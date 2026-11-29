import type { GeneratedCharacter } from "../ai/types";
import { normalizeTerm } from "./catalog";
import type { RpgSystemProfile, RuleViolation, SystemData } from "./types";

export function validateCharacter(
  character: GeneratedCharacter,
  profile: RpgSystemProfile,
  level: number,
): {
  ok: boolean;
  normalizedCharacter: GeneratedCharacter;
  violations: RuleViolation[];
  derivedFields: SystemData;
} {
  const violations: RuleViolation[] = [];
  const report = (
    code: string,
    path: string,
    message: string,
    source: RuleViolation["source"] = "mechanical",
    severity: RuleViolation["severity"] = "error",
  ) => violations.push({ code, path, message, source, severity });
  const { mechanical, extra } = profile;
  const [min, max] = mechanical.attributeRange ?? [1, 30];
  const names = new Map<string, string>();
  for (const [key, aliases] of Object.entries(mechanical.attributes)) {
    for (const name of [key, ...aliases]) names.set(normalizeTerm(name), key);
  }
  const seen = new Set<string>();
  const attributes = character.atributos.map((attribute, index) => {
    const path = `atributos.${index}`;
    const name = normalizeTerm(attribute.nome);
    const canonical = names.get(name);
    if (mechanical.forbiddenAttributes.some((term) => normalizeTerm(term) === name)) {
      report("ATTRIBUTE_FORBIDDEN", path, "Atributo de outro sistema.", "cross_system");
    } else if (!canonical && names.size) {
      report("ATTRIBUTE_NOT_ALLOWED", path, "Use um dos atributos do perfil.");
    }
    if (!canonical) return attribute;
    if (seen.has(canonical))
      report("ATTRIBUTE_DUPLICATE", path, `Informe ${canonical} somente uma vez.`);
    seen.add(canonical);
    if (!Number.isInteger(attribute.valor) || attribute.valor < min || attribute.valor > max) {
      report("ATTRIBUTE_SCORE", path, `Informe um valor inteiro de ${min} a ${max}.`);
    }
    return { ...attribute, nome: canonical };
  });
  for (const key of Object.keys(mechanical.attributes)) {
    if (!seen.has(key)) report("ATTRIBUTE_REQUIRED", "atributos", `Inclua o atributo ${key}.`);
  }

  if (character.systemId !== profile.id) report("SYSTEM_ID", "systemId", `Use o ID ${profile.id}.`);
  if (character.edition !== profile.edition)
    report("EDITION", "edition", `Use a edição ${profile.edition}.`);
  if (character.nivel !== level || character.nivel > mechanical.maxLevel) {
    report("LEVEL", "nivel", `Use o nível solicitado (${level}).`);
  }
  if (!mechanical.usesMana && character.mana !== 0) {
    report("RESOURCE", "mana", "Use zero para mana nesta edição.", "cross_system");
  }

  const structured = [
    ["raca", character.raca],
    ["classe", character.classe],
    ...character.pericias.map(({ nome }, index) => [`pericias.${index}.nome`, nome]),
    ...character.habilidades.flatMap(({ nome, origem }, index) => [
      [`habilidades.${index}.nome`, nome],
      [`habilidades.${index}.origem`, origem],
    ]),
    ...character.itens.flatMap(({ nome, bonus, dano }, index) => [
      [`itens.${index}.nome`, nome],
      [`itens.${index}.bonus`, bonus],
      [`itens.${index}.dano`, dano],
    ]),
    ...Object.entries(character.systemData ?? {}).flatMap(([key, value]) =>
      typeof value === "string" ? [[`systemData.${key}`, value]] : [],
    ),
  ];
  for (const term of mechanical.incompatibleTerms) {
    const pattern = new RegExp(`\\b${term}\\b`);
    for (const [path, value] of structured) {
      if (path && value && pattern.test(normalizeTerm(value))) {
        // Do not send provider-controlled field names or values to later prompts or logs.
        report(
          "CROSS_SYSTEM_TERM",
          path.startsWith("systemData.") ? "systemData" : path,
          `Revise o termo incompatível “${term}”.`,
          "cross_system",
        );
      }
    }
    if (pattern.test(normalizeTerm(character.historia))) {
      report(
        "NARRATIVE_TERM",
        "historia",
        `Revise o termo “${term}” na história.`,
        "narrative",
        "warning",
      );
    }
  }

  const parsed = extra?.schema.safeParse(character.systemData);
  if (parsed && !parsed.success) {
    report(
      "SYSTEM_DATA",
      "systemData",
      `Preencha somente estes campos obrigatórios: ${Object.keys(extra!.outputFields).join(", ")}.`,
    );
  }
  const derivedFields = extra?.derive?.({ ...character, nivel: level }) ?? {};
  for (const [key, value] of Object.entries(derivedFields)) {
    if (parsed?.success && parsed.data[key] !== value) {
      report(
        "DERIVED_CORRECTED",
        `systemData.${key}`,
        `Valor recalculado pelo servidor: ${value}.`,
        "mechanical",
        "warning",
      );
    }
  }
  const { systemData: _systemData, ...common } = character;
  const normalized = {
    ...common,
    atributos: attributes,
    ...(parsed?.success ? { systemData: { ...parsed.data, ...derivedFields } } : {}),
  };
  const normalizedCharacter =
    parsed?.success &&
    !violations.some(({ severity }) => severity === "error") &&
    profile.normalizeRules
      ? profile.normalizeRules(normalized, (violation) => violations.push(violation))
      : normalized;
  return {
    ok: !violations.some(({ severity }) => severity === "error"),
    violations,
    derivedFields,
    normalizedCharacter,
  };
}
