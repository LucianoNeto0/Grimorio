import type { ZodType } from "zod";
import type { GeneratedCharacter } from "../ai/types";

export const SYSTEM_IDS = [
  "generic",
  "dnd5e",
  "tormenta20",
  "ordem_paranormal",
  "pathfinder2e",
] as const;
export type RpgSystemId = (typeof SYSTEM_IDS)[number];
export type SystemData = Record<string, string | number | boolean | null>;
export type ValidationStatus = "unchecked" | "valid" | "review";
export type ValidationMode = "off" | "warn" | "block";

export type SheetSystem = {
  systemId?: RpgSystemId | undefined;
  edition?: string | undefined;
  systemData?: SystemData | undefined;
  validationStatus?: ValidationStatus;
};

export type RuleViolation = {
  code: string;
  path: string;
  message: string;
  severity: "error" | "warning";
  source: "mechanical" | "cross_system" | "narrative";
};

export type MechanicalProfile = {
  attributes: Record<string, readonly string[]>;
  forbiddenAttributes: readonly string[];
  maxLevel: number;
  attributeRange?: readonly [number, number];
  creationSteps: readonly string[];
  dice: string;
  resources: readonly string[];
  incompatibleTerms: readonly string[];
  usesMana: boolean;
};

export type NarrativeProfile = {
  setting: string;
  tone: string;
  themes: readonly string[];
  uncertaintyPolicy: string;
};

export type RpgSystemProfile = {
  id: RpgSystemId;
  edition: string;
  schemaVersion: string;
  status: "draft" | "review" | "active";
  mechanical: MechanicalProfile;
  narrative: NarrativeProfile;
  source: { title: string; edition: string; url?: string; license: string; notes: string };
  extra?: {
    schema: ZodType<SystemData>;
    outputFields: Record<string, { type: "integer" | "string" }>;
    derive?: (character: GeneratedCharacter) => SystemData;
  };
  normalizeRules?: (
    character: GeneratedCharacter,
    report: (violation: RuleViolation) => void,
  ) => GeneratedCharacter;
};
