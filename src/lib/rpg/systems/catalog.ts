import type { RpgSystemId } from "./types";

export const SYSTEMS = {
  generic: { label: "Genérico", aliases: ["generico", "generic"], maxLevel: 30 },
  dnd5e: {
    label: "D&D 5e",
    aliases: ["d&d", "dnd", "dnd5e", "d&d 5e", "dnd 5e", "dungeons and dragons"],
    maxLevel: 20,
  },
  tormenta20: {
    label: "Tormenta20",
    aliases: ["tormenta", "tormenta20", "tormenta 20", "t20"],
    maxLevel: 20,
  },
  ordem_paranormal: {
    label: "Ordem Paranormal",
    aliases: ["ordem paranormal", "ordem_paranormal", "op"],
    maxLevel: 30,
  },
  pathfinder2e: {
    label: "Pathfinder 2e",
    aliases: ["pathfinder", "pathfinder 2e", "pathfinder2e", "pf2e"],
    maxLevel: 30,
  },
} satisfies Record<RpgSystemId, { label: string; aliases: string[]; maxLevel: number }>;

export const DND5E_EDITION = "2014-srd-5.1";
export const T20_EDITION = "jogo-do-ano-2022";

export function normalizeTerm(value: string) {
  return value.trim().normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/\s+/g, " ");
}

export function normalizeSystem(system?: string): RpgSystemId {
  const normalized = normalizeTerm(system ?? "");
  return (
    (Object.keys(SYSTEMS) as RpgSystemId[]).find((id) =>
      SYSTEMS[id].aliases.includes(normalized),
    ) ?? "generic"
  );
}
