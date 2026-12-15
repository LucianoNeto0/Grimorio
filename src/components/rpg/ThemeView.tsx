import { Check, ImagePlus, Palette, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { uid } from "@/lib/rpg/sheet";
import { shrinkImage } from "@/lib/rpg/storage";
import { useRpg } from "@/lib/rpg/useRpg";
import { PALETTES, type PaletteKey, type ThemeSettings } from "@/lib/rpg/theme";
import { cn } from "@/lib/utils";

import { Loading, PageTitle } from "./AppShell";
import { ConfirmButton } from "./ConfirmButton";

const COLOR_FIELDS: { key: "tx" | "card" | "ac" | "bg"; label: string }[] = [
  { key: "ac", label: "Destaque (botões e realces)" },
  { key: "bg", label: "Fundo" },
  { key: "card", label: "Seções" },
  { key: "tx", label: "Letras" },
];

export function ThemeView() {
  const {
    ready,
    theme,
    setTheme,
    patchTheme,
    themes,
    setThemes,
    barGloss,
    setBarGloss,
    animateEffects,
    setAnimateEffects,
  } = useRpg();
  const file = useRef<HTMLInputElement>(null);
  const [name, setName] = useState("");

  if (!ready) return <Loading />;

  const cur = PALETTES[theme?.pal ?? "pergaminho"];

  return (
    <div className="space-y-4">
      <PageTitle title="Visual" subtitle="Deixe a ficha com a cara da sua campanha." />

      <section className="panel p-4 sm:p-5" data-tour="theme-selector">
        <h2 className="section-title mb-3">Tema</h2>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <ThemeCard
            label="Automático"
            active={!theme}
            onClick={() => setTheme(null)}
            swatch={[PALETTES.pergaminho, PALETTES.arcano]}
          />
          {(Object.keys(PALETTES) as PaletteKey[]).map((k) => (
            <ThemeCard
              key={k}
              label={PALETTES[k].name}
              active={!!theme && theme.pal === k}
              swatch={[PALETTES[k]]}
              onClick={() => setTheme({ pal: k, dim: theme?.dim ?? 60, img: theme?.img ?? null })}
            />
          ))}
        </div>
      </section>

      <section className="panel p-4 sm:p-5">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="section-title">Cores personalizadas</h2>
          {theme && (theme.ac || theme.bg || theme.card || theme.tx) && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => patchTheme({ ac: null, bg: null, card: null, tx: null })}
            >
              Restaurar
            </Button>
          )}
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          {COLOR_FIELDS.map(({ key, label }) => (
            <label
              key={key}
              className="flex cursor-pointer items-center justify-between gap-3 rounded-nested border border-border bg-surface-high px-3.5 py-2.5 shadow-[var(--shadow-card)] transition-colors hover:border-primary/50"
            >
              <span className="flex items-center gap-2.5 text-sm font-semibold">
                <span
                  aria-hidden="true"
                  className="size-5 shrink-0 rounded-full border border-border"
                  style={{ background: theme?.[key] ?? cur[key] }}
                />
                {label}
              </span>
              <input
                type="color"
                className="size-9 cursor-pointer rounded-lg border border-border bg-transparent p-0.5 transition-transform active:scale-95"
                value={theme?.[key] ?? cur[key]}
                onChange={(e) => patchTheme({ [key]: e.target.value } as Partial<ThemeSettings>)}
              />
            </label>
          ))}
        </div>
      </section>

      <section className="panel p-4 sm:p-5">
        <h2 className="section-title mb-3">Imagem de fundo</h2>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => file.current?.click()}>
            <ImagePlus /> {theme?.img ? "Trocar imagem" : "Escolher imagem"}
          </Button>
          {theme?.img && (
            <Button variant="outline" onClick={() => patchTheme({ img: null })}>
              Remover
            </Button>
          )}
        </div>
        <input
          ref={file}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (!f) return;
            try {
              patchTheme({ img: await shrinkImage(f, 1000, 0.72) });
              toast.success("Fundo aplicado");
            } catch {
              toast.error("Não consegui abrir essa imagem");
            }
          }}
        />
        {theme?.img && (
          <div className="mt-4">
            <div className="mb-2 flex justify-between text-sm">
              <span className="font-semibold">Cobertura da cor</span>
              <span className="tabular-nums text-muted-foreground">{theme.dim ?? 60}%</span>
            </div>
            <Slider
              min={0}
              max={95}
              step={1}
              value={[theme.dim ?? 60]}
              onValueChange={(v) => patchTheme({ dim: v[0] ?? 60 })}
            />
            <p className="mt-2 text-xs text-muted-foreground">
              Quanto maior, mais discreta a imagem e mais fácil de ler.
            </p>
          </div>
        )}
      </section>

      <section className="panel p-4 sm:p-5">
        <div className="mb-2 flex justify-between text-sm">
          <h2 className="section-title">Brilho das barras</h2>
          <span className="tabular-nums text-muted-foreground">{barGloss}%</span>
        </div>
        <p className="mb-3 text-sm text-muted-foreground">
          O líquido com bolhas e o brilho que sai das barras de Vida, Mana e das que você criar.
          Arraste para deixar mais forte, mais discreto ou tirar de vez.
        </p>
        <div
          aria-hidden="true"
          className="mb-4 h-5 rounded-full bg-muted shadow-inner ring-1 ring-border"
        >
          <div
            className="bar-gloss h-full w-3/4 rounded-full"
            style={{
              background:
                "linear-gradient(in oklch 90deg, var(--life), color-mix(in oklch, var(--life) 70%, var(--card)))",
              ["--bar-color" as string]: "var(--life)",
            }}
          />
        </div>
        <Slider
          min={0}
          max={100}
          step={1}
          value={[barGloss]}
          onValueChange={(v) => setBarGloss(v[0] ?? 60)}
          aria-label="Brilho das barras"
        />
        <div className="mt-2 flex justify-between text-xs text-muted-foreground">
          <span>Sem brilho</span>
          <span>Brilho forte</span>
        </div>
        <label className="mt-3 flex min-h-11 items-center gap-2 border-t pt-2 text-sm">
          <input
            type="checkbox"
            checked={animateEffects}
            onChange={(e) => setAnimateEffects(e.target.checked)}
          />
          Animar brasas e bolhas mesmo com movimento reduzido
        </label>
      </section>

      <section className="panel p-4 sm:p-5">
        <h2 className="section-title mb-1">Meus visuais</h2>
        <p className="mb-3 text-sm text-muted-foreground">
          Salve o visual atual para voltar a ele quando quiser.
        </p>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const n = name.trim();
            if (!n) {
              toast("Dê um nome ao visual");
              return;
            }
            setThemes([
              ...themes,
              { id: uid(), name: n, t: theme ? JSON.parse(JSON.stringify(theme)) : null },
            ]);
            setName("");
            toast.success("Visual salvo");
          }}
        >
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ex.: Masmorra sombria"
            className="h-9 rounded-xl"
          />
          <Button type="submit">Salvar</Button>
        </form>
        {themes.length === 0 ? (
          <div className="empty-state mt-3">
            <span className="empty-icon">
              <Palette className="size-5" />
            </span>
            <p className="font-display text-base font-semibold text-foreground">
              Nenhum visual guardado
            </p>
            <p className="max-w-xs text-sm">
              Achou a cara da campanha? Dê um nome aqui em cima e o visual fica salvo para voltar
              quando quiser.
            </p>
          </div>
        ) : (
          <ul className="mt-3 grid gap-2.5 sm:grid-cols-2">
            {themes.map((s, i) => {
              const base = PALETTES[s.t?.pal ?? "pergaminho"];
              const dots = [s.t?.bg ?? base.bg, s.t?.card ?? base.card, s.t?.ac ?? base.ac];
              return (
                <li
                  key={s.id}
                  className="animate-rise-in flex items-center gap-3 rounded-nested border border-border bg-surface-high p-3 shadow-[var(--shadow-card)] transition-colors hover:border-primary/50"
                  style={{ animationDelay: `${Math.min(i, 6) * 50}ms` }}
                >
                  <span aria-hidden="true" className="flex shrink-0 -space-x-1.5">
                    {dots.map((c, j) => (
                      <span
                        key={j}
                        className="size-6 rounded-full border-2 border-card"
                        style={{ background: c }}
                      />
                    ))}
                  </span>
                  <span className="min-w-0 flex-1 truncate font-display font-semibold">
                    {s.name}
                  </span>
                  <Button
                    size="sm"
                    variant="soft"
                    onClick={() => {
                      setTheme(s.t);
                      toast.success("Visual aplicado");
                    }}
                  >
                    Usar
                  </Button>
                  <ConfirmButton
                    size="sm"
                    variant="ghost"
                    confirmLabel="Apagar?"
                    aria-label={`Apagar ${s.name}`}
                    onConfirm={() => setThemes(themes.filter((x) => x.id !== s.id))}
                  >
                    <Trash2 />
                  </ConfirmButton>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

function ThemeCard({
  label,
  active,
  onClick,
  swatch,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
  swatch: { bg: string; card: string; tx: string; ac: string }[];
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "relative overflow-hidden rounded-nested border-2 border-border text-left shadow-[var(--shadow-card)] transition-all hover:-translate-y-0.5 hover:border-primary/60 active:scale-[0.98]",
        active && "border-primary shadow-[var(--shadow-glow)] ring-2 ring-primary/40",
      )}
    >
      <div className="flex h-16">
        {swatch.map((p, i) => (
          <div key={i} className="flex flex-1 items-end gap-1 p-2" style={{ background: p.bg }}>
            <span
              className="flex h-9 flex-1 flex-col justify-center gap-1 rounded-md px-1.5"
              style={{ background: p.card }}
            >
              <span
                className="h-1 w-3/4 rounded-full"
                style={{ background: p.tx, opacity: 0.55 }}
              />
              <span className="h-1 w-1/2 rounded-full" style={{ background: p.tx, opacity: 0.3 }} />
            </span>
            <span className="size-4 shrink-0 rounded-full" style={{ background: p.ac }} />
          </div>
        ))}
      </div>
      <div className="flex items-center justify-between bg-card px-2.5 py-2 text-sm font-semibold">
        {label}
        {active && (
          <span className="grid size-5 place-items-center rounded-full bg-primary text-primary-foreground">
            <Check className="size-3.5" />
          </span>
        )}
      </div>
    </button>
  );
}
