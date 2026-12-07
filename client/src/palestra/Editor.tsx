import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Copy,
  Download,
  FileJson,
  ImagePlus,
  Minus,
  MonitorPlay,
  Play,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  Type,
  Undo2,
  Link2,
  Maximize2,
  Volume2,
  VolumeX,
  PanelBottom,
  PanelRight,
} from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  MOCKUP,
  changeFontSize,
  clearMedia,
  embedUrl,
  mediaOf,
  setMedia,
  type MediaKind,
  fontSizeOf,
  getOffset,
  getScale,
  markEditable,
  newImage,
  newTextBox,
  resetFigure,
  resolveFigure,
  serialize,
  setOffset,
  setScale,
  slideRoot,
} from "./editing";
import { blankSlideHtml, exportHtml, exportJson } from "./files";
import { ImagePicker, type GalleryImage } from "./Gallery";
import { useNotesLayout } from "./notesLayout";
import { NotesEditor } from "./NotesEditor";
import { notesText } from "./notesFormat";
import { navigate } from "./router";
import { SlideView } from "./SlideView";
import { deckChannel, getDeck, loadDeck, saveDeck, uid, type Deck } from "./store";

type Sel = { kind: "fig" | "text" | "box" | "media"; el: HTMLElement };
type Box = { left: number; top: number; width: number; height: number };

export default function Editor({ id, start }: { id: string; start: number }) {
  const [deck, setDeck] = useState<Deck | null>(null);
  const [missing, setMissing] = useState(false);
  const [cur, setCur] = useState(start);
  const [canvasHtml, setCanvasHtml] = useState("");
  const [canvasVersion, setCanvasVersion] = useState(0);
  const [sel, setSel] = useState<Sel | null>(null);
  const [box, setBox] = useState<Box | null>(null);
  const [tick, setTick] = useState(0); // força atualizar a barra de ferramentas
  const [status, setStatus] = useState<"saved" | "dirty" | "saving">("saved");
  const [canvasW, setCanvasW] = useState(900);
  const [picker, setPicker] = useState<null | "add" | "swap" | "media">(null);
  const notes = useNotesLayout("editor", { pos: "bottom", w: 380, h: 150 });

  const deckRef = useRef<Deck | null>(null);
  const curRef = useRef(cur);
  const rootRef = useRef<ShadowRoot | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const areaRef = useRef<HTMLDivElement>(null);
  const saveTimer = useRef<number>(0);
  const commitTimer = useRef<number>(0);
  const selRef = useRef<Sel | null>(null);
  selRef.current = sel;
  curRef.current = cur;

  const viewScale = deck ? canvasW / deck.width : 1;
  const viewScaleRef = useRef(viewScale);
  viewScaleRef.current = viewScale;

  // ---------------------------------------------------------------- carregar
  useEffect(() => {
    loadDeck(id).then((d) => {
      if (!d) return setMissing(true);
      deckRef.current = d;
      setDeck(d);
      const n = Math.min(Math.max(0, start), d.slides.length - 1);
      setCur(n);
      setCanvasHtml(d.slides[n].html);
    });
  }, [id]);

  // ---------------------------------------------------------------- salvar
  const persist = useCallback(async () => {
    window.clearTimeout(saveTimer.current);
    const d = deckRef.current;
    if (!d) return;
    setStatus("saving");
    const saved = await saveDeck(d, "editor");
    if (deckRef.current === d) deckRef.current = saved;
    setStatus("saved");
  }, []);

  const update = useCallback(
    (fn: (d: Deck) => Deck, delay = 700) => {
      const next = fn(deckRef.current!);
      deckRef.current = next;
      setDeck(next);
      setStatus("dirty");
      window.clearTimeout(saveTimer.current);
      saveTimer.current = window.setTimeout(persist, delay);
    },
    [persist],
  );

  /** Copia o HTML do slide que está na tela para os dados da apresentação. */
  const commit = useCallback(() => {
    window.clearTimeout(commitTimer.current);
    const root = rootRef.current;
    if (!root || !deckRef.current) return;
    const html = serialize(root);
    const n = curRef.current;
    if (deckRef.current.slides[n]?.html === html) return;
    update((d) => ({ ...d, slides: d.slides.map((s, i) => (i === n ? { ...s, html } : s)) }));
  }, [update]);

  const commitSoon = useCallback(() => {
    setStatus("dirty");
    window.clearTimeout(commitTimer.current);
    commitTimer.current = window.setTimeout(commit, 350);
  }, [commit]);

  const flush = useCallback(async () => {
    commit();
    await persist();
  }, [commit, persist]);

  // Salva ao sair da página.
  useEffect(() => {
    const before = (e: BeforeUnloadEvent) => {
      commit();
      if (deckRef.current) saveDeck(deckRef.current, "editor");
      if (status !== "saved") e.preventDefault();
    };
    window.addEventListener("beforeunload", before);
    return () => window.removeEventListener("beforeunload", before);
  }, [commit, status]);

  // Notas editadas no modo apresentador chegam por aqui.
  useEffect(() => {
    const ch = deckChannel(id);
    ch.onmessage = async (e) => {
      if (e.data?.type !== "deck-saved" || e.data.from === "editor") return;
      const d = await getDeck(id);
      if (!d || !deckRef.current) return;
      const merged = {
        ...deckRef.current,
        slides: deckRef.current.slides.map((s) => {
          const o = d.slides.find((x) => x.id === s.id);
          return o ? { ...s, notes: o.notes } : s;
        }),
      };
      deckRef.current = merged;
      setDeck(merged);
    };
    return () => ch.close();
  }, [id]);

  // ---------------------------------------------------------------- tamanho do palco
  useLayoutEffect(() => {
    const area = areaRef.current;
    if (!area || !deck) return;
    const ro = new ResizeObserver(() => {
      const r = area.getBoundingClientRect();
      const w = Math.max(320, Math.min(r.width - 44, (r.height - 44) * (deck.width / deck.height)));
      setCanvasW(Math.floor(w));
    });
    ro.observe(area);
    return () => ro.disconnect();
  }, [deck?.width, deck?.height, !!deck]);

  // ---------------------------------------------------------------- seleção e moldura
  const refreshBox = useCallback(() => {
    const s = selRef.current;
    const wrap = wrapRef.current;
    if (!s || !wrap || !s.el.isConnected) {
      setBox(null);
      return;
    }
    const a = wrap.getBoundingClientRect();
    const r = s.el.getBoundingClientRect();
    setBox({ left: r.left - a.left, top: r.top - a.top, width: r.width, height: r.height });
  }, []);

  useLayoutEffect(refreshBox, [sel, canvasW, refreshBox]);

  const select = useCallback((s: Sel | null) => {
    selRef.current = s;
    setSel(s);
  }, []);

  // ---------------------------------------------------------------- trocar de slide
  const goTo = useCallback(
    (n: number) => {
      commit();
      const d = deckRef.current!;
      n = Math.max(0, Math.min(d.slides.length - 1, n));
      select(null);
      setCur(n);
      curRef.current = n;
      setCanvasHtml(d.slides[n].html);
      setCanvasVersion((v) => v + 1);
      history.replaceState(null, "", `#/editar/${id}/${n + 1}`);
    },
    [commit, id, select],
  );

  // ---------------------------------------------------------------- preparar o slide para edição
  const onRoot = useCallback(
    (root: ShadowRoot) => {
      rootRef.current = root;
      markEditable(root);

      root.addEventListener("input", () => {
        commitSoon();
        requestAnimationFrame(refreshBox);
      });

      root.addEventListener("focusin", (e) => {
        const t = (e.composedPath()[0] as HTMLElement).closest?.<HTMLElement>("[contenteditable='true']");
        if (t && selRef.current?.el !== t) select({ kind: t.classList.contains("tbox") ? "box" : "text", el: t });
      });

      root.addEventListener("pointerdown", (ev) => {
        const e = ev as PointerEvent;
        const target = e.composedPath()[0] as Element;
        if (!(target instanceof Element)) return;
        const screen = target.closest<HTMLElement>(MOCKUP);
        if (screen) {
          e.preventDefault();
          (document.activeElement as HTMLElement | null)?.blur?.();
          select({ kind: "media", el: screen });
          return;
        }
        const fig = resolveFigure(target);
        if (fig) {
          e.preventDefault();
          (document.activeElement as HTMLElement | null)?.blur?.();
          select({ kind: "fig", el: fig });
          startDrag(e, fig, "move");
          return;
        }
        const editable = target.closest<HTMLElement>("[contenteditable='true']");
        if (editable) {
          select({ kind: editable.classList.contains("tbox") ? "box" : "text", el: editable });
          return;
        }
        select(null);
      });

      // Textos dentro de gráficos (SVG): duplo clique para editar.
      root.addEventListener("dblclick", (ev) => {
        const t = (ev.composedPath()[0] as Element).closest?.("text, tspan");
        if (!t) return;
        const value = prompt("Editar texto do gráfico:", t.textContent || "");
        if (value !== null) {
          t.textContent = value;
          commitSoon();
        }
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [commitSoon, refreshBox, select],
  );

  // ---------------------------------------------------------------- arrastar (mover / redimensionar)
  const startDrag = (e: PointerEvent | React.PointerEvent, el: HTMLElement, mode: "move" | "resize", dir = 1) => {
    const x0 = e.clientX;
    const y0 = e.clientY;
    const [tx, ty] = getOffset(el);
    const s0 = getScale(el);
    const w0 = el.getBoundingClientRect().width;
    const isBox = el.classList.contains("tbox");
    const bw0 = isBox ? el.getBoundingClientRect().width / viewScaleRef.current : 0;
    let moved = false;
    const move = (m: PointerEvent) => {
      const dx = m.clientX - x0;
      const dy = m.clientY - y0;
      if (!moved && Math.abs(dx) + Math.abs(dy) < 3) return;
      moved = true;
      const k = viewScaleRef.current;
      if (mode === "move") setOffset(el, tx + dx / k, ty + dy / k);
      else if (isBox) el.style.width = `${Math.max(40, Math.round(bw0 + (dir * dx) / k))}px`;
      else setScale(el, (s0 * (w0 + dir * dx)) / w0, k);
      refreshBox();
      setTick((t) => t + 1);
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      if (moved) commitSoon();
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  // ---------------------------------------------------------------- ações
  const act = (fn: () => void) => {
    fn();
    refreshBox();
    setTick((t) => t + 1);
    commitSoon();
  };

  const addText = () => {
    const root = rootRef.current;
    if (!root || !deck) return;
    const b = newTextBox(Math.round(deck.width * 0.1), Math.round(deck.height * 0.12));
    slideRoot(root).appendChild(b);
    b.setAttribute("contenteditable", "true");
    b.setAttribute("spellcheck", "false");
    select({ kind: "box", el: b });
    b.focus();
    const range = document.createRange();
    range.selectNodeContents(b);
    const s = window.getSelection();
    s?.removeAllRanges();
    s?.addRange(range);
    commitSoon();
  };

  const readFile = (file: File, then: (url: string) => void) => {
    const reader = new FileReader();
    reader.onload = () => then(reader.result as string);
    reader.readAsDataURL(file);
  };

  /** Põe uma imagem nova no slide; w/h (se conhecidos) definem a proporção. */
  const addImage = (src: string, w?: number, h?: number) => {
    const root = rootRef.current;
    if (!root || !deck) return;
    // Figuras em pé (personagens) entram pela altura; as demais pela largura.
    const width = w && h && h > w ? Math.round((deck.height * 0.6 * w) / h) : Math.round(deck.width * 0.3);
    const img = newImage(src, Math.round(deck.width * 0.35), Math.round(deck.height * 0.2), width);
    slideRoot(root).appendChild(img);
    img.onload = () => {
      select({ kind: "fig", el: img });
      commitSoon();
    };
  };

  /** Troca a imagem de uma figura, mantendo a altura e ajustando a proporção à nova imagem. */
  const swapFigure = (fig: HTMLElement, src: string) => {
    const img = (fig.tagName === "IMG" ? fig : fig.querySelector("img")) as HTMLImageElement | null;
    if (!img) return;
    const probe = new Image();
    probe.onload = () =>
      act(() => {
        img.setAttribute("src", src);
        const ar = probe.naturalWidth / probe.naturalHeight;
        if (!ar || !isFinite(ar)) return;
        if (fig !== img && fig.style.aspectRatio) {
          const h = fig.getBoundingClientRect().height / viewScale;
          fig.style.aspectRatio = `${+ar.toFixed(3)} / 1`;
          fig.style.width = `${+(h * ar).toFixed(2)}px`;
          delete fig.dataset.w0; // a escala passa a partir do novo tamanho
          delete fig.dataset.h0;
          delete fig.dataset.scale;
        } else if (img.style.height && img.style.height !== "auto") {
          img.style.height = "auto";
        }
      });
    probe.src = src;
  };

  const pick = (g: GalleryImage) => {
    const mode = picker;
    setPicker(null);
    const s = selRef.current;
    if (mode === "add") addImage(g.src, g.w, g.h);
    else if (mode === "swap" && s?.kind === "fig") swapFigure(s.el, g.src);
    else if (mode === "media" && s?.kind === "media") act(() => setMedia(s.el, "image", g.src));
  };
  const pickFile = (file: File) => {
    const mode = picker;
    setPicker(null);
    const s = selRef.current;
    if (mode === "add") readFile(file, (u) => addImage(u));
    else if (mode === "swap" && s?.kind === "fig") readFile(file, (u) => swapFigure(s.el, u));
    else if (mode === "media") mediaFile(file);
  };

  // ---------------------------------------------------------------- mídia nos mockups
  const mediaFile = (file: File) => {
    const s = selRef.current;
    if (!s || s.kind !== "media") return;
    const kind: MediaKind = file.type.startsWith("video/") ? "video" : "image";
    if (kind === "video" && file.size > 40 * 1024 * 1024 && !confirm(
      `Este vídeo tem ${Math.round(file.size / 1048576)} MB. Ele fica guardado dentro da apresentação e deixa o arquivo pesado. Continuar? (Dica: um link do YouTube ou Vimeo não pesa nada.)`,
    )) return;
    const reader = new FileReader();
    reader.onload = () => act(() => setMedia(s.el, kind, reader.result as string));
    reader.readAsDataURL(file);
  };
  const mediaLink = () => {
    const s = selRef.current;
    if (!s || s.kind !== "media") return;
    const url = prompt("Cole o link do vídeo (YouTube, Vimeo ou arquivo .mp4) ou da imagem:")?.trim();
    if (!url) return;
    const embed = embedUrl(url);
    if (embed) act(() => setMedia(s.el, "embed", embed));
    else if (/\.(mp4|webm|ogg|mov)(\?|#|$)/i.test(url)) act(() => setMedia(s.el, "video", url));
    else act(() => setMedia(s.el, "image", url));
  };

  const removeSel = () => {
    const s = selRef.current;
    if (!s) return;
    if (!s.el.dataset.added && !confirm("Remover este elemento do slide?")) return;
    s.el.remove();
    select(null);
    commitSoon();
  };

  const slideOps = {
    add: () => {
      commit();
      const n = curRef.current + 1;
      const html = blankSlideHtml();
      update((d) => {
        const slides = [...d.slides];
        slides.splice(n, 0, { id: uid("s-"), html, notes: "", original: html });
        return { ...d, slides };
      }, 0);
      setTimeout(() => goTo(n));
    },
    duplicate: () => {
      commit();
      const n = curRef.current;
      update((d) => {
        const slides = [...d.slides];
        slides.splice(n + 1, 0, { ...slides[n], id: uid("s-") });
        return { ...d, slides };
      }, 0);
      setTimeout(() => goTo(n + 1));
    },
    remove: () => {
      const d = deckRef.current!;
      if (d.slides.length < 2) return alert("A apresentação precisa ter pelo menos um slide.");
      if (!confirm(`Excluir o slide ${curRef.current + 1}?`)) return;
      const n = curRef.current;
      update((dd) => ({ ...dd, slides: dd.slides.filter((_, i) => i !== n) }), 0);
      setTimeout(() => goTo(Math.min(n, d.slides.length - 2)));
    },
    move: (dir: -1 | 1) => {
      commit();
      const n = curRef.current;
      const m = n + dir;
      if (m < 0 || m >= deckRef.current!.slides.length) return;
      update((d) => {
        const slides = [...d.slides];
        [slides[n], slides[m]] = [slides[m], slides[n]];
        return { ...d, slides };
      }, 0);
      setTimeout(() => goTo(m));
    },
    revert: () => {
      const s = deckRef.current!.slides[curRef.current];
      if (!s.original || s.original === s.html) return alert("Este slide não tem alterações.");
      if (!confirm("Desfazer todas as alterações deste slide (textos e figuras)?")) return;
      const n = curRef.current;
      update((d) => ({ ...d, slides: d.slides.map((x, i) => (i === n ? { ...x, html: x.original! } : x)) }), 0);
      select(null);
      setCanvasHtml(s.original);
      setCanvasVersion((v) => v + 1);
    },
  };

  // ---------------------------------------------------------------- teclado
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        flush();
        return;
      }
      const inField = (() => {
        const a = document.activeElement as HTMLElement | null;
        if (a?.shadowRoot?.activeElement) return true; // editando texto do slide
        return !!a && (a.tagName === "INPUT" || a.tagName === "TEXTAREA" || a.isContentEditable);
      })();
      if (inField) {
        if (e.key === "Escape") (document.activeElement as HTMLElement)?.blur();
        return;
      }
      const s = selRef.current;
      if (s?.kind === "fig" || (s?.kind === "box" && e.altKey)) {
        const step = e.shiftKey ? 10 : 1;
        const d: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
        if (d[e.key]) {
          e.preventDefault();
          const [x, y] = getOffset(s.el);
          act(() => setOffset(s.el, x + d[e.key][0], y + d[e.key][1]));
          return;
        }
        if (e.key === "Delete" || e.key === "Backspace") {
          e.preventDefault();
          removeSel();
          return;
        }
      }
      if (e.key === "Escape") select(null);
      else if (e.key === "PageDown") goTo(curRef.current + 1);
      else if (e.key === "PageUp") goTo(curRef.current - 1);
      else if (e.key === "F5") {
        e.preventDefault();
        present();
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });

  const present = async () => {
    await flush();
    navigate(`#/apresentar/${id}/${curRef.current + 1}`);
  };
  const presenter = async () => {
    await flush();
    window.open(`#/apresentador/${id}/${curRef.current + 1}`, `apresentador-${id}`);
  };

  // ---------------------------------------------------------------- tela
  if (missing)
    return (
      <div className="pl-empty">
        <p>Apresentação não encontrada.</p>
        <button className="pl-btn" onClick={() => navigate("#/")}>Voltar à biblioteca</button>
      </div>
    );
  if (!deck) return <div className="pl-empty">Carregando…</div>;

  const slide = deck.slides[cur];
  const thumbW = 168;
  const figScale = sel?.kind === "fig" ? getScale(sel.el) : 1;
  void tick;

  return (
    <div className="pl-editor">
      {picker && (
        <ImagePicker
          title={picker === "add" ? "Pôr imagem no slide" : picker === "swap" ? "Trocar a imagem" : "Imagem ou vídeo na tela do mockup"}
          accept={picker === "media" ? "image/*,video/*" : "image/*"}
          onPick={pick}
          onFile={pickFile}
          onClose={() => setPicker(null)}
        />
      )}
      <header className="pl-top">
        <button className="pl-icon" title="Voltar à biblioteca" onClick={async () => { await flush(); navigate("#/"); }}>
          <ArrowLeft size={18} />
        </button>
        <input
          className="pl-title"
          value={deck.title}
          onChange={(e) => update((d) => ({ ...d, title: e.target.value }))}
          aria-label="Título da apresentação"
        />
        <span className={"pl-status " + status}>
          {status === "saved" ? "Tudo salvo" : status === "saving" ? "Salvando…" : "Alterações não salvas"}
        </span>
        <div className="pl-spacer" />
        <button className="pl-btn" onClick={flush} title="Salvar (Ctrl+S)"><Save size={16} /> Salvar</button>
        <button className="pl-btn" onClick={() => flush().then(() => exportHtml(deckRef.current!))} title="Baixar uma página HTML pronta para apresentar">
          <Download size={16} /> HTML
        </button>
        <button className="pl-btn" onClick={() => flush().then(() => exportJson(deckRef.current!))} title="Baixar o arquivo do projeto (.json), com notas">
          <FileJson size={16} /> Projeto
        </button>
        <button className="pl-btn" onClick={presenter} title="Abrir o modo apresentador (notas, próximo slide e cronômetro)">
          <MonitorPlay size={16} /> Apresentador
        </button>
        <button className="pl-btn primary" onClick={present} title="Apresentar a partir deste slide (F5)">
          <Play size={16} /> Apresentar
        </button>
      </header>

      <div className="pl-body">
        <aside className="pl-thumbs">
          {deck.slides.map((s, i) => (
            <button key={s.id} className={"pl-thumb" + (i === cur ? " on" : "")} onClick={() => goTo(i)}>
              <span className="pl-num">{i + 1}</span>
              <SlideView deck={deck} html={s.html} width={thumbW} />
              {notesText(s.notes).trim() && <span className="pl-hasnote" title="Tem notas do apresentador">✎</span>}
            </button>
          ))}
          <button className="pl-addslide" onClick={slideOps.add}><Plus size={16} /> Novo slide</button>
        </aside>

        <main className="pl-main">
          <div className="pl-tools">
            <div className="pl-group">
              <span className="pl-label">Slide {cur + 1} de {deck.slides.length}</span>
              <button className="pl-icon" title="Novo slide depois deste" onClick={slideOps.add}><Plus size={16} /></button>
              <button className="pl-icon" title="Duplicar slide" onClick={slideOps.duplicate}><Copy size={16} /></button>
              <button className="pl-icon" title="Mover para cima" onClick={() => slideOps.move(-1)}><ArrowUp size={16} /></button>
              <button className="pl-icon" title="Mover para baixo" onClick={() => slideOps.move(1)}><ArrowDown size={16} /></button>
              <button className="pl-icon" title="Desfazer alterações deste slide" onClick={slideOps.revert}><Undo2 size={16} /></button>
              <button className="pl-icon danger" title="Excluir slide" onClick={slideOps.remove}><Trash2 size={16} /></button>
            </div>
            <div className="pl-group">
              <button className="pl-btn" onClick={addText}><Type size={16} /> Texto</button>
              <button className="pl-btn" onClick={() => setPicker("add")} title="Pôr uma imagem no slide (sugestões ou do computador)"><ImagePlus size={16} /> Imagem</button>
            </div>

            {sel?.kind === "fig" && (
              <div className="pl-group sel">
                <span className="pl-label">Figura</span>
                <button className="pl-icon" title="Diminuir 10%" onClick={() => act(() => setScale(sel.el, figScale - 0.1, viewScale))}><Minus size={16} /></button>
                <input
                  type="range"
                  min={10}
                  max={300}
                  value={Math.round(figScale * 100)}
                  onChange={(e) => act(() => setScale(sel.el, +e.target.value / 100, viewScale))}
                  aria-label="Tamanho da figura"
                />
                <button className="pl-icon" title="Aumentar 10%" onClick={() => act(() => setScale(sel.el, figScale + 0.1, viewScale))}><Plus size={16} /></button>
                <span className="pl-val">{Math.round(figScale * 100)}%</span>
                <button className="pl-icon" title="Tamanho e posição originais" onClick={() => act(() => resetFigure(sel.el, viewScale))}><RotateCcw size={16} /></button>
                {sel.el.querySelector("img") || sel.el.tagName === "IMG" ? (
                  <button className="pl-icon" title="Trocar a imagem" onClick={() => setPicker("swap")}><ImagePlus size={16} /></button>
                ) : null}
                <button className="pl-icon danger" title="Remover figura" onClick={removeSel}><Trash2 size={16} /></button>
              </div>
            )}

            {sel?.kind === "media" && (() => {
              const m = mediaOf(sel.el);
              const isVideo = m?.tagName === "VIDEO";
              return (
                <div className="pl-group sel">
                  <span className="pl-label">Tela do mockup</span>
                  <button className="pl-btn" onClick={() => setPicker("media")} title="Escolher uma imagem sugerida, ou imagem/vídeo do computador">
                    <ImagePlus size={16} /> Imagem ou vídeo
                  </button>
                  <button className="pl-btn" onClick={mediaLink} title="Usar um link (YouTube, Vimeo, .mp4 ou imagem)">
                    <Link2 size={16} /> Link
                  </button>
                  {m && m.tagName !== "IFRAME" && (
                    <button
                      className={"pl-icon" + (m.style.objectFit === "contain" ? " on" : "")}
                      title={m.style.objectFit === "contain" ? "Preencher a tela (corta as bordas)" : "Mostrar inteiro (sem cortar)"}
                      onClick={() => act(() => { m.style.objectFit = m.style.objectFit === "contain" ? "cover" : "contain"; m.style.background = m.style.objectFit === "contain" ? "#000" : ""; })}
                    >
                      <Maximize2 size={16} />
                    </button>
                  )}
                  {isVideo && (
                    <button
                      className={"pl-icon" + (m!.hasAttribute("muted") ? "" : " on")}
                      title={m!.hasAttribute("muted") ? "Vídeo sem som: clique para tocar com som" : "Vídeo com som: clique para silenciar"}
                      onClick={() => act(() => {
                        const v = m as HTMLVideoElement;
                        if (v.hasAttribute("muted")) { v.removeAttribute("muted"); v.muted = false; } else { v.setAttribute("muted", ""); v.muted = true; }
                      })}
                    >
                      {m!.hasAttribute("muted") ? <VolumeX size={16} /> : <Volume2 size={16} />}
                    </button>
                  )}
                  {m && (
                    <button className="pl-icon danger" title="Tirar a mídia (volta o marcador)" onClick={() => act(() => clearMedia(sel.el))}><Trash2 size={16} /></button>
                  )}
                </div>
              );
            })()}

            {(sel?.kind === "text" || sel?.kind === "box") && (
              <div className="pl-group sel" onPointerDown={(e) => e.preventDefault()}>
                <span className="pl-label">Texto</span>
                <button className="pl-icon" title="Diminuir letra" onClick={() => act(() => changeFontSize(sel.el, -2))}><Minus size={16} /></button>
                <span className="pl-val">{fontSizeOf(sel.el)} px</span>
                <button className="pl-icon" title="Aumentar letra" onClick={() => act(() => changeFontSize(sel.el, 2))}><Plus size={16} /></button>
                <button
                  className={"pl-icon" + (+getComputedStyle(sel.el).fontWeight >= 600 ? " on" : "")}
                  title="Negrito"
                  onClick={() => act(() => { sel.el.style.fontWeight = +getComputedStyle(sel.el).fontWeight >= 600 ? "400" : "700"; })}
                >
                  <b>B</b>
                </button>
                <label className="pl-color" title="Cor do texto">
                  <input type="color" value={rgbToHex(getComputedStyle(sel.el).color)} onChange={(e) => act(() => { sel.el.style.color = e.target.value; })} />
                </label>
                <button
                  className="pl-icon"
                  title="Tamanho, cor e peso originais"
                  onClick={() => act(() => { sel.el.style.fontSize = ""; sel.el.style.lineHeight = ""; sel.el.style.fontWeight = ""; sel.el.style.color = ""; })}
                >
                  <RotateCcw size={16} />
                </button>
                {sel.kind === "box" && (
                  <button className="pl-icon danger" title="Remover caixa de texto" onClick={removeSel}><Trash2 size={16} /></button>
                )}
              </div>
            )}
          </div>

          <div className={"pl-work " + notes.pos}>
          <div className="pl-area" ref={areaRef}>
            <div className="pl-canvas" ref={wrapRef} style={{ width: canvasW }}>
              <SlideView
                key={slide.id + ":" + canvasVersion}
                deck={deck}
                html={canvasHtml}
                width={canvasW}
                editable
                onRoot={onRoot}
              />
              {sel && box && (
                <div className={"pl-frame " + sel.kind} style={box}>
                  {(sel.kind === "fig" || sel.kind === "box") && (
                    <>
                      {sel.kind === "box" && (
                        <span className="pl-grip" title="Arraste para mover" onPointerDown={(e) => { e.preventDefault(); startDrag(e, sel.el, "move"); }}>⠿</span>
                      )}
                      {sel.kind === "fig" && (
                        <span className="pl-mover" onPointerDown={(e) => { e.preventDefault(); startDrag(e, sel.el, "move"); }} />
                      )}
                      <span className="pl-h nw" onPointerDown={(e) => { e.preventDefault(); e.stopPropagation(); startDrag(e, sel.el, "resize", -1); }} />
                      <span className="pl-h ne" onPointerDown={(e) => { e.preventDefault(); e.stopPropagation(); startDrag(e, sel.el, "resize", 1); }} />
                      <span className="pl-h sw" onPointerDown={(e) => { e.preventDefault(); e.stopPropagation(); startDrag(e, sel.el, "resize", -1); }} />
                      <span className="pl-h se" onPointerDown={(e) => { e.preventDefault(); e.stopPropagation(); startDrag(e, sel.el, "resize", 1); }} />
                    </>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="pl-resize" onPointerDown={notes.startResize} onDoubleClick={notes.reset} title={notes.barTitle} />
          <div className="pl-notes" style={notes.style}>
            <div className="pl-noteshead">
              <label>Notas do apresentador · slide {cur + 1}</label>
              <div className="pl-spacer" />
              <button
                className="pl-icon"
                onClick={notes.toggle}
                title={notes.side ? "Levar as notas para baixo" : "Levar as notas para a lateral direita"}
              >
                {notes.side ? <PanelBottom size={16} /> : <PanelRight size={16} />}
              </button>
            </div>
            <NotesEditor
              key={slide.id}
              id="pl-notes"
              placeholder="Escreva aqui o que você quer falar neste slide. Só você vê, no modo apresentador."
              value={slide.notes}
              onChange={(v) => {
                if (v === deckRef.current?.slides[curRef.current]?.notes) return;
                update((d) => ({ ...d, slides: d.slides.map((s, i) => (i === cur ? { ...s, notes: v } : s)) }));
              }}
            />
          </div>
          </div>
        </main>
      </div>
      <footer className="pl-hint">
        Clique num texto para editar · clique numa figura para mudar o tamanho (cantos) ou arrastar · clique na tela de um mockup para pôr imagem ou vídeo · setas movem a figura (Shift = 10px) ·
        duplo clique em textos de gráficos · Ctrl+S salva · F5 apresenta
      </footer>
    </div>
  );
}

function rgbToHex(rgb: string): string {
  const m = rgb.match(/\d+(\.\d+)?/g);
  if (!m || m.length < 3) return "#000000";
  return "#" + m.slice(0, 3).map((v) => Math.round(+v).toString(16).padStart(2, "0")).join("");
}
