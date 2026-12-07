import { useEffect, useState } from "react";

// Posição (lateral direita ou embaixo) e tamanho da área de notas, guardados no navegador.
// Usado no editor e no modo apresentador, cada um com a sua chave.

export type NotesPos = "right" | "bottom";

export function useNotesLayout(key: string, def: { pos: NotesPos; w: number; h: number }) {
  const read = (k: string) => +(localStorage.getItem(`palestras:${key}:${k}`) || 0);
  const [pos, setPos] = useState<NotesPos>(() => {
    const v = localStorage.getItem(`palestras:${key}:pos`);
    return v === "right" || v === "bottom" ? v : def.pos;
  });
  const [w, setW] = useState(() => read("w") || def.w);
  const [h, setH] = useState(() => read("h") || def.h);
  useEffect(() => {
    localStorage.setItem(`palestras:${key}:pos`, pos);
    localStorage.setItem(`palestras:${key}:w`, String(w));
    localStorage.setItem(`palestras:${key}:h`, String(h));
  }, [key, pos, w, h]);

  const side = pos === "right";
  const width = Math.round(Math.max(220, Math.min(innerWidth * 0.75, w)));
  const height = Math.round(Math.max(90, Math.min(innerHeight * 0.75, h)));

  /** Arrastar a barra entre o conteúdo e as notas muda a largura (lateral) ou a altura (embaixo). */
  const startResize = (e: React.PointerEvent<HTMLElement>) => {
    e.preventDefault();
    const bar = e.currentTarget;
    bar.setPointerCapture(e.pointerId);
    const x0 = e.clientX;
    const y0 = e.clientY;
    const w0 = width;
    const h0 = height;
    const move = (ev: PointerEvent) => {
      if (side) setW(Math.round(Math.max(220, Math.min(innerWidth * 0.75, w0 - (ev.clientX - x0)))));
      else setH(Math.round(Math.max(90, Math.min(innerHeight * 0.75, h0 - (ev.clientY - y0)))));
    };
    const up = () => {
      bar.removeEventListener("pointermove", move);
      bar.removeEventListener("pointerup", up);
      bar.classList.remove("on");
    };
    bar.classList.add("on");
    bar.addEventListener("pointermove", move);
    bar.addEventListener("pointerup", up);
  };

  return {
    pos,
    side,
    width,
    height,
    toggle: () => setPos(side ? "bottom" : "right"),
    startResize,
    reset: () => (side ? setW(def.w) : setH(def.h)),
    /** Estilo da área de notas para a posição atual. */
    style: side ? { width } : { height },
    barTitle: side
      ? "Arraste para mudar a largura das notas (duplo clique: tamanho padrão)"
      : "Arraste para mudar a altura das notas (duplo clique: tamanho padrão)",
  };
}
