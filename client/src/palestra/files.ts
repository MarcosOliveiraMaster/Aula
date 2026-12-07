// Ler (importar) e gravar (exportar) apresentações.
import { playSlide } from "./motion";
import { notesToHtml } from "./notesFormat";
import { normalizeDeck, slideTitle, uid, type Deck, type Slide } from "./store";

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
        `<div class="pp-s" data-n="${i + 1}"${i ? " hidden" : ""}>${s.html}<aside class="pp-notes">${notesToHtml(s.notes)}</aside></div>`,
    )
    .join("\n");
  const titles = full.slides.map((s, i) => slideTitle(s.html) || `Slide ${i + 1}`);
  const segs = titles
    .map((t, i) => `<button class="pp-seg" data-i="${i}"><span class="pp-num">${i + 1}</span><span class="pp-sb"></span><span class="pp-tip"><b>${i + 1}.</b> ${esc(t)}</span></button>`)
    .join("");
  const BAR = 50;
  const html = `<!DOCTYPE html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(deck.title)}</title>
<style>${full.css}</style>
<style>
html,body{margin:0;height:100%;overflow:hidden;background:#0e0b09}
#pp-stage{position:fixed;left:50%;top:50%;width:${W}px;height:${H}px;transform-origin:center;overflow:hidden}
.pp-s{position:absolute;inset:0;width:${W}px;height:${H}px;overflow:hidden}
.pp-s[hidden]{display:none}
.pp-notes{display:none}
#pp-top{position:fixed;left:0;right:0;top:0;height:${BAR}px;display:none;gap:3px;padding:6px 12px 0;box-sizing:border-box;z-index:9;background:#0e0b09}
body.pp-showtop #pp-top{display:flex}
.pp-seg{position:relative;flex:1;min-width:0;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;gap:5px;padding:0 0 10px;border:0;background:none;color:#ffffff66;cursor:pointer;font:600 11px system-ui,sans-serif}
.pp-num{padding:3px 0;width:100%;max-width:30px;border-radius:6px}
.pp-sb{width:100%;height:5px;border-radius:3px;background:#ffffff1f;position:relative;overflow:hidden}
.pp-sb:after{content:"";position:absolute;inset:0;background:#ff6a00;transform:scaleX(0);transform-origin:left;transition:transform .45s cubic-bezier(.2,.8,.2,1)}
.pp-seg.done .pp-sb:after,.pp-seg.on .pp-sb:after{transform:scaleX(1)}
.pp-seg.done{color:#ffffffaa}.pp-seg.on{color:#fff}.pp-seg.on .pp-num{background:#ff6a00}
.pp-seg:hover .pp-num{background:#ffffff26;color:#fff}
.pp-tip{position:absolute;top:calc(100% - 4px);left:50%;transform:translateX(-50%);width:max-content;max-width:280px;padding:8px 11px;border-radius:10px;background:#fff;color:#241b14;font:500 13px/1.35 system-ui,sans-serif;text-align:left;box-shadow:0 10px 30px rgba(0,0,0,.35);opacity:0;pointer-events:none;transition:opacity .15s}
.pp-seg:first-child .pp-tip{left:0;transform:none}.pp-seg:last-child .pp-tip{left:auto;right:0;transform:none}
.pp-seg:hover .pp-tip{opacity:1}
#pp-note{position:fixed;left:16px;right:16px;bottom:24px;max-height:40vh;overflow:auto;padding:14px 18px;border-radius:14px;background:rgba(0,0,0,.82);color:#fff;font:16px/1.5 system-ui,sans-serif;z-index:10;display:none}
body.pp-shownotes #pp-note{display:block}
#pp-note ul,#pp-note ol{margin:4px 0;padding-left:24px}#pp-note p{margin:0}
@media print{@page{size:${W}px ${H}px;margin:0}html,body{height:auto;overflow:visible;background:#fff}#pp-stage{position:static;transform:none!important}.pp-s,.pp-s[hidden]{display:block;position:relative;break-after:page}#pp-top,#pp-note{display:none!important}}
</style></head>
<body><nav id="pp-top">${segs}</nav><div id="pp-stage">
${slides}
</div><div id="pp-note"></div>
<script>
var playSlide=(${playSlide.toString()});
(function(){
var S=[].slice.call(document.querySelectorAll('.pp-s')),B=[].slice.call(document.querySelectorAll('.pp-seg')),i=-1,stop=null,st=document.getElementById('pp-stage');
function fit(){var b=document.body.classList.contains('pp-showtop')?${BAR}:0,k=Math.min(innerWidth/${W},(innerHeight-b)/${H});st.style.top='calc(50% + '+b/2+'px)';st.style.transform='translate(-50%,-50%) scale('+k+')';}
function go(n){n=Math.max(0,Math.min(S.length-1,n));if(n===i)return;var dir=i<0?0:(n>i?1:-1);i=n;
if(stop){stop();stop=null;}
S.forEach(function(e,k){e.hidden=k!==i});
B.forEach(function(b,k){b.className='pp-seg'+(k<i?' done':k===i?' on':'')});
try{stop=playSlide(S[i],dir);}catch(err){}
var nt=S[i].querySelector('.pp-notes');document.getElementById('pp-note').innerHTML=nt?nt.innerHTML:'';
history.replaceState(null,'','#'+(i+1));}
addEventListener('resize',fit);
addEventListener('keydown',function(e){var k=e.key;
if(k==='ArrowRight'||k==='PageDown'||k===' '||k==='Enter'){go(i+1);e.preventDefault();}
else if(k==='ArrowLeft'||k==='PageUp'||k==='Backspace'){go(i-1);e.preventDefault();}
else if(k==='Home')go(0);else if(k==='End')go(S.length-1);
else if(k==='f'||k==='F'){document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen();}
else if(k==='n'||k==='N'){document.body.classList.toggle('pp-shownotes');}
else if(k==='t'||k==='T'){document.body.classList.toggle('pp-showtop');fit();}});
addEventListener('click',function(e){var t=e.target;if(t.closest&&t.closest('#pp-note'))return;
var b=t.closest&&t.closest('.pp-seg');if(b){go(+b.getAttribute('data-i'));return;}
go(e.clientX<innerWidth/3?i-1:i+1);});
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
