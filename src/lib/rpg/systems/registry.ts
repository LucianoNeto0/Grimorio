import { DND5E_EDITION, normalizeSystem, SYSTEMS } from "./catalog";
import { dnd5eProfile } from "./dnd5e/profile";
import { genericProfile } from "./generic/profile";
import { tormenta20Profile } from "./tormenta20/profile";
import type { RpgSystemId, RpgSystemProfile, ValidationMode } from "./types";

const registry: Partial<Record<RpgSystemId, RpgSystemProfile>> = {
  generic: genericProfile,
  dnd5e: dnd5eProfile,
  tormenta20: tormenta20Profile,
};

export function getSystemProfile(id: RpgSystemId, edition?: string) {
  const profile = registry[id] ?? genericProfile;
  return edition === undefined || edition === profile.edition ? profile : undefined;
}

export type GenerationInput = {
  idea: string;
  level: number;
  system?: string | undefined;
  systemId?: RpgSystemId | undefined;
  edition?: string | undefined;
};

export function resolveGeneration(input: GenerationInput) {
  const id = input.systemId ?? normalizeSystem(input.system);
  const supportedEdition = id === "dnd5e" ? DND5E_EDITION : registry[id]?.edition;
  if (input.edition !== undefined && input.edition !== supportedEdition) return null;
  if (input.level > SYSTEMS[id].maxLevel) return null;

  const enabled = process.env["RPG_SYSTEM_PROFILES_ENABLED"] === "true";
  const mode = process.env["RPG_RULE_VALIDATION_MODE"];
  const validationMode: ValidationMode =
    enabled && (mode === "warn" || mode === "block") ? mode : "off";
  const requested = getSystemProfile(id, input.edition);
  const profile =
    enabled &&
    requested &&
    requested.status !== "draft" &&
    input.level <= requested.mechanical.maxLevel
      ? requested
      : genericProfile;
  return { id, profile, validationMode };
}
