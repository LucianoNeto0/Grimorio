import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";

import type { RollResult } from "./dice";
import {
  baseSheet,
  clone,
  normalizeSheet,
  normalizeSheetSystem,
  sameSheet,
  uid,
  type Preset,
  type Sheet,
} from "./sheet";
import { prependRollHistory, RpgContext, type HistoryEntry, type RpgStore } from "./store-context";
import { KEYS, load, save } from "./storage";
import { applyTheme, normalizeTheme, type SavedTheme, type ThemeSettings } from "./theme";

const warnFull = () =>
  toast.error("Sem espaço para salvar", {
    description: "Imagens grandes ocupam muito espaço. Tente uma foto menor.",
  });

export function RpgProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [sheet, setSheet] = useState<Sheet>(() => baseSheet());
  const [presets, setPresetsState] = useState<Preset[]>([]);
  const [activeId, setActiveIdState] = useState<string | null>(null);
  const [theme, setThemeState] = useState<ThemeSettings | null>(null);
  const [themes, setThemesState] = useState<SavedTheme[]>([]);
  const [barGloss, setBarGlossState] = useState(60);
  const [animateEffects, setAnimateEffectsState] = useState(false);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const sheetRef = useRef(sheet);
  const presetsRef = useRef(presets);

  useEffect(() => {
    const s = normalizeSheet(load<Sheet | null>(KEYS.sheet, null));
    sheetRef.current = s;
    setSheet(s);
    presetsRef.current = load<Preset[]>(KEYS.presets, []).map((preset) => ({
      ...preset,
      data: normalizeSheetSystem(preset.data),
    }));
    setPresetsState(presetsRef.current);
    setActiveIdState(load<string | null>(KEYS.active, null));
    const t = normalizeTheme(load<ThemeSettings | null>(KEYS.theme, null));
    setThemeState(t);
    applyTheme(t);
    setThemesState(load<SavedTheme[]>(KEYS.themes, []));
    const gloss = load<number>(KEYS.barGloss, 60);
    const safeGloss =
      typeof gloss === "number" && Number.isFinite(gloss) ? Math.max(0, Math.min(100, gloss)) : 60;
    setBarGlossState(safeGloss);
    document.documentElement.style.setProperty("--bar-gloss", String(safeGloss / 100));
    const animate = load<boolean>(KEYS.animateEffects, false) === true;
    setAnimateEffectsState(animate);
    document.documentElement.toggleAttribute("data-animate-effects", animate);
    setReady(true);
  }, []);

  const commit = useCallback((s: Sheet) => {
    sheetRef.current = s;
    setSheet(s);
    if (!save(KEYS.sheet, s)) warnFull();
  }, []);

  const update = useCallback(
    (fn: (d: Sheet) => void) => {
      const d = clone(sheetRef.current);
      fn(d);
      commit(d);
    },
    [commit],
  );

  const setPresets = useCallback((value: Preset[] | ((current: Preset[]) => Preset[])) => {
    const p = typeof value === "function" ? value(presetsRef.current) : value;
    if (!save(KEYS.presets, p)) {
      warnFull();
      return false;
    }
    presetsRef.current = p;
    setPresetsState(p);
    return true;
  }, []);

  const updateCharacter = useCallback(
    (id: string, fn: (draft: Sheet) => void) => {
      const preset = presetsRef.current.find((p) => p.id === id);
      if (!preset) return;
      const next = clone(activeId === id ? sheetRef.current : preset.data);
      fn(next);
      const saved = setPresets((list) =>
        list.map((p) => (p.id === id ? { ...p, data: next, updatedAt: Date.now() } : p)),
      );
      if (saved && activeId === id) commit(next);
    },
    [activeId, commit, setPresets],
  );

  const setActiveId = useCallback((id: string | null) => {
    setActiveIdState(id);
    save(KEYS.active, id);
  }, []);

  const setTheme = useCallback((t: ThemeSettings | null) => {
    setThemeState(t);
    applyTheme(t);
    if (!save(KEYS.theme, t)) warnFull();
  }, []);

  const patchTheme = useCallback((p: Partial<ThemeSettings>) => {
    setThemeState((cur) => {
      const next: ThemeSettings = { ...(cur ?? { pal: "pergaminho", dim: 60 }), ...p };
      applyTheme(next);
      if (!save(KEYS.theme, next)) warnFull();
      return next;
    });
  }, []);

  const setBarGloss = useCallback((v: number) => {
    const safe = Math.max(0, Math.min(100, Math.round(v)));
    setBarGlossState(safe);
    document.documentElement.style.setProperty("--bar-gloss", String(safe / 100));
    save(KEYS.barGloss, safe);
  }, []);

  const setAnimateEffects = useCallback((enabled: boolean) => {
    setAnimateEffectsState(enabled);
    document.documentElement.toggleAttribute("data-animate-effects", enabled);
    if (!save(KEYS.animateEffects, enabled)) warnFull();
  }, []);

  const setThemes = useCallback((t: SavedTheme[]) => {
    setThemesState(t);
    if (!save(KEYS.themes, t)) warnFull();
  }, []);

  const activePreset = presets.find((p) => p.id === activeId);
  const isDirty = activePreset ? !sameSheet(activePreset.data, sheet) : false;

  const saveActive = useCallback(() => {
    if (!activePreset) return;
    const saved = setPresets(
      presets.map((p) =>
        p.id === activePreset.id
          ? { ...p, data: clone(sheetRef.current), updatedAt: Date.now() }
          : p,
      ),
    );
    if (saved) toast.success(`Salvo em “${activePreset.name}”`);
  }, [activePreset, presets, setPresets]);

  const pushRoll = useCallback((r: RollResult) => {
    const e: HistoryEntry = {
      id: uid(),
      text: r.text,
      total: r.total,
      crit: r.crit,
      at: Date.now(),
    };
    setHistory((h) => prependRollHistory(h, e));
    return e;
  }, []);

  const value = useMemo<RpgStore>(
    () => ({
      ready,
      sheet,
      update,
      replaceSheet: commit,
      updateCharacter,
      presets,
      setPresets,
      activeId,
      setActiveId,
      activePreset,
      isDirty,
      saveActive,
      theme,
      setTheme,
      patchTheme,
      themes,
      setThemes,
      barGloss,
      animateEffects,
      setAnimateEffects,
      setBarGloss,
      history,
      pushRoll,
      clearHistory: () => setHistory([]),
    }),
    [
      ready,
      sheet,
      update,
      commit,
      updateCharacter,
      presets,
      setPresets,
      activeId,
      setActiveId,
      activePreset,
      isDirty,
      saveActive,
      theme,
      setTheme,
      patchTheme,
      themes,
      setThemes,
      barGloss,
      animateEffects,
      setAnimateEffects,
      setBarGloss,
      history,
      pushRoll,
    ],
  );

  return <RpgContext.Provider value={value}>{children}</RpgContext.Provider>;
}
