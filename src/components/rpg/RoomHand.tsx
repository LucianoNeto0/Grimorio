import { useState } from "react";
import { Check, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { uid, type Sheet } from "@/lib/rpg/sheet";
import { RpgContext } from "@/lib/rpg/store-context";
import { useRpg } from "@/lib/rpg/useRpg";
import { PALETTES, type PaletteKey } from "@/lib/rpg/theme";
import { isLocalRasterImage } from "@/lib/rpg/storage";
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
      <p className="eyebrow">Personagens · {ids.length}/5</p>
      <div className="grid max-h-48 gap-1 overflow-auto">
        {cards.map((c) => {
          const picked = ids.includes(c.id);
          return (
            <button
              type="button"
              key={c.id}
              aria-pressed={picked}
              disabled={!picked && ids.length === 5}
              className="flex min-w-0 items-center gap-2 rounded-lg border p-2 text-sm disabled:opacity-50 aria-pressed:border-primary aria-pressed:bg-primary-soft"
              onClick={() => select(picked ? ids.filter((id) => id !== c.id) : [...ids, c.id])}
            >
              <Avatar photo={c.sheet.photo} name={c.name} />
              <span className="truncate">{c.name}</span>
              {picked && (
                <span className="ml-auto flex items-center gap-1 text-xs font-semibold text-primary">
                  {ids[0] === c.id ? "Perfil" : ""}
                  <Check size={15} />
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function Hand({ cards, open }: { cards: Card[]; open: (c: Card) => void }) {
  return (
    <div className="flex justify-center gap-1 pt-2 pb-1 sm:gap-3">
      {cards.map((card, i) => {
        const offset = i - (cards.length - 1) / 2;
        const bar = card.sheet.secs.find((s) => s.type === "bar");
        const hp = bar?.rows.find((r) => /vida|^pv$|^hp$/i.test(r.l)) ?? bar?.rows[0];
        return (
          <button
            key={card.id}
            title={card.name}
            onClick={() => open(card)}
            style={{
              transform: "translateY(" + Math.abs(offset) * 3 + "px) rotate(" + offset * 2 + "deg)",
            }}
            className={
              "panel flex min-w-0 flex-1 flex-col items-center px-1 py-1.5 text-xs transition hover:border-primary " +
              (cards.length === 1 ? "max-w-52 !flex-row justify-center gap-2 !py-3" : "max-w-32")
            }
          >
            <Avatar name={card.name} photo={card.sheet.photo} />
            <strong className="max-w-full truncate">{card.name}</strong>
            {hp && (
              <span className="max-w-full truncate font-semibold text-life">
                ♥ {hp.v}/{hp.max}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export function ExpandedCard({
  card,
  close,
  check,
}: {
  card: Card;
  close: () => void;
  check: (test: string, sides: number, mod: number) => void;
}) {
  const store = useRpg();
  const [xp, setXp] = useState("");
  const preset = store.presets.find((p) => p.id === card.id);
  const update = (fn: (sheet: Sheet) => void) => {
    if (!preset) {
      store.update(fn);
      return;
    }
    store.updateCharacter(preset.id, fn);
  };
  const experience = card.sheet.head.find((f) => f.l.toLowerCase() === "xp")?.v || "0";
  return (
    <RpgContext.Provider
      value={{ ...store, sheet: card.sheet, activePreset: preset, update, roomCheck: check }}
    >
      <div
        className="fixed inset-0 z-40 overflow-y-auto bg-background pb-24"
        style={{
          backgroundImage:
            "linear-gradient(color-mix(in oklab, var(--background) var(--bg-dim), transparent), color-mix(in oklab, var(--background) var(--bg-dim), transparent)), var(--bg-image)",
          backgroundSize: "cover",
          backgroundPosition: "center",
          backgroundAttachment: "fixed",
        }}
      >
        <div className="mx-auto max-w-4xl px-3">
          <div className="sticky top-0 z-10 flex items-center gap-2 bg-background py-2">
            <strong className="min-w-0 flex-1 truncate">{card.name}</strong>
            <select
              aria-label="Visual da ficha"
              className="max-w-32 rounded-lg border border-input bg-surface-high p-2 text-xs outline-none focus:border-primary"
              value=""
              onChange={(e) => {
                const value = e.target.value;
                if (value.startsWith("saved:"))
                  store.setTheme(store.themes.find((t) => t.id === value.slice(6))?.t ?? null);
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
            <Button onClick={close} size="sm">
              Recolher
            </Button>
          </div>
          <form
            className="flex flex-wrap items-center gap-2 text-sm"
            onSubmit={(e) => {
              e.preventDefault();
              const total = Number(experience) + Number(xp);
              if (!Number.isSafeInteger(total)) return;
              update((d) => {
                const field = d.head.find((f) => f.l.toLowerCase() === "xp");
                if (field) field.v = String(total);
                else d.head.push({ id: uid(), l: "XP", v: String(total) });
              });
              setXp("");
            }}
          >
            <strong>XP · {experience}</strong>
            <input
              aria-label="XP recebido"
              placeholder="XP"
              type="number"
              required
              min="1"
              max="99999999"
              value={xp}
              onChange={(e) => setXp(e.target.value)}
              className="w-24 rounded-lg border border-input bg-surface-high p-2 outline-none focus:border-primary"
            />
            <Button variant="soft" size="sm">
              <Plus /> Somar XP
            </Button>
            <small>Testes aparecem para todos na sala.</small>
          </form>
          <SheetView />
        </div>
      </div>
    </RpgContext.Provider>
  );
}
