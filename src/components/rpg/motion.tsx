import { useEffect, useRef, useState } from "react";

import { calmMotion } from "./motion-helpers";

/* Contador animado: o número conta até o valor novo em menos de 400ms.
   O valor salvo nunca espera a animação, e mudar de novo no meio continua
   do número que está na tela. Na primeira abertura mostra direto. */
export function AnimatedNumber({ value }: { value: number }) {
  const [display, setDisplay] = useState(value);
  const shown = useRef(value);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      shown.current = value;
      setDisplay(value);
      return;
    }
    if (calmMotion() || shown.current === value) {
      shown.current = value;
      setDisplay(value);
      return;
    }
    const from = shown.current;
    const start = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / 350);
      const eased = 1 - Math.pow(1 - t, 3);
      const current = Math.round(from + (value - from) * eased);
      shown.current = current;
      setDisplay(current);
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return (
    <>
      <span className="sr-only">{value}</span>
      <span aria-hidden>{display}</span>
    </>
  );
}

const RUNES = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789✦◆▲●";

/* Código da sala decodificando: as letras embaralham e se fixam uma a uma,
   como runa sendo lida. Só visual, o código real fica acessível e copiável
   desde o começo, e a animação roda uma vez por código. */
export function ScrambleCode({ code }: { code: string }) {
  const [display, setDisplay] = useState(code);
  const done = useRef("");
  useEffect(() => {
    if (done.current === code) return;
    done.current = code;
    if (calmMotion()) {
      setDisplay(code);
      return;
    }
    const start = performance.now();
    const timer = window.setInterval(() => {
      const t = (performance.now() - start) / 640;
      if (t >= 1) {
        window.clearInterval(timer);
        setDisplay(code);
        return;
      }
      const settled = Math.floor(t * code.length);
      setDisplay(
        code
          .split("")
          .map((ch, i) => (i < settled ? ch : RUNES[Math.floor(Math.random() * RUNES.length)]))
          .join(""),
      );
    }, 45);
    return () => window.clearInterval(timer);
  }, [code]);
  return (
    <>
      <span className="sr-only">{code}</span>
      <span aria-hidden>{display}</span>
    </>
  );
}
