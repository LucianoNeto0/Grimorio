import { Link } from "@tanstack/react-router";
import {
  AlignLeft,
  BarChart3,
  Check,
  Hash,
  List,
  Pencil,
  Plus,
  ScrollText,
  Sparkles,
  X,
} from "lucide-react";
import { useState, type CSSProperties, type ReactNode } from "react";
import { experience } from "@/lib/rpg/experience";
import { normalizeTerm, SYSTEMS } from "@/lib/rpg/systems/catalog";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { clone, newSection, uid, type HeadField, type SectionType } from "@/lib/rpg/sheet";
import { useRpg } from "@/lib/rpg/useRpg";

import { AiDialog } from "./AiDialog";
import { AnimatedNumber } from "./motion";
import { dialogOrigin } from "./motion-helpers";
import { Loading } from "./AppShell";
import { Portrait } from "./Portrait";
import { SectionCard } from "./SheetSections";

const NEW_SECTIONS: { type: SectionType; label: string; icon: typeof Hash }[] = [
  { type: "num", label: "Números", icon: Hash },
  { type: "list", label: "Lista", icon: List },
  { type: "feat", label: "Habilidades", icon: ScrollText },
  { type: "bar", label: "Barras", icon: BarChart3 },
  { type: "text", label: "Texto", icon: AlignLeft },
];

export function SheetView({ children }: { children?: ReactNode } = {}) {
  const { ready, sheet, update, activePreset, roomCheck } = useRpg();
  const [aiOpen, setAiOpen] = useState(false);
  const [aiOrigin, setAiOrigin] = useState<CSSProperties | undefined>(undefined);
  const [addSectionOpen, setAddSectionOpen] = useState(false);

  if (!ready) return <Loading />;

  const aiEnabled = !roomCheck && import.meta.env.VITE_ENABLE_AI === "true";

  return (
    <div className="space-y-4">
      {!roomCheck && (
        <div className="flex flex-wrap items-center gap-2">
          {aiEnabled && (
            <Button
              variant="arcane"
              onClick={(e) => {
                setAiOrigin(dialogOrigin(e.currentTarget));
                setAiOpen(true);
              }}
            >
              <Sparkles /> Criar com IA
            </Button>
          )}
          {!roomCheck && !activePreset && (
            <Link
              to="/personagens"
              className="ml-auto text-xs font-semibold text-muted-foreground underline-offset-4 hover:text-primary hover:underline"
            >
              Guardar este personagem →
            </Link>
          )}
        </div>
      )}

      <div data-tour="sheet-identity">
        <IdentityFields />
      </div>
      {children}

      {sheet.secs.map((s, i) => (
        <div
          key={s.id}
          className="animate-rise-in"
          style={{ animationDelay: `${Math.min(i, 6) * 60}ms` }}
        >
          <SectionCard section={s} index={i} />
        </div>
      ))}

      <Dialog open={addSectionOpen} onOpenChange={setAddSectionOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Nova seção</DialogTitle>
            <DialogDescription>
              Escolha o tipo de conteúdo que deseja adicionar à ficha.
            </DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {NEW_SECTIONS.map(({ type, label, icon: Icon }) => (
              <Button
                key={type}
                variant="tile"
                className="h-20 flex-col gap-1.5"
                onClick={() => {
                  const section = newSection(type);
                  update((d) => void d.secs.push(section));
                  setAddSectionOpen(false);
                  requestAnimationFrame(() =>
                    document
                      .querySelector(`[data-section-id="${section.id}"]`)
                      ?.scrollIntoView({ behavior: "smooth", block: "center" }),
                  );
                }}
              >
                <span className="grid size-9 place-items-center rounded-full bg-primary-soft text-primary">
                  <Icon />
                </span>
                {label}
              </Button>
            ))}
          </div>
        </DialogContent>
      </Dialog>

      <Button
        size="icon"
        variant="hero"
        className="fixed bottom-[calc(5.5rem+env(safe-area-inset-bottom))] right-4 z-20 size-12 rounded-full shadow-[var(--shadow-glow)] transition-transform hover:-translate-y-0.5 active:scale-90 md:bottom-6"
        data-tour="add-section"
        aria-label="Adicionar seção à ficha"
        title="Adicionar seção"
        onClick={() => setAddSectionOpen(true)}
      >
        <Plus className="size-5" />
      </Button>

      {aiEnabled && <AiDialog open={aiOpen} onOpenChange={setAiOpen} origin={aiOrigin} />}
    </div>
  );
}

function IdentityFields() {
  const { sheet, update, activePreset, roomCheck } = useRpg();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<HeadField[]>(() => clone(sheet.head));
  const [confirm, setConfirm] = useState<"edit" | "save" | "discard" | null>(null);
  const fields = editing ? draft : sheet.head;

  const changeField = (id: string, change: (field: HeadField) => void) => {
    if (editing) {
      setDraft((current) => {
        const next = clone(current);
        const field = next.find((item) => item.id === id);
        if (field) change(field);
        return next;
      });
      return;
    }
    update((current) => {
      const field = current.head.find((item) => item.id === id);
      if (field) change(field);
    });
  };

  const confirmAction = () => {
    if (confirm === "edit") {
      setDraft(clone(sheet.head));
      setEditing(true);
    } else if (confirm === "save") {
      update((current) => void (current.head = clone(draft)));
      setEditing(false);
    } else if (confirm === "discard") {
      setDraft(clone(sheet.head));
      setEditing(false);
    }
    setConfirm(null);
  };

  const prompt =
    confirm === "edit"
      ? {
          title: "Editar os campos do personagem?",
          description:
            "Você poderá renomear, adicionar e remover campos. As mudanças ficam em rascunho até salvar.",
          action: "Editar campos",
        }
      : confirm === "save"
        ? {
            title: "Salvar alterações?",
            description: "Os campos de identidade serão atualizados na ficha.",
            action: "Salvar alterações",
          }
        : confirm === "discard"
          ? {
              title: "Descartar alterações?",
              description: "O rascunho dos campos será descartado.",
              action: "Descartar",
            }
          : null;

  return (
    <section
      className={
        roomCheck
          ? "relative py-2"
          : "panel relative overflow-hidden p-4 ring-1 ring-primary/20 sm:p-5"
      }
    >
      {!roomCheck && (
        <div className="pointer-events-none absolute -right-16 -top-16 size-48 rounded-full bg-primary-soft blur-2xl" />
      )}
      <div
        aria-hidden="true"
        hidden={!!roomCheck}
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-primary/60 to-transparent"
      />
      <div
        className={
          roomCheck
            ? "relative grid grid-cols-[minmax(8rem,0.85fr)_minmax(0,1fr)] items-start gap-x-4 gap-y-2 sm:flex sm:gap-4"
            : "relative flex flex-col items-center gap-4 min-[420px]:flex-row min-[420px]:items-start sm:gap-6"
        }
      >
        <Portrait compact={!!roomCheck} />
        <div
          className={roomCheck ? "contents sm:block sm:min-w-0 sm:flex-1" : "w-full min-w-0 flex-1"}
        >
          <div
            className={
              roomCheck ? "absolute right-0 top-0" : "flex items-center justify-between gap-2"
            }
          >
            {!roomCheck && (
              <p className="eyebrow">{activePreset ? activePreset.name : "Personagem"}</p>
            )}
            {!editing && (
              <Button
                size="icon-sm"
                variant="ghost"
                aria-label="Editar campos do personagem"
                title="Editar campos do personagem"
                onClick={() => setConfirm("edit")}
              >
                <Pencil />
              </Button>
            )}
          </div>
          {!roomCheck && (
            <h1 className="mb-3 truncate text-[1.75rem] font-bold leading-tight sm:text-[2rem]">
              {fields[0]?.v.trim() || "Sem nome"}
            </h1>
          )}
          <div
            className={
              roomCheck
                ? "contents sm:grid sm:grid-cols-3 sm:gap-x-4 sm:gap-y-2 sm:pr-7"
                : "grid grid-cols-1 gap-x-4 gap-y-2.5 sm:grid-cols-2"
            }
          >
            {fields.map((field) => (
              <div
                key={field.id}
                className={roomCheck ? "min-w-0 first:pr-8 sm:first:pr-0" : "min-w-0"}
              >
                {editing ? (
                  <div className="flex items-center gap-1">
                    <input
                      className="field-bare text-xs font-bold uppercase tracking-wider text-muted-foreground"
                      value={field.l}
                      aria-label="Nome do campo"
                      onChange={(e) => changeField(field.id, (f) => void (f.l = e.target.value))}
                    />
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      aria-label="Remover campo"
                      onClick={() =>
                        setDraft((current) => current.filter((f) => f.id !== field.id))
                      }
                    >
                      <X />
                    </Button>
                  </div>
                ) : (
                  <label htmlFor={`head-${field.id}`} className="eyebrow">
                    {field.l}
                  </label>
                )}
                {roomCheck && !editing && normalizeTerm(field.l) === "nivel" && (
                  <div className="flex items-center gap-2">
                    {[-1, 1].map((step) => (
                      <button
                        key={step}
                        type="button"
                        className={`min-h-10 min-w-8 rounded-md border bg-surface-high px-2 text-sm sm:min-h-0 sm:min-w-0 ${step > 0 ? "order-2" : ""}`}
                        aria-label={step < 0 ? "Diminuir nível" : "Aumentar nível"}
                        disabled={step < 0 && Number(field.v || 1) <= 1}
                        onClick={() =>
                          changeField(field.id, (f) => {
                            f.v = String(Math.max(1, (Number(f.v) || 1) + step));
                          })
                        }
                      >
                        {step < 0 ? "−" : "+"}
                      </button>
                    ))}
                    <input
                      id={`head-${field.id}`}
                      aria-label="Nível"
                      className="order-1 w-8 bg-transparent text-center font-bold"
                      value={field.v}
                      onChange={(e) => changeField(field.id, (f) => void (f.v = e.target.value))}
                    />
                  </div>
                )}
                {(!roomCheck || editing || normalizeTerm(field.l) !== "nivel") && (
                  <textarea
                    id={`head-${field.id}`}
                    rows={1}
                    className="field-bare resize-none font-semibold leading-snug [field-sizing:content]"
                    value={field.v}
                    placeholder="—"
                    onChange={(e) => changeField(field.id, (f) => void (f.v = e.target.value))}
                  />
                )}
              </div>
            ))}
            {roomCheck && !editing && !fields.some((f) => normalizeTerm(f.l) === "xp") && (
              <div>
                <p className="eyebrow">Experiência</p>
                <strong>
                  <AnimatedNumber value={experience(sheet)} /> XP
                </strong>
              </div>
            )}
            {roomCheck && !editing && !fields.some((f) => normalizeTerm(f.l) === "sistema") && (
              <div>
                <p className="eyebrow">Sistema</p>
                <strong>{SYSTEMS[sheet.systemId ?? "generic"]?.label ?? "Genérico"}</strong>
              </div>
            )}
          </div>
          {editing && (
            <div className="col-span-full mt-3 flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="soft"
                onClick={() =>
                  setDraft((current) => [...current, { id: uid(), l: "Novo campo", v: "" }])
                }
              >
                <Plus /> Campo
              </Button>
              <Button size="sm" onClick={() => setConfirm("save")}>
                <Check /> Salvar campos
              </Button>
              <Button size="sm" variant="outline" onClick={() => setConfirm("discard")}>
                Cancelar edição
              </Button>
            </div>
          )}
        </div>
      </div>
      <Dialog open={confirm !== null} onOpenChange={(open) => !open && setConfirm(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{prompt?.title}</DialogTitle>
            <DialogDescription>{prompt?.description}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirm(null)}>
              Voltar
            </Button>
            <Button
              variant={confirm === "discard" ? "destructive" : "default"}
              onClick={confirmAction}
            >
              {prompt?.action}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
