// Ler (importar) e gravar (exportar) apresentações.
import { normalizeDeck, uid, type Deck, type Slide } from "./store";

// ---------------------------------------------------------------------------
// Utilidades

export function download(name: string, content: string, type = "text/html") {
  const url = URL.createObjectURL(new Blob([content], { type: type + ";charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export function fileName(title: string, ext: string) {
  const base = title
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^\w-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return (base || "apresentacao") + "." + ext;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function blobToDataUrl(b: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result as string);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(b);
  });
}

/** Troca endereços de imagens (src="...") por dados embutidos, para o arquivo funcionar sozinho. */
async function inlineImages(html: string, cache: Map<string, string>): Promise<string> {
  const srcs = new Set<string>();
  html.replace(/\ssrc="([^"]+)"/g, (_m, src: string) => {
    if (!src.startsWith("data:")) srcs.add(src);
    return "";
  });
  for (const src of Array.from(srcs)) {
    if (cache.has(src)) continue;
    try {
      const res = await fetch(new URL(src.replace(/&amp;/g, "&"), document.baseURI).href);
      cache.set(src, res.ok ? await blobToDataUrl(await res.blob()) : src);
    } catch {
      cache.set(src, src);
    }
  }
  return html.replace(/\ssrc="([^"]+)"/g, (m, src: string) => (cache.has(src) ? ` src="${cache.get(src)}"` : m));
}

async function inlineDeck(deck: Deck): Promise<Deck> {
  const cache = new Map<string, string>();
  const slides: Slide[] = [];
  for (const s of deck.slides) {
    slides.push({
      ...s,
      html: await inlineImages(s.html, cache),
      original: s.original ? await inlineImages(s.original, cache) : s.original,
    });
  }
  return { ...deck, slides };
}

// ---------------------------------------------------------------------------
// Exportar

/** Arquivo do projeto: abre de novo no sistema, com notas e originais. */
export async function exportJson(deck: Deck) {
  const full = await inlineDeck(deck);
  download(fileName(deck.title, "json"), JSON.stringify({ format: "palestra/1", ...full, source: undefined }), "application/json");
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Página HTML única, pronta para apresentar em qualquer navegador (sem o sistema). */
export async function exportHtml(deck: Deck) {
  const full = await inlineDeck(deck);
  const W = deck.width;
  const H = deck.height;
  const slides = full.slides
    .map(
      (s, i) =>
        `<div class="pp-s" data-n="${i + 1}"${i ? " hidden" : ""}>${s.html}<aside class="pp-notes">${esc(s.notes)}</aside></div>`,
    )
    .join("\n");
  const html = `<!DOCTYPE html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(deck.title)}</title>
<style>${full.css}</style>
<style>
html,body{margin:0;height:100%;overflow:hidden;background:#111}
#pp-stage{position:fixed;left:50%;top:50%;width:${W}px;height:${H}px;transform-origin:center;overflow:hidden}
.pp-s{position:absolute;inset:0;width:${W}px;height:${H}px;overflow:hidden}
.pp-s[hidden]{display:none}
.pp-notes{display:none}
#pp-bar{position:fixed;left:0;bottom:0;height:4px;background:#ff6a00;transition:width .2s;z-index:9}
#pp-count{position:fixed;right:18px;bottom:12px;font:600 12px system-ui,sans-serif;letter-spacing:.1em;color:#ffffff99;z-index:9}
#pp-note{position:fixed;left:16px;right:16px;bottom:24px;max-height:40vh;overflow:auto;padding:14px 18px;border-radius:14px;background:rgba(0,0,0,.82);color:#fff;font:16px/1.5 system-ui,sans-serif;white-space:pre-wrap;z-index:10;display:none}
body.pp-shownotes #pp-note{display:block}
@media print{@page{size:${W}px ${H}px;margin:0}html,body{height:auto;overflow:visible;background:#fff}#pp-stage{position:static;transform:none!important}.pp-s,.pp-s[hidden]{display:block;position:relative;break-after:page}#pp-bar,#pp-count,#pp-note{display:none!important}}
</style></head>
<body><div id="pp-stage">
${slides}
</div><div id="pp-bar"></div><div id="pp-count"></div><div id="pp-note"></div>
<script>
(function(){
var S=[].slice.call(document.querySelectorAll('.pp-s')),i=0,st=document.getElementById('pp-stage');
function fit(){var k=Math.min(innerWidth/${W},innerHeight/${H});st.style.transform='translate(-50%,-50%) scale('+k+')';}
function go(n){i=Math.max(0,Math.min(S.length-1,n));S.forEach(function(e,k){e.hidden=k!==i});
document.getElementById('pp-bar').style.width=((i+1)/S.length*100)+'%';
document.getElementById('pp-count').textContent=(i+1<10?'0':'')+(i+1)+' / '+(S.length<10?'0':'')+S.length;
var nt=S[i].querySelector('.pp-notes');document.getElementById('pp-note').textContent=nt?nt.textContent:'';
history.replaceState(null,'','#'+(i+1));}
addEventListener('resize',fit);
addEventListener('keydown',function(e){var k=e.key;
if(k==='ArrowRight'||k==='PageDown'||k===' '||k==='Enter'){go(i+1);e.preventDefault();}
else if(k==='ArrowLeft'||k==='PageUp'||k==='Backspace'){go(i-1);e.preventDefault();}
else if(k==='Home')go(0);else if(k==='End')go(S.length-1);
else if(k==='f'||k==='F'){document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen();}
else if(k==='n'||k==='N'){document.body.classList.toggle('pp-shownotes');}});
addEventListener('click',function(e){if(e.target.closest&&e.target.closest('#pp-note'))return;go(e.clientX<innerWidth/3?i-1:i+1);});
fit();go((parseInt(location.hash.slice(1))||1)-1);
})();
</script>
</body></html>`;
  download(fileName(deck.title, "html"), html);
}

// ---------------------------------------------------------------------------
// Importar ("ler")

/** Limpa estilos de animação que ficam presos no HTML capturado. */
export function cleanCaptured(html: string): string {
  return html
    .replace(/ style="opacity: 1; transform: none;"/g, "")
    .replace(/ style="opacity: 1;"/g, "")
    .replace(/opacity: 1; transform: none;\s*/g, "")
    .replace(/(style="[^"]*?)transform: none;\s*/g, "$1")
    .replace(/ inert=""/g, "")
    .replace(/<span class="caret"><\/span>/g, "")
    .replace(/ style=""/g, "");
}

const SLIDE_SEL = "section.slide, .slide, section, [data-slide]";

export type ImportProgress = (msg: string) => void;

/** Lê um arquivo .json (projeto do sistema) ou .html (apresentação pronta). */
export async function importFile(file: File, mount: HTMLElement, progress: ImportProgress): Promise<Deck> {
  const text = await file.text();
  const title = file.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ");
  if (/\.json$/i.test(file.name) || text.trimStart().startsWith("{")) {
    const data = JSON.parse(text);
    if (!Array.isArray(data.slides)) throw new Error("Este arquivo .json não é uma apresentação do sistema.");
    return normalizeDeck({ ...data, id: uid("p-"), source: undefined });
  }
  return readHtml(text, title, mount, progress);
}

function collectCss(doc: Document): string {
  const parts: string[] = [];
  for (const sheet of Array.from(doc.styleSheets)) {
    const owner = sheet.ownerNode as HTMLElement | null;
    if (owner?.tagName === "STYLE") {
      parts.push(owner.textContent || "");
      continue;
    }
    try {
      parts.push(Array.from(sheet.cssRules, (r) => r.cssText).join("\n"));
    } catch {
      /* folha de estilos externa sem acesso: ignorada */
    }
  }
  return parts.join("\n");
}

function measure(el: Element | null): { width: number; height: number } {
  const h = el as HTMLElement | null;
  const width = h?.offsetWidth || 1280;
  const height = h?.offsetHeight || 720;
  return width > 200 && height > 120 ? { width, height } : { width: 1280, height: 720 };
}

async function readHtml(text: string, title: string, mount: HTMLElement, progress: ImportProgress): Promise<Deck> {
  const parsedTitle = new DOMParser().parseFromString(text, "text/html").title.trim();
  if (parsedTitle) title = parsedTitle;

  progress("Abrindo a apresentação…");
  const frame = document.createElement("iframe");
  frame.setAttribute("sandbox", "allow-scripts allow-same-origin");
  frame.style.cssText = "width:1280px;height:720px;border:0;transform:scale(.3);transform-origin:0 0;background:#fff";
  mount.innerHTML = "";
  mount.appendChild(frame);
  await new Promise<void>((resolve) => {
    frame.onload = () => resolve();
    frame.srcdoc = text;
  });
  await sleep(1800);
  const win = frame.contentWindow!;
  const doc = frame.contentDocument!;

  const css = collectCss(doc);
  let found = Array.from(doc.querySelectorAll(SLIDE_SEL)).filter((el) => !el.parentElement?.closest(SLIDE_SEL));
  const slides: string[] = [];
  let size = measure(found[0] || null);

  if (found.length > 1) {
    // Todos os slides já estão na página.
    progress(`Encontrei ${found.length} slides.`);
    slides.push(...found.map((el) => cleanCaptured(el.outerHTML)));
  } else if (found.length === 1) {
    // Apresentação que mostra um slide por vez: avança com a seta e copia cada um.
    const capture = () => {
      const el = doc.querySelector(SLIDE_SEL);
      return el ? cleanCaptured(el.outerHTML) : "";
    };
    const press = () => {
      const target = (doc.activeElement && doc.activeElement !== doc.body ? doc.activeElement : null) ||
        doc.querySelector("[tabindex]") || doc.body;
      const Ev = (win as unknown as typeof window).KeyboardEvent;
      for (const type of ["keydown", "keyup"]) {
        target.dispatchEvent(new Ev(type, { key: "ArrowRight", code: "ArrowRight", keyCode: 39, which: 39, bubbles: true } as KeyboardEventInit));
      }
    };
    const clickNext = () => {
      const btn = doc.querySelector<HTMLElement>(
        '.nav.r, .next, button.next, [aria-label*="próx" i], [aria-label*="next" i], [title*="próx" i]',
      );
      btn?.click();
      return !!btn;
    };
    /** Espera as animações do slide terminarem (o HTML para de mudar). */
    const settle = async () => {
      let prev = capture();
      let stable = 0;
      for (let t = 0; t < 7000 && stable < 2; t += 350) {
        await sleep(350);
        const now = capture();
        stable = now === prev ? stable + 1 : 0;
        prev = now;
      }
      return prev;
    };
    const heading = (html: string) => {
      const d = new DOMParser().parseFromString(html, "text/html");
      return (d.querySelector("h1, h2, h3")?.textContent || d.body.textContent || "").replace(/\s+/g, " ").trim().slice(0, 120);
    };
    let last = "";
    for (let k = 0; k < 300; k++) {
      await sleep(k === 0 ? 300 : 700);
      let html = await settle();
      if (html === last) {
        if (!clickNext()) break;
        await sleep(700);
        html = await settle();
        if (html === last) break;
      }
      if (slides.length > 1 && html === slides[0]) break; // voltou ao início
      // Mesmo slide capturado duas vezes (transição): fica a versão mais recente.
      if (slides.length && heading(html) && heading(html) === heading(slides[slides.length - 1])) slides[slides.length - 1] = html;
      else slides.push(html);
      last = html;
      progress(`Lendo slide ${slides.length}…`);
      press();
    }
    size = measure(doc.querySelector(SLIDE_SEL));
  } else {
    progress("Não encontrei slides separados: a página inteira vira um slide.");
    slides.push(cleanCaptured(doc.body.innerHTML));
    size = { width: 1280, height: 720 };
  }

  mount.innerHTML = "";
  if (!slides.length) throw new Error("Não consegui ler nenhum slide deste arquivo.");
  return normalizeDeck({
    title,
    css,
    width: size.width,
    height: size.height,
    slides: slides.map((html) => ({ html })),
  });
}

// ---------------------------------------------------------------------------
// Modelos de slide novo

export function blankSlideHtml(): string {
  return `<section class="slide"><div class="bg"><div class="blob b1"></div><div class="blob b2"></div><div class="blob b3"></div></div><div class="content"><div class="full"><div class="kick">Nova seção</div><h2>Título do slide</h2><p class="lead">Escreva aqui o texto do slide.</p></div></div></section>`;
}
