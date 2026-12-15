import type { CSSProperties } from "react";

/* Movimento com origem e peso, sem biblioteca nova. O modo calmo é a
   preferência de movimento reduzido do sistema, a menos que a pessoa tenha
   ligado os efeitos animados na aba Visual. */
export function calmMotion() {
  return (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches &&
    !document.documentElement.hasAttribute("data-animate-effects")
  );
}

/* Origem do toque para diálogos centrados: o zoom nasce do centro do botão
   que abriu, em vez de nascer do meio da tela. */
export function dialogOrigin(el: HTMLElement | null): CSSProperties | undefined {
  if (!el || calmMotion()) return undefined;
  const rect = el.getBoundingClientRect();
  const dx = Math.round(rect.left + rect.width / 2 - window.innerWidth / 2);
  const dy = Math.round(rect.top + rect.height / 2 - window.innerHeight / 2);
  return { transformOrigin: `calc(50% + ${dx}px) calc(50% + ${dy}px)` };
}

/* Origem do toque para a ficha expandida, que ocupa a tela toda: a carta
   tocada vira o ponto de onde a ficha cresce e para onde ela recolhe. */
export function cardOrigin(el: HTMLElement | null): string | undefined {
  if (!el || calmMotion()) return undefined;
  const rect = el.getBoundingClientRect();
  return `${Math.round(rect.left + rect.width / 2)}px ${Math.round(rect.top + rect.height / 2)}px`;
}
