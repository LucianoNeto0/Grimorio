import { Camera, X } from "lucide-react";
import { useRef } from "react";
import { toast } from "sonner";

import { useRpg } from "@/lib/rpg/useRpg";
import { isLocalRasterImage, prepareProfileImage, PROFILE_IMAGE_ACCEPT } from "@/lib/rpg/storage";

export function Portrait({ compact = false }: { compact?: boolean }) {
  const { sheet, update } = useRpg();
  const input = useRef<HTMLInputElement>(null);

  return (
    <div className={compact ? "relative row-span-3 w-full shrink-0 sm:w-fit" : "relative shrink-0"}>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-3 rounded-[1.5rem] bg-primary-soft blur-xl"
      />
      <button
        type="button"
        onClick={() => input.current?.click()}
        className={`group relative grid ${compact ? "aspect-[4/5] w-full sm:h-48 sm:w-38" : "h-40 w-32 sm:h-48 sm:w-38"} place-items-center overflow-hidden rounded-nested border-2 border-primary bg-primary-soft text-primary shadow-[var(--shadow-glow)] transition-transform hover:-translate-y-0.5 active:scale-[0.98]`}
        aria-label={
          isLocalRasterImage(sheet.photo)
            ? "Trocar foto do personagem"
            : "Adicionar foto do personagem"
        }
      >
        {isLocalRasterImage(sheet.photo) ? (
          <img src={sheet.photo} alt="Foto do personagem" className="size-full object-cover" />
        ) : (
          <span className="flex flex-col items-center gap-2 px-3 text-center text-xs font-semibold">
            <span className="grid size-11 place-items-center rounded-full bg-card/70 text-primary shadow-[var(--shadow-card)] transition-transform group-hover:scale-105">
              <Camera className="size-5" />
            </span>
            Adicionar foto
            {!compact && (
              <span className="font-medium text-muted-foreground">
                O rosto que a mesa vai reconhecer
              </span>
            )}
          </span>
        )}
      </button>
      {sheet.photo && (
        <button
          type="button"
          onClick={() => update((d) => void delete d.photo)}
          className="absolute -right-2 -top-2 grid size-7 place-items-center rounded-full border border-border bg-card text-muted-foreground shadow hover:text-destructive"
          aria-label="Remover foto"
        >
          <X className="size-4" />
        </button>
      )}
      <input
        ref={input}
        type="file"
        accept={PROFILE_IMAGE_ACCEPT}
        className="hidden"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (!f) return;
          try {
            const url = await prepareProfileImage(f);
            update((d) => void (d.photo = url));
          } catch (error) {
            toast.error(error instanceof Error ? error.message : "Não consegui abrir essa imagem.");
          }
        }}
      />
    </div>
  );
}
