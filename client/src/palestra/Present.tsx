import { ChevronLeft, ChevronRight, ExternalLink, Maximize, PanelBottom, PanelRight, Pause, Pencil, Play, RotateCcw, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { navigate } from "./router";
import { SlideView } from "./SlideView";
import { deckChannel, loadDeck, saveDeck, slideTitle, type Deck } from "./store";

type Msg = { type: "goto"; n: number } | { type: "deck-saved"; from: string } | { type: "hello" };

/** Carrega a apresentação, acompanha o slide atual e sincroniza com as outras janelas. */
function useShow(id: string, start: number, role: "show" | "presenter") {
  const [deck, setDeck] = useState<Deck | null>(null);
  const [missing, setMissing] = useState(false);
  const [n, setN] = useState(start);
  const ch = useRef<BroadcastChannel | null>(null);
  const deckRef = useRef<Deck | null>(null);
  const nRef = useRef(n);
  nRef.current = n;

  const reload = useCallback(async () => {
    const d = await loadDeck(id);
    if (!d) return setMissing(true);
    deckRef.current = d;
    setDeck(d);
  }, [id]);

  useEffect(() => {
    reload();
    const c = deckChannel(id);
    ch.current = c;
    c.onmessage = (e: MessageEvent<Msg>) => {
      const m = e.data;
      if (m.type === "goto") setN(m.n);
      else if (m.type === "deck-saved" && m.from !== role) reload();
      else if (m.type === "hello" && role === "presenter") c.postMessage({ type: "goto", n: nRef.current });
    };
    if (role === "show") c.postMessage({ type: "hello" });
    return () => c.close();
  }, [id, reload, role]);

  const go = useCallback((k: number) => {
    const d = deckRef.current;
    if (!d) return;
    const next = Math.max(0, Math.min(d.slides.length - 1, k));
    setN(next);
    ch.current?.postMessage({ type: "goto", n: next });
  }, []);

  useEffect(() => {
    const page = role === "show" ? "apresentar" : "apresentador";
    history.replaceState(null, "", `#/${page}/${id}/${n + 1}`);
  }, [n, id, role]);

  return { deck, setDeck, deckRef, missing, n, go };
}

function useWindowSize() {
  const [s, setS] = useState({ w: innerWidth, h: innerHeight });
  useEffect(() => {
    const on = () => setS({ w: innerWidth, h: innerHeight });
    addEventListener("resize", on);
    return () => removeEventListener("resize", on);
  }, []);
  return s;
}

const pad = (v: number) => String(v).padStart(2, "0");

function toggleFullscreen() {
  if (document.fullscreenElement) document.exitFullscreen();
  else document.documentElement.requestFullscreen?.().catch(() => {});
}

/** Direção do último movimento (1 avançou, -1 voltou, 0 primeira exibição). */
function useDirection(n: number) {
  const last = useRef(n);
  const dir = useRef(0);
  if (last.current !== n) {
    dir.current = n > last.current ? 1 : -1;
    last.current = n;
  }
  return dir.current;
}

// =============================================================================
// Tela da plateia

const BAR = 50; // altura da barra de progresso no topo

export function Show({ id, start }: { id: string; start: number }) {
  const { deck, missing, n, go } = useShow(id, start, "show");
  const { w, h } = useWindowSize();
  const [black, setBlack] = useState(false);
  const [idle, setIdle] = useState(false);
  const idleTimer = useRef(0);
  const dir = useDirection(n);
  const titles = useMemo(() => (deck ? deck.slides.map((s, i) => slideTitle(s.html) || `Slide ${i + 1}`) : []), [deck]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const k = e.key;
      if (["ArrowRight", "PageDown", " ", "Enter", "ArrowDown"].includes(k)) { e.preventDefault(); go(n + 1); }
      else if (["ArrowLeft", "PageUp", "Backspace", "ArrowUp"].includes(k)) { e.preventDefault(); go(n - 1); }
      else if (k === "Home") go(0);
      else if (k === "End") go(1e6);
      else if (k === "f" || k === "F") toggleFullscreen();
      else if (k === "b" || k === "B" || k === ".") setBlack((b) => !b);
      else if (k === "p" || k === "P") window.open(`#/apresentador/${id}/${n + 1}`, `apresentador-${id}`);
      else if (k === "Escape" && !document.fullscreenElement) navigate(`#/editar/${id}/${n + 1}`);
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, [n, go, id]);

  const wake = () => {
    setIdle(false);
    clearTimeout(idleTimer.current);
    idleTimer.current = window.setTimeout(() => setIdle(true), 2200);
  };
  useEffect(() => { wake(); return () => clearTimeout(idleTimer.current); }, []);

  if (missing) return <div className="pl-empty dark">Apresentação não encontrada. <a href="#/">Voltar</a></div>;
  if (!deck) return <div className="pl-empty dark">Carregando…</div>;

  const scale = Math.min(w / deck.width, (h - BAR) / deck.height);
  const total = deck.slides.length;
  const slide = deck.slides[n];
  return (
    <div className={"pl-show" + (idle ? " idle" : "")} onMouseMove={wake}>
      <nav className="pl-topbar" aria-label="Slides da apresentação" style={{ height: BAR }}>
        {deck.slides.map((s, i) => (
          <button
            key={s.id}
            className={"pl-seg" + (i < n ? " done" : i === n ? " on" : "")}
            onClick={() => go(i)}
            aria-label={`Slide ${i + 1}: ${titles[i]}`}
          >
            <span className="pl-segnum">{i + 1}</span>
            <span className="pl-segbar" />
            <span className="pl-tip" role="tooltip">
              <b>{i + 1}.</b> {titles[i]}
            </span>
          </button>
        ))}
      </nav>
      <div
        className="pl-showstage"
        onClick={(e) => {
          if ((e.target as HTMLElement).closest(".pl-showbar")) return;
          go(e.clientX < w / 3 ? n - 1 : n + 1);
        }}
      >
        <SlideView key={`${n}:${slide.id}`} deck={deck} html={slide.html} width={deck.width * scale} animate={dir} />
      </div>
      {black && <div className="pl-black" onClick={() => setBlack(false)} />}
      <div className="pl-showbar">
        <button onClick={() => go(n - 1)} title="Anterior (←)"><ChevronLeft size={20} /></button>
        <span>{pad(n + 1)} / {pad(total)}</span>
        <button onClick={() => go(n + 1)} title="Próximo (→)"><ChevronRight size={20} /></button>
        <button onClick={toggleFullscreen} title="Tela cheia (F)"><Maximize size={18} /></button>
        <button onClick={() => window.open(`#/apresentador/${id}/${n + 1}`, `apresentador-${id}`)} title="Modo apresentador (P)">
          <ExternalLink size={18} />
        </button>
        <button onClick={() => navigate(`#/editar/${id}/${n + 1}`)} title="Editar (Esc)"><Pencil size={18} /></button>
      </div>
    </div>
  );
}

// =============================================================================
// Modo apresentador: slide atual | próximo e o seguinte | notas (editáveis)

export function Presenter({ id, start }: { id: string; start: number }) {
  const { deck, setDeck, deckRef, missing, n, go } = useShow(id, start, "presenter");
  const { w, h } = useWindowSize();
  const [running, setRunning] = useState(true);
  const [elapsed, setElapsed] = useState(0);
  const [now, setNow] = useState(new Date());
  const [noteSize, setNoteSize] = useState(() => +(localStorage.getItem("palestras:noteSize") || 20));
  const [saved, setSaved] = useState(true);
  const saveTimer = useRef(0);
  const dir = useDirection(n);
  // Posição das notas (lateral direita ou embaixo) e o tamanho escolhido em cada caso.
  const [notesPos, setNotesPos] = useState<"right" | "bottom">(() =>
    localStorage.getItem("palestras:notesPos") === "bottom" ? "bottom" : "right",
  );
  const [notesW, setNotesW] = useState(() => +(localStorage.getItem("palestras:notesW") || 0) || Math.round(innerWidth * 0.24));
  const [notesH, setNotesH] = useState(() => +(localStorage.getItem("palestras:notesH") || 0) || Math.round(innerHeight * 0.3));
  useEffect(() => {
    localStorage.setItem("palestras:notesPos", notesPos);
    localStorage.setItem("palestras:notesW", String(notesW));
    localStorage.setItem("palestras:notesH", String(notesH));
  }, [notesPos, notesW, notesH]);

  /** Arrastar a barra entre slides e notas muda a largura (lateral) ou a altura (embaixo). */
  const startResize = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    const bar = e.currentTarget;
    bar.setPointerCapture(e.pointerId);
    const x0 = e.clientX;
    const y0 = e.clientY;
    const w0 = notesW;
    const h0 = notesH;
    const move = (ev: PointerEvent) => {
      if (notesPos === "right") setNotesW(Math.round(Math.max(220, Math.min(innerWidth * 0.75, w0 - (ev.clientX - x0)))));
      else setNotesH(Math.round(Math.max(90, Math.min(innerHeight * 0.75, h0 - (ev.clientY - y0)))));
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

  useEffect(() => {
    const t = setInterval(() => {
      setNow(new Date());
      if (running) setElapsed((e) => e + 1);
    }, 1000);
    return () => clearInterval(t);
  }, [running]);

  useEffect(() => localStorage.setItem("palestras:noteSize", String(noteSize)), [noteSize]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).tagName === "TEXTAREA") {
        if (e.key === "Escape") (e.target as HTMLElement).blur();
        return;
      }
      const k = e.key;
      if (["ArrowRight", "PageDown", " ", "Enter", "ArrowDown"].includes(k)) { e.preventDefault(); go(n + 1); }
      else if (["ArrowLeft", "PageUp", "Backspace", "ArrowUp"].includes(k)) { e.preventDefault(); go(n - 1); }
      else if (k === "Home") go(0);
      else if (k === "End") go(1e6);
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, [n, go]);

  const setNotes = (v: string) => {
    const d = deckRef.current!;
    const next = { ...d, slides: d.slides.map((s, i) => (i === n ? { ...s, notes: v } : s)) };
    deckRef.current = next;
    setDeck(next);
    setSaved(false);
    clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(async () => {
      await saveDeck(deckRef.current!, "presenter");
      setSaved(true);
    }, 600);
  };

  if (missing) return <div className="pl-empty dark">Apresentação não encontrada. <a href="#/">Voltar</a></div>;
  if (!deck) return <div className="pl-empty dark">Carregando…</div>;

  const total = deck.slides.length;
  const ratio = deck.width / deck.height;
  // Espaço que sobra para os slides, descontando as notas.
  const side = notesPos === "right";
  const nW = Math.max(220, Math.min(w * 0.75, notesW));
  const nH = Math.max(90, Math.min(h * 0.75, notesH));
  const areaW = w - 44 - (side ? nW + 36 : 0);
  const avail = h - 150 - (side ? 0 : nH + 26);
  const nextW = Math.max(110, Math.min(areaW * 0.24, ((avail - 90) / 3) * ratio));
  const curW = Math.max(240, Math.min(areaW - 22 - nextW, avail * ratio));
  const mm = Math.floor(elapsed / 60);
  const ss = elapsed % 60;
  const upcoming = (k: number) =>
    k < total ? (
      <SlideView deck={deck} html={deck.slides[k].html} width={nextW} />
    ) : (
      <div className="pl-endcard" style={{ width: nextW, height: nextW / ratio }}>{k === total ? "Fim da apresentação" : ""}</div>
    );

  return (
    <div className="pl-presenter">
      <header>
        <strong>{deck.title}</strong>
        <span className="pl-clock">{now.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}</span>
        <span className="pl-timer">
          {pad(Math.floor(mm / 60))}:{pad(mm % 60)}:{pad(ss)}
          <button onClick={() => setRunning((r) => !r)} title={running ? "Pausar" : "Continuar"}>
            {running ? <Pause size={16} /> : <Play size={16} />}
          </button>
          <button onClick={() => setElapsed(0)} title="Zerar cronômetro"><RotateCcw size={16} /></button>
        </span>
        <div className="pl-spacer" />
        <button className="pl-btn" onClick={() => window.open(`#/apresentar/${id}/${n + 1}`, `plateia-${id}`)}>
          <ExternalLink size={16} /> Abrir tela da plateia
        </button>
        <button className="pl-btn" onClick={() => navigate(`#/editar/${id}/${n + 1}`)}><Pencil size={16} /> Editar</button>
        <button className="pl-icon" onClick={() => (window.opener ? window.close() : navigate("#/"))} title="Fechar"><X size={18} /></button>
      </header>
      <div className={"pl-pcols " + notesPos}>
        <div className="pl-pslides">
        <section className="pl-pcur">
          <div className="pl-plabel">Agora · {n + 1} / {total}</div>
          <SlideView key={`${n}:${deck.slides[n].id}`} deck={deck} html={deck.slides[n].html} width={curW} animate={dir} />
          <div className="pl-pnav">
            <button className="pl-btn" onClick={() => go(n - 1)} disabled={n === 0}><ChevronLeft size={18} /> Anterior</button>
            <button className="pl-btn primary" onClick={() => go(n + 1)} disabled={n === total - 1}>Próximo <ChevronRight size={18} /></button>
          </div>
        </section>
        <section className="pl-pnext">
          <div className="pl-plabel">Próximo</div>
          {upcoming(n + 1)}
          <div className="pl-plabel">Seguinte</div>
          {upcoming(n + 2)}
          <div className="pl-plabel">Depois</div>
          {upcoming(n + 3)}
        </section>
        </div>
        <div
          className="pl-resize"
          onPointerDown={startResize}
          onDoubleClick={() => (side ? setNotesW(Math.round(w * 0.24)) : setNotesH(Math.round(h * 0.3)))}
          title={side ? "Arraste para mudar a largura das notas (duplo clique: tamanho padrão)" : "Arraste para mudar a altura das notas (duplo clique: tamanho padrão)"}
        />
        <section className="pl-pnotes" style={side ? { width: nW } : { height: nH }}>
          <div className="pl-plabel">
            Notas · {n + 1} <span className={"pl-status " + (saved ? "saved" : "dirty")}>{saved ? "salvas" : "salvando…"}</span>
            <div className="pl-spacer" />
            <button className="pl-icon" onClick={() => setNoteSize((s) => Math.max(12, s - 2))} title="Letra menor">A−</button>
            <button className="pl-icon" onClick={() => setNoteSize((s) => Math.min(48, s + 2))} title="Letra maior">A+</button>
            <button
              className="pl-icon"
              onClick={() => setNotesPos(side ? "bottom" : "right")}
              title={side ? "Levar as notas para baixo" : "Levar as notas para a lateral direita"}
            >
              {side ? <PanelBottom size={16} /> : <PanelRight size={16} />}
            </button>
          </div>
          <textarea
            style={{ fontSize: noteSize }}
            value={deck.slides[n].notes}
            placeholder="Sem notas neste slide. Escreva aqui: o texto é salvo automaticamente."
            onChange={(e) => setNotes(e.target.value)}
          />
        </section>
      </div>
    </div>
  );
}
