// Funções de edição que mexem direto no DOM do slide (dentro do Shadow DOM).

/** Marca como editáveis os elementos que têm texto próprio (fora de SVG). */
export function markEditable(root: ShadowRoot | Element) {
  const walk = (el: Element, inside: boolean) => {
    if (el instanceof SVGElement || el.tagName === "IMG" || el.tagName === "STYLE" || el.tagName === "SCRIPT") return;
    if (el.matches(MOCKUP)) return; // telas de mockup recebem imagem/vídeo, não texto
    let editable = inside;
    if (!inside) {
      const ownText = Array.from(el.childNodes).some((n) => n.nodeType === 3 && n.textContent!.trim() !== "");
      if (ownText || el.classList.contains("tbox")) {
        el.setAttribute("contenteditable", "true");
        el.setAttribute("spellcheck", "false");
        editable = true;
      }
    }
    for (const c of Array.from(el.children)) walk(c, editable);
  };
  for (const c of Array.from(root.children)) walk(c, false);
}

/** HTML do slide sem as marcas de edição. */
export function serialize(root: ShadowRoot): string {
  const box = document.createElement("div");
  for (const c of Array.from(root.childNodes)) box.appendChild(c.cloneNode(true));
  box.querySelectorAll("[contenteditable]").forEach((e) => {
    e.removeAttribute("contenteditable");
    e.removeAttribute("spellcheck");
  });
  return box.innerHTML;
}

/** Telas dos mockups (celular, tela do notebook…) que podem receber imagem ou vídeo. */
export const MOCKUP = ".screen, .pscreen, [data-media]";

export type MediaKind = "image" | "video" | "embed";

const MEDIA_STYLE = "width:100%;height:100%;object-fit:cover;display:block;border:0;";

/** Converte um link do YouTube/Vimeo no endereço para incorporar; devolve null se não for um deles. */
export function embedUrl(url: string): string | null {
  const yt = /(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{11})/.exec(url);
  if (yt) return `https://www.youtube.com/embed/${yt[1]}?autoplay=1&mute=1&loop=1&playlist=${yt[1]}&controls=0&rel=0&playsinline=1`;
  const vm = /vimeo\.com\/(?:video\/)?(\d+)/.exec(url);
  if (vm) return `https://player.vimeo.com/video/${vm[1]}?autoplay=1&muted=1&loop=1&background=1`;
  return null;
}

/** Coloca uma imagem ou vídeo dentro da tela de um mockup. */
export function setMedia(screen: HTMLElement, kind: MediaKind, src: string) {
  if (screen.dataset.ph === undefined) screen.dataset.ph = screen.innerHTML;
  screen.innerHTML = "";
  let el: HTMLElement;
  if (kind === "image") {
    el = document.createElement("img");
    el.setAttribute("alt", "");
  } else if (kind === "video") {
    el = document.createElement("video");
    for (const a of ["autoplay", "muted", "loop", "playsinline"]) el.setAttribute(a, "");
  } else {
    el = document.createElement("iframe");
    el.setAttribute("allow", "autoplay; encrypted-media; picture-in-picture; fullscreen");
    el.setAttribute("allowfullscreen", "");
  }
  el.className = "media";
  el.setAttribute("style", MEDIA_STYLE);
  el.setAttribute("src", src);
  screen.appendChild(el);
}

export function mediaOf(screen: HTMLElement): HTMLElement | null {
  return screen.querySelector<HTMLElement>(":scope > .media");
}

/** Volta a tela do mockup ao que era antes (o marcador "vídeo"/"foto"). */
export function clearMedia(screen: HTMLElement) {
  if (screen.dataset.ph === undefined) return;
  screen.innerHTML = screen.dataset.ph;
  delete screen.dataset.ph;
}

/** O elemento-figura que deve ser redimensionado quando se clica numa imagem. */
export function resolveFigure(t: Element | null): HTMLElement | null {
  if (!t) return null;
  const fig = t.closest<HTMLElement>("[data-fig], .char");
  if (fig) return fig;
  const img = t.closest<HTMLElement>("img, video");
  if (!img) return null;
  // Se a imagem ocupa 100% de um invólucro com largura própria, redimensiona o invólucro.
  const p = img.parentElement as HTMLElement | null;
  if (p && p.style.width && p.children.length <= 3 && /100%/.test(img.style.width || "")) return p;
  return img;
}

export function slideRoot(root: ShadowRoot): HTMLElement {
  return (root.querySelector("section.slide, .slide, section") as HTMLElement) || (root.firstElementChild as HTMLElement);
}

// ---------------------------------------------------------------------------
// Tamanho e posição das figuras

const num = (v: string | undefined, d = 0) => (v ? parseFloat(v) || d : d);

function split(v: string): [number, string] {
  const m = /^(-?[\d.]+)([a-z%]*)$/.exec(v.trim());
  return m ? [parseFloat(m[1]), m[2] || "px"] : [0, "px"];
}

export function getScale(el: HTMLElement): number {
  return num(el.dataset.scale, 1);
}

/** Aplica um fator de tamanho (1 = tamanho original da figura). */
export function setScale(el: HTMLElement, s: number, viewScale: number) {
  s = Math.max(0.1, Math.min(4, Math.round(s * 100) / 100));
  if (!el.dataset.w0) {
    el.dataset.w0 = el.style.width || `${Math.round(el.getBoundingClientRect().width / viewScale)}px`;
    el.dataset.h0 = el.style.height || "";
  }
  const [w, wu] = split(el.dataset.w0);
  el.style.width = `${+(w * s).toFixed(2)}${wu}`;
  if (el.dataset.h0) {
    const [h, hu] = split(el.dataset.h0);
    el.style.height = `${+(h * s).toFixed(2)}${hu}`;
  } else if (el.tagName === "IMG") {
    el.style.height = "auto";
  }
  el.style.maxWidth = "none";
  el.style.maxHeight = "none";
  el.dataset.scale = String(s);
}

export function getOffset(el: HTMLElement): [number, number] {
  return [num(el.dataset.tx), num(el.dataset.ty)];
}

export function setOffset(el: HTMLElement, x: number, y: number) {
  x = Math.round(x);
  y = Math.round(y);
  el.dataset.tx = String(x);
  el.dataset.ty = String(y);
  el.style.translate = x || y ? `${x}px ${y}px` : "";
}

export function resetFigure(el: HTMLElement, viewScale: number) {
  if (el.dataset.w0 !== undefined) setScale(el, 1, viewScale);
  setOffset(el, 0, 0);
  el.style.maxWidth = "";
  el.style.maxHeight = "";
}

// ---------------------------------------------------------------------------
// Texto

export function fontSizeOf(el: HTMLElement): number {
  return Math.round(parseFloat(getComputedStyle(el).fontSize) || 16);
}

export function changeFontSize(el: HTMLElement, delta: number) {
  const next = Math.max(8, Math.min(200, fontSizeOf(el) + delta));
  el.style.fontSize = `${next}px`;
}

/** Caixa de texto nova, posicionada livremente no slide. */
export function newTextBox(x: number, y: number): HTMLElement {
  const box = document.createElement("div");
  box.className = "tbox";
  box.dataset.added = "1";
  box.style.cssText = `position:absolute;left:${x}px;top:${y}px;z-index:30;min-width:60px;max-width:900px;font:600 32px/1.2 Poppins, Inter, sans-serif;color:#2b2118;`;
  box.textContent = "Novo texto";
  box.dataset.anim = "fade-up";
  return box;
}

export function newImage(src: string, x: number, y: number, width: number): HTMLElement {
  const img = document.createElement("img");
  img.src = src;
  img.alt = "";
  img.dataset.fig = "1";
  img.dataset.added = "1";
  img.dataset.anim = "fade-up";
  img.style.cssText = `position:absolute;left:${x}px;top:${y}px;width:${width}px;height:auto;z-index:25;border-radius:12px;`;
  return img;
}
