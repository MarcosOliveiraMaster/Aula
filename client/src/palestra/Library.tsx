import { Copy, Download, FilePlus2, FileUp, MonitorPlay, Pencil, Play, RotateCcw, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { blankSlideHtml, exportHtml, importFile } from "./files";
import { navigate } from "./router";
import { SlideView } from "./SlideView";
import {
  BUNDLED,
  deleteDeck,
  ensureBundled,
  fetchBundled,
  getDeck,
  listDecks,
  normalizeDeck,
  saveDeck,
  uid,
  type Deck,
  type DeckSummary,
} from "./store";

export default function Library() {
  const [decks, setDecks] = useState<DeckSummary[] | null>(null);
  const [covers, setCovers] = useState<Record<string, Deck>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const mountRef = useRef<HTMLDivElement>(null);

  const refresh = async () => {
    const list = await listDecks();
    setDecks(list);
    const c: Record<string, Deck> = {};
    for (const d of list) {
      const full = await getDeck(d.id);
      if (full) c[d.id] = { ...full, slides: full.slides.slice(0, 1) };
    }
    setCovers(c);
  };

  useEffect(() => {
    ensureBundled()
      .catch((e) => setError(String(e.message || e)))
      .finally(refresh);
  }, []);

  const onImport = async (file: File) => {
    setError(null);
    setBusy("Lendo o arquivo…");
    await new Promise((r) => setTimeout(r, 60)); // espera a janela de leitura aparecer
    try {
      const deck = await importFile(file, mountRef.current!, (m) => setBusy(m));
      await saveDeck(deck);
      setBusy(null);
      navigate(`#/editar/${deck.id}/1`);
    } catch (e) {
      setBusy(null);
      setError("Não foi possível ler o arquivo: " + ((e as Error).message || e));
    }
  };

  const createBlank = async () => {
    const base = covers[BUNDLED[0].id] || (await getDeck(BUNDLED[0].id));
    const html = blankSlideHtml();
    const deck = normalizeDeck({
      title: "Nova apresentação",
      css: base?.css || "",
      width: base?.width || 1280,
      height: base?.height || 720,
      slides: [{ html, original: html }],
    });
    await saveDeck(deck);
    navigate(`#/editar/${deck.id}/1`);
  };

  const duplicate = async (id: string) => {
    const d = await getDeck(id);
    if (!d) return;
    await saveDeck({ ...d, id: uid("p-"), title: d.title + " (cópia)", source: undefined, createdAt: Date.now() });
    refresh();
  };

  const remove = async (d: DeckSummary) => {
    if (!confirm(`Excluir "${d.title}" deste navegador? Esta ação não pode ser desfeita.`)) return;
    await deleteDeck(d.id);
    refresh();
  };

  const restore = async (d: DeckSummary) => {
    if (!d.source) return;
    if (!confirm(`Voltar "${d.title}" à versão original? Todas as edições e notas serão perdidas.`)) return;
    const fresh = await fetchBundled(d.source);
    await saveDeck({ ...fresh, id: d.id });
    refresh();
  };

  return (
    <div className="pl-library">
      <header className="pl-libhead">
        <div>
          <span className="pl-eyebrow">Sistema de apresentações</span>
          <h1>Minhas apresentações</h1>
          <p>Leia uma apresentação, edite os textos e o tamanho das figuras, escreva suas notas e apresente.</p>
        </div>
        <div className="pl-libactions">
          <button className="pl-btn primary" onClick={() => fileRef.current?.click()}>
            <FileUp size={18} /> Importar apresentação
          </button>
          <button className="pl-btn" onClick={createBlank}>
            <FilePlus2 size={18} /> Nova em branco
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".html,.htm,.json,text/html,application/json"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onImport(f);
              e.target.value = "";
            }}
          />
        </div>
      </header>

      {error && <div className="pl-error">{error}</div>}

      {busy && (
        <div className="pl-modal">
          <div className="pl-modalcard">
            <strong>{busy}</strong>
            <p>A apresentação está sendo lida slide por slide. Isso pode levar alguns segundos.</p>
            <div className="pl-readview" ref={mountRef} />
          </div>
        </div>
      )}
      {!busy && <div ref={mountRef} hidden />}

      {!decks ? (
        <p className="pl-muted">Carregando…</p>
      ) : decks.length === 0 ? (
        <p className="pl-muted">Nenhuma apresentação ainda. Importe um arquivo .html ou .json, ou crie uma em branco.</p>
      ) : (
        <div className="pl-cards">
          {decks.map((d) => (
            <article key={d.id} className="pl-card">
              <button className="pl-cover" onClick={() => navigate(`#/editar/${d.id}/1`)} title="Abrir no editor">
                {covers[d.id] ? (
                  <SlideView deck={covers[d.id]} html={covers[d.id].slides[0]?.html || ""} width={360} />
                ) : (
                  <div style={{ width: 360, height: (360 * d.height) / d.width }} />
                )}
              </button>
              <div className="pl-cardbody">
                <h2>{d.title}</h2>
                <p className="pl-muted">
                  {d.count} slides · editada em {new Date(d.updatedAt).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}
                </p>
                <div className="pl-cardactions">
                  <button className="pl-btn primary" onClick={() => navigate(`#/editar/${d.id}/1`)}><Pencil size={16} /> Editar</button>
                  <button className="pl-btn" onClick={() => navigate(`#/apresentar/${d.id}/1`)}><Play size={16} /> Apresentar</button>
                  <button className="pl-btn" onClick={() => window.open(`#/apresentador/${d.id}/1`, `apresentador-${d.id}`)}>
                    <MonitorPlay size={16} /> Apresentador
                  </button>
                </div>
                <div className="pl-cardactions small">
                  <button className="pl-link" onClick={async () => { const full = await getDeck(d.id); if (full) exportHtml(full); }}><Download size={14} /> Baixar HTML</button>
                  <button className="pl-link" onClick={() => duplicate(d.id)}><Copy size={14} /> Duplicar</button>
                  {d.source && <button className="pl-link" onClick={() => restore(d)}><RotateCcw size={14} /> Versão original</button>}
                  <button className="pl-link danger" onClick={() => remove(d)}><Trash2 size={14} /> Excluir</button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      <section className="pl-help">
        <h2>Como funciona</h2>
        <ol>
          <li><b>Ler:</b> importe uma apresentação em <code>.html</code> (o sistema lê cada slide) ou um projeto <code>.json</code> salvo por aqui.</li>
          <li><b>Editar:</b> clique em qualquer texto para escrever. Clique numa figura e arraste os cantos (ou use o controle de tamanho) para aumentar ou diminuir; arraste a figura para mudar de lugar. Também dá para adicionar caixas de texto e imagens.</li>
          <li><b>Notas:</b> escreva o que vai falar em cada slide. As notas aparecem no modo apresentador, onde também podem ser editadas.</li>
          <li><b>Salvar:</b> tudo é salvo automaticamente neste navegador. Para levar para outro computador, baixe o <b>Projeto (.json)</b> ou a página <b>HTML</b> pronta para apresentar.</li>
          <li><b>Apresentar:</b> use as setas do teclado ou clique; <kbd>F</kbd> tela cheia, <kbd>B</kbd> tela preta, <kbd>P</kbd> abre o modo apresentador (próximo slide, notas e cronômetro, sincronizados com a tela da plateia).</li>
        </ol>
        <p className="pl-muted"><a href="./estudos/">Áreas de estudo (conteúdo anterior do site) ➜</a></p>
      </section>
    </div>
  );
}
