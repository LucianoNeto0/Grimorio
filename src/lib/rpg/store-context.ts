import { createContext } from "react";

import type { RollResult } from "./dice";
import type { Preset, Sheet } from "./sheet";
import type { SavedTheme, ThemeSettings } from "./theme";

export type HistoryEntry = {
  id: string;
  text: string;
  total: number;
  crit?: "max" | "min" | undefined;
  at: number;
};

/** The recent roll list is intentionally short and is never persisted. */
export const MAX_ROLL_HISTORY = 10;

export function prependRollHistory(history: HistoryEntry[], entry: HistoryEntry): HistoryEntry[] {
  return [entry, ...history].slice(0, MAX_ROLL_HISTORY);
}

export type RpgStore = {
  roomCheck?: (test: string, sides: number, mod: number) => void;
  updateCharacter: (id: string, fn: (draft: Sheet) => void) => void;
  ready: boolean;
  sheet: Sheet;
  /** Mutate a draft of the sheet; the result is saved locally right away. */
  update: (fn: (draft: Sheet) => void) => void;
  replaceSheet: (s: Sheet) => void;
  presets: Preset[];
  setPresets: (p: Preset[] | ((current: Preset[]) => Preset[])) => boolean;
  activeId: string | null;
  setActiveId: (id: string | null) => void;
  activePreset: Preset | undefined;
  isDirty: boolean;
  saveActive: () => void;
  theme: ThemeSettings | null;
  setTheme: (t: ThemeSettings | null) => void;
  patchTheme: (p: Partial<ThemeSettings>) => void;
  themes: SavedTheme[];
  barGloss: number;
  animateEffects: boolean;
  setAnimateEffects: (enabled: boolean) => void;
  setBarGloss: (v: number) => void;
  setThemes: (t: SavedTheme[]) => void;
  history: HistoryEntry[];
  pushRoll: (r: RollResult) => HistoryEntry;
  clearHistory: () => void;
};

export const RpgContext = createContext<RpgStore | null>(null);
