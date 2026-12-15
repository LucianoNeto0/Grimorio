import { useNavigate } from "@tanstack/react-router";
import { Download, FilePlus2, Save, Trash2, Upload, UserRound } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  createCharacterBackup,
  MAX_CHARACTER_BACKUP_BYTES,
  restoreCharacterBackup,
} from "@/lib/rpg/backup";
import { isLocalRasterImage } from "@/lib/rpg/storage";
import { baseSheet, clone, describePreset, stripSheet, uid } from "@/lib/rpg/sheet";
import { useRpg } from "@/lib/rpg/useRpg";
import { cn } from "@/lib/utils";

import { Loading, PageTitle } from "./AppShell";
import { ConfirmButton } from "./ConfirmButton";

export function PresetsView() {
  const {
    ready,
    sheet,
    replaceSheet,
    presets,
    setPresets,
    activeId,
    setActiveId,
    activePreset,
    isDirty,
    saveActive,
  } = useRpg();
  const [name, setName] = useState("");
  const navigate = useNavigate();

  if (!ready) return <Loading />;

  const saveNew = (blank: boolean) => {
    const n = name.trim();
    if (!n) {
      toast("Dê um nome primeiro");
      return;
    }
    const p = {
      id: uid(),
      name: n,
      data: blank ? stripSheet(sheet) : clone(sheet),
      updatedAt: Date.now(),
    };
    if (!setPresets([...presets, p])) return;
    if (!blank) setActiveId(p.id);
    setName("");
    toast.success(blank ? "Modelo em branco salvo" : `“${n}” salvo`);
  };

  const downloadBackup = () => {
    try {
      const data = createCharacterBackup(sheet, presets);
      const url = URL.createObjectURL(new Blob([data], { type: "application/json" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = "grimorio-personagens.json";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1_000);
    } catch {
      toast.error("Alguma ficha está fora do formato de backup. Revise os campos e tente de novo.");
    }
  };

  const restoreBackup = async (file: File) => {
    try {
      if (file.size > MAX_CHARACTER_BACKUP_BYTES) throw new Error("Backup muito grande.");
      const entries = restoreCharacterBackup(await file.text());
      if (setPresets((current) => [...current, ...entries]))
        toast.success("Backup importado como novas fichas");
    } catch {
      toast.error(
        "Não foi possível importar. Selecione um backup de personagens do Grimório de até 8 MB.",
      );
    }
  };

  return (
    <div className="space-y-4">
      <PageTitle
        title="Personagens"
        subtitle="Guarde fichas prontas ou modelos em branco para novos personagens."
      />

      {activePreset && (
        <section className="panel relative flex flex-wrap items-center gap-3 overflow-hidden border-primary p-4 shadow-[var(--shadow-glow)]">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-12 -top-12 size-36 rounded-full bg-primary-soft blur-2xl"
          />
          <span className="relative grid size-14 shrink-0 place-items-center overflow-hidden rounded-nested border-2 border-primary bg-primary-soft text-primary">
            {isLocalRasterImage(activePreset.data.photo) ? (
              <img src={activePreset.data.photo} alt="" className="size-full object-cover" />
            ) : (
              <UserRound className="size-6" />
            )}
          </span>
          <div className="relative min-w-0 flex-1">
            <p className="eyebrow">Em uso agora</p>
            <p className="truncate font-display text-xl font-semibold">{activePreset.name}</p>
            <p className="text-xs text-muted-foreground">
              {isDirty ? "Há alterações não salvas" : "Tudo salvo"}
            </p>
          </div>
          <Button className="relative" disabled={!isDirty} onClick={saveActive}>
            <Save /> Salvar alterações
          </Button>
        </section>
      )}

      <section className="panel p-4 sm:p-5" data-tour="character-save">
        <h2 className="section-title mb-1">Salvar ficha atual</h2>
        <p className="mb-3 text-sm text-muted-foreground">
          Como está (personagem pronto) ou em branco (modelo de sistema).
        </p>
        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            saveNew(false);
          }}
        >
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Nome (ex.: Aria, D&D 5e, Tormenta)"
            className="h-10 rounded-xl"
          />
          <div className="flex flex-wrap gap-2">
            <Button type="submit">
              <Save /> Salvar como está
            </Button>
            <Button type="button" variant="outline" onClick={() => saveNew(true)}>
              <FilePlus2 /> Salvar em branco
            </Button>
          </div>
        </form>
      </section>

      <section className="panel p-4 sm:p-5">
        <h2 className="section-title mb-3">Meus personagens</h2>
        {presets.length === 0 ? (
          <div className="empty-state">
            <span className="empty-icon">
              <UserRound className="size-5" />
            </span>
            <p className="font-display text-base font-semibold text-foreground">
              Nenhum personagem guardado
            </p>
            <p className="max-w-xs text-sm">
              Salve a ficha atual aqui em cima e ela fica esperando a próxima sessão, pronta para
              abrir com um toque.
            </p>
          </div>
        ) : (
          <ul className="grid min-w-0 gap-2.5 md:grid-cols-2">
            {presets.map((p, i) => {
              const on = p.id === activeId;
              return (
                <li
                  key={p.id}
                  className={cn(
                    "animate-rise-in flex min-w-0 items-center gap-3 rounded-nested border border-border bg-surface-high p-3 shadow-[var(--shadow-card)] transition-all hover:-translate-y-0.5 hover:border-primary/50",
                    on && "border-primary bg-primary-soft shadow-[var(--shadow-glow)]",
                  )}
                  style={{ animationDelay: `${Math.min(i, 6) * 50}ms` }}
                >
                  <span
                    className={cn(
                      "grid size-12 shrink-0 place-items-center overflow-hidden rounded-full bg-muted text-muted-foreground ring-1 ring-border",
                      on && "ring-2 ring-primary",
                    )}
                  >
                    {isLocalRasterImage(p.data.photo) ? (
                      <img src={p.data.photo} alt="" className="size-full object-cover" />
                    ) : (
                      <UserRound className="size-5" />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-2 font-display text-base font-semibold">
                      <span className="truncate">{p.name}</span>
                      {on && <span className="tag shrink-0">Em uso</span>}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {describePreset(p.data)}
                    </p>
                  </div>
                  {!on && (
                    <ConfirmButton
                      size="sm"
                      variant="soft"
                      confirmLabel="Abrir?"
                      onConfirm={() => {
                        replaceSheet(clone(p.data));
                        setActiveId(p.id);
                        toast.success(`“${p.name}” aberto`);
                        void navigate({ to: "/" });
                      }}
                    >
                      Abrir
                    </ConfirmButton>
                  )}
                  <ConfirmButton
                    size="sm"
                    variant="ghost"
                    confirmLabel="Apagar?"
                    aria-label={`Apagar ${p.name}`}
                    onConfirm={() => {
                      if (setPresets(presets.filter((x) => x.id !== p.id)) && on) setActiveId(null);
                    }}
                  >
                    <Trash2 />
                  </ConfirmButton>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="panel p-4 sm:p-5">
        <h2 className="section-title mb-2">Backup de personagens</h2>
        <p className="mb-3 text-sm text-muted-foreground">
          Exporte a ficha aberta e os personagens salvos. A importação acrescenta cópias à lista.
          Guarde o arquivo em local privado.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={downloadBackup}>
            <Download /> Exportar backup
          </Button>
          <label className="inline-flex h-9 cursor-pointer items-center justify-center gap-2 rounded-lg border border-border bg-surface-high px-4 text-sm font-semibold shadow-sm transition-all hover:border-primary/50 hover:bg-accent active:scale-[0.97]">
            <Upload className="size-4" /> Importar backup
            <input
              type="file"
              accept=".json,application/json"
              aria-label="Importar backup"
              className="sr-only"
              onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                event.currentTarget.value = "";
                if (file) void restoreBackup(file);
              }}
            />
          </label>
        </div>
      </section>

      <section className="panel p-4 sm:p-5">
        <h2 className="section-title mb-3">Ficha aberta</h2>
        <div className="flex flex-wrap gap-2">
          <ConfirmButton
            variant="outline"
            onConfirm={() => {
              replaceSheet(stripSheet(sheet));
              void navigate({ to: "/" });
            }}
          >
            Limpar valores
          </ConfirmButton>
          <ConfirmButton
            variant="outline"
            onConfirm={() => {
              replaceSheet(baseSheet());
              setActiveId(null);
              void navigate({ to: "/" });
            }}
          >
            Restaurar padrão
          </ConfirmButton>
        </div>
      </section>
    </div>
  );
}
