import { z } from "zod";
import {
  characterName,
  normalizeSheet,
  sameSheet,
  uid,
  XP_RULES,
  type Preset,
  type Sheet,
} from "./sheet";
import { validXpTable } from "./experience";
import { isLocalRasterImage } from "./storage";
import { SYSTEM_IDS } from "./systems/types";

export const MAX_CHARACTER_BACKUP_BYTES = 8 * 1024 * 1024;
const short = z.string().max(512);
const long = z.string().max(65_536);
const finite = z.number().finite();
const row = { id: short, l: short };
const section = { id: short, t: short };
const sections = z.discriminatedUnion("type", [
  z.strictObject({ ...section, type: z.literal("text"), text: long }),
  z.strictObject({
    ...section,
    type: z.literal("num"),
    rollMode: z.literal("dnd5e-score").optional(),
    rows: z
      .array(
        z.strictObject({
          ...row,
          v: z.union([finite, short]),
          die: z.number().int().min(2).max(100).optional(),
        }),
      )
      .max(200),
  }),
  z.strictObject({
    ...section,
    type: z.literal("list"),
    rows: z
      .array(
        z.strictObject({
          ...row,
          v: short,
          tags: z.array(short).max(30).optional(),
          d: long.optional(),
        }),
      )
      .max(200),
  }),
  z.strictObject({
    ...section,
    type: z.literal("feat"),
    rows: z.array(z.strictObject({ ...row, tag: short, d: long })).max(200),
  }),
  z.strictObject({
    ...section,
    type: z.literal("bar"),
    rows: z
      .array(
        z.strictObject({ ...row, v: finite, max: finite, c: z.string().regex(/^#[0-9a-f]{6}$/i) }),
      )
      .max(200),
  }),
]);
const sheetData = z.strictObject({
  head: z.array(z.strictObject({ ...row, v: long })).max(100),
  secs: z.array(sections).max(100),
  photo: z.string().refine(isLocalRasterImage).optional(),
  systemId: z.enum(SYSTEM_IDS).optional(),
  xpRule: z.enum(XP_RULES).optional(),
  xpThresholds: z.array(z.number()).refine(validXpTable).optional(),
  edition: short.optional(),
  systemData: z.record(short, z.union([short, finite, z.boolean(), z.null()])).optional(),
  validationStatus: z.enum(["unchecked", "valid", "review"]).optional(),
});
const backup = z.strictObject({
  format: z.literal("grimorio-characters"),
  version: z.literal(1),
  characters: z
    .array(z.strictObject({ name: short.trim().min(1), data: sheetData }))
    .min(1)
    .max(300),
});

export function createCharacterBackup(sheet: Sheet, presets: Preset[]) {
  const characters = presets.map(({ name, data }) => ({ name, data }));
  if (!presets.some(({ data }) => sameSheet(data, sheet))) {
    characters.push({ name: characterName(sheet).slice(0, 512) || "Ficha aberta", data: sheet });
  }
  const text = JSON.stringify(
    backup.parse({ format: "grimorio-characters", version: 1, characters }),
  );
  if (new TextEncoder().encode(text).byteLength > MAX_CHARACTER_BACKUP_BYTES)
    throw new Error("Backup muito grande.");
  return text;
}

export function restoreCharacterBackup(text: string): Preset[] {
  if (new TextEncoder().encode(text).byteLength > MAX_CHARACTER_BACKUP_BYTES)
    throw new Error("Backup muito grande.");
  const { characters } = backup.parse(JSON.parse(text));
  return characters.map(({ name, data }) => ({
    id: uid(),
    name,
    data: normalizeSheet(data as Sheet),
    updatedAt: Date.now(),
  }));
}
