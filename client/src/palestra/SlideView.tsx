import { useLayoutEffect, useRef } from "react";
import type { Deck } from "./store";

// Cada slide é desenhado dentro de um Shadow DOM, com o CSS original da apresentação.
// Assim o visual dos slides não interfere na interface do sistema (e vice-versa).

const sheetCache = new Map<string, CSSStyleSheet>();
const fontsInjected = new Set<string>();

function hash(s: string): string {
  let h = 5381;
  for (let i = 0; i < s.length; i += 7) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36) + s.length;
}

const FONT_FACE = /@font-face\s*\{[^}]*\}/g;

/** O CSS das fontes precisa ficar no documento (o Shadow DOM não registra @font-face). */
function injectFonts(css: string) {
  const key = hash(css);
  if (fontsInjected.has(key)) return;
  fontsInjected.add(key);
  const fonts = css.match(FONT_FACE);
  if (!fonts) return;
  const style = document.createElement("style");
  style.dataset.palestraFonts = key;
  style.textContent = fonts.join("\n");
  document.head.appendChild(style);
}

/** Adapta o CSS da apresentação para o Shadow DOM: regras de html/body passam a valer para :host. */
export function scopedCss(css: string): string {
  return css
    .replace(FONT_FACE, "")
    .replace(/(^|[}\s])(html\s*,\s*body|body\s*,\s*html|html|body)\s*\{/g, "$1:host{");
}

export function deckSheet(deck: Pick<Deck, "css" | "width" | "height">): CSSStyleSheet {
  const key = hash(deck.css) + ":" + deck.width + "x" + deck.height;
  let sheet = sheetCache.get(key);
  if (!sheet) {
    injectFonts(deck.css);
    sheet = new CSSStyleSheet();
    sheet.replaceSync(
      scopedCss(deck.css) +
        `\n:host{display:block;position:relative;width:${deck.width}px;height:${deck.height}px;overflow:hidden;}`,
    );
    sheetCache.set(key, sheet);
  }
  return sheet;
}

let editSheet: CSSStyleSheet | null = null;
/** Estilos extras usados só no modo de edição. */
export function editorSheet(): CSSStyleSheet {
  if (!editSheet) {
    editSheet = new CSSStyleSheet();
    editSheet.replaceSync(`
      [contenteditable="true"] { cursor: text; outline: none; border-radius: 4px; }
      [contenteditable="true"]:hover { box-shadow: 0 0 0 2px rgba(43,124,255,.35); }
      [contenteditable="true"]:focus { box-shadow: 0 0 0 2px #2b7cff; }
      .char, .char * { pointer-events: auto; }
      .char, [data-fig] { cursor: move; }
      svg text { cursor: pointer; }
      .tbox:empty::before { content: "Digite aqui"; opacity: .4; }
    `);
  }
  return editSheet;
}

type Props = {
  deck: Pick<Deck, "css" | "width" | "height">;
  html: string;
  /** Largura em pixels na tela; a altura acompanha a proporção da apresentação. */
  width: number;
  editable?: boolean;
  className?: string;
  onRoot?: (root: ShadowRoot) => void;
};

export function SlideView({ deck, html, width, editable, className, onRoot }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const scale = width / deck.width;

  useLayoutEffect(() => {
    const el = host.current!;
    const root = el.shadowRoot ?? el.attachShadow({ mode: "open" });
    root.adoptedStyleSheets = editable ? [deckSheet(deck), editorSheet()] : [deckSheet(deck)];
  }, [deck.css, deck.width, deck.height, editable]);

  useLayoutEffect(() => {
    const root = host.current!.shadowRoot!;
    root.innerHTML = html;
    onRoot?.(root);
    // onRoot é chamado de propósito só quando o HTML muda.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [html]);

  return (
    <div className={"sv " + (className || "")} style={{ width, height: deck.height * scale }}>
      <div
        ref={host}
        style={{ width: deck.width, height: deck.height, transform: `scale(${scale})`, transformOrigin: "0 0" }}
      />
    </div>
  );
}
