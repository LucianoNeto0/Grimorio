import { useRef, useState, type CSSProperties } from "react";
import { Check, ChevronDown, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Sheet, XpRule } from "@/lib/rpg/sheet";
import {
  applyLevel,
  awardXp,
  experience,
  pendingLevel,
  progressHint,
  validXpTable,
  xpRule,
} from "@/lib/rpg/experience";
import { RpgContext } from "@/lib/rpg/store-context";
import { useRpg } from "@/lib/rpg/useRpg";
import { PALETTES, type PaletteKey } from "@/lib/rpg/theme";
import { isLocalRasterImage } from "@/lib/rpg/storage";
import { AnimatedNumber } from "./motion";
import { calmMotion, cardOrigin } from "./motion-helpers";
import { SheetView } from "./SheetView";

export type Card = { id: string; name: string; sheet: Sheet };
export function Avatar({ photo, name }: { photo: string | undefined; name: string }) {
  return isLocalRasterImage(photo) ? (
    <img className="size-8 shrink-0 rounded-full object-cover" src={photo} alt="" />
  ) : (
    <span className="grid size-8 shrink-0 place-items-center rounded-full bg-primary-soft font-display font-bold text-primary">
      {name.slice(0, 1).toUpperCase()}
    </span>
  );
}
export function CardPicker({
  cards,
  ids,
  select,
}: {
  cards: Card[];
  ids: string[];
  select: (ids: string[]) => void;
}) {
  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between gap-2">
        <p className="eyebrow">Seu personagem na sala · {ids.length}/5</p>
        <p className="text-[11px] text-muted-foreground">A foto do primeiro vira seu perfil</p>
      </div>
      <div className="grid max-h-48 gap-1.5 overflow-auto pr-0.5">
        {cards.map((c) => {
          const picked = ids.includes(c.id);
          return (
            <button
              type="button"
              key={c.id}
              aria-pressed={picked}
              disabled={!picked && ids.length === 5}
              className="flex min-w-0 items-center gap-2 rounded-xl border bg-surface-high/60 p-2 text-sm transition hover:border-primary/60 disabled:opacity-50 aria-pressed:border-primary aria-pressed:bg-primary-soft aria-pressed:shadow-[var(--shadow-glow)]"
              onClick={() => select(picked ? ids.filter((id) => id !== c.id) : [...ids, c.id])}
            >
              <Avatar photo={c.sheet.photo} name={c.name} />
              <span className="truncate font-medium">{c.name}</span>
              {picked && (
                <span className="ml-auto flex items-center gap-1.5">
                  {ids[0] === c.id && <span className="tag">Perfil</span>}
                  <Check size={15} className="text-primary" />
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function Hand({
  cards,
  open,
  onAdd,
  onOpenOrigin,
}: {
  cards: Card[];
  open: (c: Card) => void;
  onAdd?: () => void;
  onOpenOrigin?: (origin: string | undefined) => void;
}) {
  const single = cards.length === 1;
  return (
    <div className="scroll-fade-x flex shrink-0 items-end justify-center-safe gap-2 overflow-x-auto px-2 py-3 hand-fan:gap-0 hand-fan:overflow-visible hand-fan:px-1 hand-fan:pb-5 hand-fan:[mask-image:none]">
      {cards.map((card, i) => {
        const offset = i - (cards.length - 1) / 2;
        const bar = card.sheet.secs.find((s) => s.type === "bar");
        const hp = bar?.rows.find((r) => /vida|^pv$|^hp$/i.test(r.l)) ?? bar?.rows[0];
        const head = (label: RegExp) =>
          card.sheet.head.find((f) => label.test(f.l))?.v.trim() || "";
        const kind = head(/classe|arquétipo|arquetipo/i);
        const level = head(/nível|nivel/i);
        const subtitle = [kind, level && "nível " + level].filter(Boolean).join(" · ");
        const photo = isLocalRasterImage(card.sheet.photo) ? card.sheet.photo : "";
        return (
          <div
            key={card.id}
            className={
              "relative shrink-0 hand-fan:[transform:var(--hand-pose)] " +
              (single ? "" : "hand-fan:-ml-3 hand-fan:first:ml-0")
            }
            style={
              {
                "--hand-pose":
                  "translateY(" + Math.abs(offset) * 5 + "px) rotate(" + offset * 3.5 + "deg)",
                transformOrigin: "50% 130%",
                zIndex: i + 1,
              } as CSSProperties
            }
          >
            <button
              title={card.name}
              aria-label={"Abrir ficha de " + card.name}
              onClick={(e) => {
                onOpenOrigin?.(cardOrigin(e.currentTarget));
                open(card);
              }}
              className={
                "panel animate-card-in block overflow-hidden text-left shadow-[var(--shadow-lift)] transition duration-200 hover:-translate-y-2 hover:border-primary focus-visible:-translate-y-2 focus-visible:border-primary " +
                (single ? "w-44 sm:w-48" : "w-28 sm:w-32")
              }
            >
              <span
                className={
                  "relative block overflow-hidden bg-primary-soft " + (single ? "h-28" : "h-24")
                }
              >
                {photo ? (
                  <img
                    src={photo}
                    alt=""
                    className="absolute inset-0 h-full w-full object-cover object-top"
                  />
                ) : (
                  <span className="grid h-full place-items-center font-display text-5xl font-bold text-arcane">
                    {card.name.slice(0, 1).toUpperCase()}
                  </span>
                )}
                <span
                  aria-hidden
                  className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/75 via-black/35 to-transparent"
                />
                <span className="absolute inset-x-0 bottom-0 block px-2.5 pb-1.5 text-white">
                  <strong className="block truncate font-display text-base leading-tight font-bold tracking-wide uppercase drop-shadow">
                    {card.name}
                  </strong>
                  {subtitle && (
                    <span className="block truncate text-[11px] font-semibold text-white/85 drop-shadow">
                      {subtitle}
                    </span>
                  )}
                </span>
              </span>
              {hp && (
                <span className="block px-2.5 py-2">
                  <span className="flex items-baseline justify-between gap-1 text-xs">
                    <span className="font-semibold text-muted-foreground">{hp.l}</span>
                    <strong className="numeral text-sm text-life">
                      <AnimatedNumber value={hp.v} />/{hp.max}
                    </strong>
                  </span>
                  <span className="mt-1 block h-1.5 rounded-full bg-muted">
                    <span
                      className="bar-gloss block h-full rounded-full bg-life transition-all"
                      style={{
                        width: Math.min(100, Math.max(0, hp.max ? (hp.v / hp.max) * 100 : 0)) + "%",
                      }}
                    />
                  </span>
                </span>
              )}
            </button>
          </div>
        );
      })}
      {onAdd && cards.length < 5 && (
        <div
          className="relative shrink-0 hand-fan:-ml-3 hand-fan:translate-y-[5px] hand-fan:rotate-[4deg]"
          style={{
            transformOrigin: "50% 130%",
            zIndex: cards.length + 1,
          }}
        >
          <button
            type="button"
            onClick={onAdd}
            aria-label="Adicionar outra ficha à mão"
            className="flex h-40 w-24 flex-col items-center justify-center gap-1.5 rounded-panel border border-dashed border-primary/60 bg-primary-soft/40 px-2 text-center text-primary transition duration-200 hover:-translate-y-2 hover:border-primary hover:bg-primary-soft sm:w-28"
          >
            <span className="grid size-10 place-items-center rounded-full border border-dashed border-primary/60">
              <Plus size={18} />
            </span>
            <strong className="text-sm leading-tight">
              Adicionar
              <br />
              ficha
            </strong>
            <span className="text-xs font-semibold text-muted-foreground">
              {cards.length} de 5 fichas
            </span>
          </button>
        </div>
      )}
    </div>
  );
}

function CustomXpTable({
  values,
  save,
}: {
  values?: number[] | undefined;
  save: (values: number[]) => void;
}) {
  const [draft, setDraft] = useState(values?.join(", ") ?? "");
  const [message, setMessage] = useState("");
  return (
    <form
      className="mb-3 grid gap-1 text-sm"
      onSubmit={(e) => {
        e.preventDefault();
        const entries = draft.split(",").map((entry) => entry.trim());
        const totals = entries.map(Number);
        if (!entries.every((entry) => /^\d+$/.test(entry)) || !validXpTable(totals)) {
          setMessage(
            "Comece em 0 e informe pelo menos mais um total. Use inteiros em ordem crescente, separados por vírgulas.",
          );
          return;
        }
        save(totals);
        setMessage("Tabela salva nesta ficha.");
      }}
    >
      <label className="grid gap-1">
        XP acumulado por nível
        <input
          className="rounded-lg border border-input bg-surface-high p-2"
          placeholder="0, 100, 350, 800"
          value={draft}
          onChange={(e) => {
            setDraft(e.target.value);
            setMessage("");
          }}
        />
      </label>
      <small>
        Cada valor corresponde a um nível, a partir do nível 1. O último define o nível máximo da
        tabela.
      </small>
      <Button type="submit" className="justify-self-start" variant="soft" size="sm">
        Salvar tabela
      </Button>
      {message && <small role="status">{message}</small>}
    </form>
  );
}

export function ExpandedCard({
  card,
  hand = [card],
  openCard,
  onAdd,
  close,
  check,
  origin,
}: {
  card: Card;
  hand?: Card[];
  openCard?: (card: Card) => void;
  onAdd?: () => void;
  close: () => void;
  check: (test: string, sides: number, mod: number) => void;
  origin?: string | undefined;
}) {
  const store = useRpg();
  const [xp, setXp] = useState("");
  const [drag, setDrag] = useState(0);
  const [closing, setClosing] = useState(false);
  /* Recolhe de volta para a carta tocada antes de fechar de verdade. No
     modo calmo fecha direto, só com o fade do CSS. */
  const shrinkAndClose = () => {
    if (closing) return;
    if (calmMotion()) {
      close();
      return;
    }
    setClosing(true);
    window.setTimeout(close, 220);
  };
  const dragStart = useRef<number | null>(null);
  const preset = store.presets.find((p) => p.id === card.id);
  const update = (fn: (sheet: Sheet) => void) => {
    if (!preset) {
      store.update(fn);
      return;
    }
    store.updateCharacter(preset.id, fn);
  };
  const head = (label: RegExp) => card.sheet.head.find((f) => label.test(f.l))?.v.trim();
  const level = head(/^n[ií]vel$/i);
  const subtitle = [head(/raça|espécie/i), head(/classe|arqu[eé]tipo/i), level && "nível " + level]
    .filter(Boolean)
    .join(" · ");
  const life = card.sheet.secs
    .flatMap((s) => (s.type === "bar" ? s.rows : []))
    .find((r) => /vida|^pv$|^hp$/i.test(r.l));
  const totalXp = experience(card.sheet);
  const nextLevel = pendingLevel(card.sheet);
  return (
    <RpgContext.Provider
      value={{ ...store, sheet: card.sheet, activePreset: preset, update, roomCheck: check }}
    >
      <div
        className={
          (closing ? "animate-sheet-shrink " : "animate-sheet-grow ") +
          "fixed inset-0 z-40 overflow-y-auto overscroll-contain bg-background"
        }
        style={{
          transformOrigin: origin ?? "50% 100%",
          transform: drag ? "translateY(" + drag + "px)" : undefined,
          transition: dragStart.current === null ? "transform 0.2s" : undefined,
          backgroundImage:
            "linear-gradient(color-mix(in oklch, var(--background) var(--bg-dim), transparent), color-mix(in oklch, var(--background) var(--bg-dim), transparent)), var(--bg-image)",
          backgroundSize: "cover",
          backgroundPosition: "center",
          backgroundAttachment: "fixed",
        }}
      >
        <div className="mx-auto min-h-full max-w-4xl space-y-3 rounded-t-2xl border border-primary/25 bg-card px-3 pb-[calc(5rem+env(safe-area-inset-bottom))] shadow-[var(--shadow-lift)] sm:space-y-4 sm:px-5">
          <div
            className="sticky top-0 z-10 -mx-3 touch-none rounded-t-2xl border-b border-primary/20 bg-card bg-gradient-to-b from-primary-soft to-card px-3 pt-[max(.375rem,env(safe-area-inset-top))] pb-3 sm:-mx-5 sm:px-5"
            onPointerDown={(e) => {
              dragStart.current = e.clientY;
            }}
            onPointerMove={(e) => {
              if (dragStart.current !== null) setDrag(Math.max(0, e.clientY - dragStart.current));
            }}
            onPointerUp={() => {
              if (drag > 90) shrinkAndClose();
              dragStart.current = null;
              setDrag(0);
            }}
            onPointerCancel={() => {
              dragStart.current = null;
              setDrag(0);
            }}
          >
            <div
              aria-hidden
              className="mx-auto mb-1.5 h-1.5 w-12 rounded-full bg-primary/40"
              title="Puxe para baixo para recolher"
            />
            <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1.5 sm:flex">
              <Avatar photo={card.sheet.photo} name={card.name} />
              <div className="min-w-0 flex-1">
                <h1 className="truncate font-display text-lg font-bold sm:text-2xl">{card.name}</h1>
                <p className="truncate text-xs text-muted-foreground">{subtitle}</p>
              </div>
              {life && (
                <div className="col-span-3 row-start-2 min-w-0 sm:w-28 sm:shrink-0">
                  <div className="flex justify-between gap-1 text-[10px] font-bold">
                    <span>{life.l}</span>
                    <span>
                      <AnimatedNumber value={Number(life.v)} />/{life.max}
                    </span>
                  </div>
                  <div className="mt-1 h-1.5 rounded-full bg-muted">
                    <div
                      className="bar-gloss h-full rounded-full bg-life"
                      style={{
                        width:
                          Math.max(0, Math.min(100, (Number(life.v) / (life.max || 1)) * 100)) +
                          "%",
                      }}
                    />
                  </div>
                </div>
              )}

              <Button
                onClick={shrinkAndClose}
                size="sm"
                variant="outline"
                className="col-start-3 row-start-1 min-h-11 rounded-full sm:min-h-0"
              >
                <ChevronDown /> Recolher
              </Button>
            </div>
          </div>
          <section className="rounded-nested border bg-background/60 p-3 sm:p-4">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-sm font-bold tracking-wide text-primary uppercase">
                Suas fichas na sala
              </h2>
              <span className="text-xs text-muted-foreground">{hand.length} de 5</span>
              {onAdd && hand.length < 5 && (
                <Button
                  size="sm"
                  variant="outline"
                  className="ml-auto rounded-full"
                  onClick={onAdd}
                >
                  <Plus /> Adicionar ficha
                </Button>
              )}
            </div>
            <div className="scroll-fade-x mt-3 flex gap-2 overflow-x-auto py-1 sm:flex-wrap sm:[mask-image:none]">
              {hand.map((c, i) => (
                <button
                  key={c.id}
                  type="button"
                  aria-pressed={c.id === card.id}
                  onClick={() => openCard?.(c)}
                  className="flex min-h-11 max-w-full shrink-0 items-center gap-2 rounded-full border px-2 py-1 text-xs font-bold aria-pressed:border-primary aria-pressed:bg-primary-soft"
                >
                  <Avatar photo={c.sheet.photo} name={c.name} />
                  <span className="truncate">{c.name}</span>
                  {i === 0 && <span className="text-[10px] text-primary uppercase">Principal</span>}
                </button>
              ))}
            </div>
          </section>
          <SheetView>
            <section className="space-y-2 rounded-nested border bg-background/60 p-3 sm:p-4">
              <label className="eyebrow" htmlFor="room-xp-award">
                XP ganho na sessão
              </label>
              <form
                className="flex items-center gap-2 text-sm"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!Number.isSafeInteger(totalXp + Number(xp))) return;
                  update((d) => awardXp(d, Number(xp)));
                  setXp("");
                }}
              >
                <input
                  aria-label="XP recebido"
                  id="room-xp-award"
                  placeholder="Ex.: 300"
                  type="number"
                  required
                  min="1"
                  max="99999999"
                  value={xp}
                  onChange={(e) => setXp(e.target.value)}
                  className="min-h-11 min-w-0 flex-1 rounded-lg border border-input bg-surface-high p-2 text-base outline-none focus:border-primary sm:min-h-0 sm:text-sm"
                />
                <Button size="sm" className="min-h-11 sm:min-h-0">
                  Somar XP
                </Button>
              </form>
              <div
                aria-live="polite"
                className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground"
              >
                {progressHint(card.sheet)}
                {nextLevel > 0 && (
                  <Button size="sm" variant="soft" onClick={() => update(applyLevel)}>
                    Aplicar nível {nextLevel}
                  </Button>
                )}
              </div>
              <details className="border-t pt-2 text-xs text-muted-foreground">
                <summary className="cursor-pointer font-semibold">
                  Configurar progressão e visual
                </summary>
                <div className="my-2 flex flex-wrap items-center gap-3 text-sm">
                  <label>
                    Progressão de nível{" "}
                    <select
                      className="rounded-lg border border-input bg-surface-high p-2"
                      value={xpRule(card.sheet)}
                      onChange={(e) => {
                        const rule = e.target.value as XpRule;
                        update((d) => {
                          d.xpRule = rule;
                          applyLevel(d);
                        });
                      }}
                    >
                      <option value="manual">Manual / marcos</option>
                      <option value="custom">Tabela personalizada</option>
                      <option value="dnd5e">XP de D&amp;D 5e</option>
                      <option value="tormenta20">XP de Tormenta20</option>
                    </select>
                  </label>
                  <select
                    aria-label="Visual da ficha"
                    className="max-w-32 rounded-lg border border-input bg-surface-high p-2 text-xs outline-none focus:border-primary"
                    value=""
                    onChange={(e) => {
                      const value = e.target.value;
                      if (value.startsWith("saved:"))
                        store.setTheme(
                          store.themes.find((t) => t.id === value.slice(6))?.t ?? null,
                        );
                      else store.setTheme({ pal: value as PaletteKey });
                    }}
                  >
                    <option value="" disabled>
                      Visual
                    </option>
                    <option value="saved:">Automático</option>
                    {Object.entries(PALETTES).map(([key, p]) => (
                      <option key={key} value={key}>
                        {p.name}
                      </option>
                    ))}
                    {store.themes.map((t) => (
                      <option key={t.id} value={"saved:" + t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </div>
                {xpRule(card.sheet) === "custom" && (
                  <CustomXpTable
                    key={card.id}
                    values={card.sheet.xpThresholds}
                    save={(values) =>
                      update((d) => {
                        d.xpThresholds = values;
                        applyLevel(d);
                      })
                    }
                  />
                )}
              </details>
            </section>
          </SheetView>
        </div>
      </div>
    </RpgContext.Provider>
  );
}
