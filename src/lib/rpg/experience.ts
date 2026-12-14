import { uid, type Sheet, type XpRule } from "./sheet";
import { normalizeTerm } from "./systems/catalog";

const thresholds = {
  dnd5e: [
    0, 300, 900, 2700, 6500, 14000, 23000, 34000, 48000, 64000, 85000, 100000, 120000, 140000,
    165000, 195000, 225000, 265000, 305000, 355000,
  ],
  tormenta20: Array.from({ length: 20 }, (_, i) => 500 * i * (i + 1)),
};

export function xpRule(sheet: Sheet): XpRule {
  const rule = sheet.xpRule ?? sheet.systemId;
  return rule === "dnd5e" || rule === "tormenta20" || rule === "custom" ? rule : "manual";
}

export function validXpTable(values: number[]) {
  return (
    values.length >= 2 &&
    values[0] === 0 &&
    values.every((v, i) => Number.isSafeInteger(v) && (i === 0 || v > values[i - 1]!))
  );
}

function table(sheet: Sheet): readonly number[] {
  const rule = xpRule(sheet);
  if (rule === "manual") return [];
  if (rule === "custom") return sheet.xpThresholds ?? [];
  return thresholds[rule];
}

function field(sheet: Sheet, name: string) {
  return sheet.head.find((f) => normalizeTerm(f.l) === name);
}

export function experience(sheet: Sheet) {
  const saved = field(sheet, "xp")?.v.trim();
  if (saved) return Number(saved);
  const level = Number(field(sheet, "nivel")?.v);
  return table(sheet)[level - 1] ?? 0;
}

export function pendingLevel(sheet: Sheet) {
  const total = experience(sheet);
  if (!Number.isSafeInteger(total)) return 0;
  const level = table(sheet).filter((min) => total >= min).length;
  return level > Number(field(sheet, "nivel")?.v || 0) ? level : 0;
}

export function progressHint(sheet: Sheet) {
  const levels = table(sheet);
  if (!levels.length)
    return xpRule(sheet) === "custom"
      ? "Configure a tabela para calcular o próximo nível."
      : "Progressão manual por marcos.";
  const total = experience(sheet);
  if (!Number.isSafeInteger(total)) return "Revise o XP na ficha.";
  const current = Math.max(1, Number(field(sheet, "nivel")?.v) || 1, pendingLevel(sheet));
  const target = levels[current];
  if (target === undefined) return "Último nível da tabela alcançado.";
  return `Faltam ${(target - total).toLocaleString("pt-BR")} XP para o nível ${current + 1}.`;
}

export function applyLevel(sheet: Sheet) {
  const next = pendingLevel(sheet);
  if (!next) return;
  const level = field(sheet, "nivel");
  if (level) level.v = String(next);
  else sheet.head.push({ id: uid(), l: "Nível", v: String(next) });
}

export function awardXp(sheet: Sheet, amount: number) {
  const total = experience(sheet) + amount;
  if (!Number.isSafeInteger(amount) || amount < 1 || !Number.isSafeInteger(total)) return;
  const xp = field(sheet, "xp");
  if (xp) xp.v = String(total);
  else sheet.head.push({ id: uid(), l: "XP", v: String(total) });
  applyLevel(sheet);
}
