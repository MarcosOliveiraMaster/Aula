import { notesText } from "./notesFormat";

// Armazenamento das apresentações no navegador (IndexedDB).
// Cada apresentação ("deck") guarda o CSS original, os slides em HTML e as notas do apresentador.

export type Slide = {
  id: string;
  html: string;
  notes: string;
  /** HTML como o slide chegou (importação ou criação), para "desfazer alterações do slide". */
  original?: string;
};

export type Deck = {
  id: string;
  title: string;
  width: number;
  height: number;
  css: string;
  slides: Slide[];
  /** Endereço do arquivo de origem, quando a apresentação vem junto com o site. */
  source?: string;
  /** Versão do arquivo de origem (apresentações que vêm com o site). */
  version?: number;
  createdAt: number;
  updatedAt: number;
};

export type DeckSummary = Pick<Deck, "id" | "title" | "width" | "height" | "updatedAt" | "createdAt" | "source"> & {
  count: number;
};

const DB_NAME = "palestras";
const STORE = "decks";

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        req.result.createObjectStore(STORE, { keyPath: "id" });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  return dbPromise;
}

function tx<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const t = db.transaction(STORE, mode);
        const req = run(t.objectStore(STORE));
        t.oncomplete = () => resolve(req.result);
        t.onerror = () => reject(t.error);
        t.onabort = () => reject(t.error);
      }),
  );
}

export async function listDecks(): Promise<DeckSummary[]> {
  const all = await tx<Deck[]>("readonly", (s) => s.getAll() as IDBRequest<Deck[]>);
  return all
    .map(({ slides, css: _css, ...rest }) => ({ ...rest, count: slides.length }))
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

export function getDeck(id: string): Promise<Deck | undefined> {
  return tx<Deck | undefined>("readonly", (s) => s.get(id) as IDBRequest<Deck | undefined>);
}

export async function saveDeck(deck: Deck, from = "local"): Promise<Deck> {
  const saved = { ...deck, updatedAt: Date.now() };
  await tx("readwrite", (s) => s.put(saved));
  deckChannel(deck.id).postMessage({ type: "deck-saved", from });
  return saved;
}

export function deleteDeck(id: string): Promise<undefined> {
  return tx("readwrite", (s) => s.delete(id) as IDBRequest<undefined>);
}

// ---------------------------------------------------------------------------
// Apresentações que acompanham o site (pasta client/public/palestras).

// Ao subir "version", a cópia salva no navegador volta à versão do site
// (a versão anterior fica guardada como "cópia de segurança").
export const BUNDLED = [
  { id: "nova-palestra-master", url: "palestras/nova-palestra-master/deck.json", version: 8 },
  { id: "palestra-2026-2027", url: "palestras/palestra-2026-2027/deck.json", version: 1 },
  { id: "evolucao-2022-2026", url: "palestras/evolucao-2022-2026/deck.json", version: 2 },
];

export async function fetchBundled(url: string): Promise<Deck> {
  const res = await fetch(url, { cache: "no-cache" });
  if (!res.ok) throw new Error(`Não foi possível carregar ${url}`);
  const data = await res.json();
  return normalizeDeck({ ...data, source: url });
}

/** Garante que as apresentações do site estejam na biblioteca, na versão atual do site. */
export async function ensureBundled(): Promise<void> {
  for (const b of BUNDLED) {
    const key = `palestras:seed:${b.id}`;
    if (+(localStorage.getItem(key) || 0) >= b.version) continue;
    const exists = await getDeck(b.id);
    if (!exists || (exists.version ?? 1) < b.version) {
      const fresh = await fetchBundled(b.url);
      if (exists) {
        // Só guarda cópia se você mudou algo: texto/figura de um slide, notas, ou slides criados por você.
        const byId = new Map(fresh.slides.map((s) => [s.id, s]));
        const changed = exists.slides.some((s) => {
          const f = byId.get(s.id);
          return !f || s.html !== s.original || letters(s.notes) !== letters(f.notes);
        });
        if (changed) {
          await saveDeck({ ...exists, id: uid("p-"), title: `${exists.title} (cópia de segurança)`, source: undefined });
        }
      }
      await saveDeck({ ...fresh, id: b.id });
    }
    localStorage.setItem(key, String(b.version));
  }
  await removeOldBackups();
}

/** Apaga (uma vez por navegador) as cópias de segurança deixadas pelas atualizações anteriores. */
async function removeOldBackups() {
  const key = "palestras:limpeza-copias";
  if (localStorage.getItem(key)) return;
  const all = await listDecks();
  for (const d of all) if (/\(cópia de segurança\)$/.test(d.title)) await deleteDeck(d.id);
  localStorage.setItem(key, "1");
}

/** Só as letras das notas: compara o conteúdo, ignorando formatação e espaços. */
const letters = (notes: string) => notesText(notes).normalize("NFD").replace(/[^A-Za-z]/g, "");

// ---------------------------------------------------------------------------

export function uid(prefix = ""): string {
  return prefix + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);
}

/** Completa campos ausentes de uma apresentação vinda de arquivo. */
export function normalizeDeck(d: Omit<Partial<Deck>, "slides"> & { slides: Partial<Slide>[] }): Deck {
  const now = Date.now();
  return {
    id: d.id || uid("p-"),
    title: d.title || "Apresentação sem título",
    width: d.width || 1280,
    height: d.height || 720,
    css: d.css || "",
    source: d.source,
    version: d.version,
    createdAt: d.createdAt || now,
    updatedAt: d.updatedAt || now,
    slides: d.slides.map((s) => ({
      id: s.id || uid("s-"),
      html: s.html || "",
      notes: s.notes || "",
      original: s.original ?? s.html ?? "",
    })),
  };
}

export function deckChannel(id: string): BroadcastChannel {
  return new BroadcastChannel(`palestra:${id}`);
}

/** Texto simples de um slide (para buscas e títulos de miniaturas). */
export function slideTitle(html: string): string {
  const doc = new DOMParser().parseFromString(html.replace(/<br\s*\/?>/gi, " "), "text/html");
  const h = ["h1", "h2", "h3", ".kick", "p"].map((q) => doc.querySelector(q)).find((e) => e?.textContent?.trim());
  return (h?.textContent || "").replace(/\s+/g, " ").trim().slice(0, 80);
}

/** Abre uma apresentação; na primeira visita, prepara antes as que vêm com o site. */
export async function loadDeck(id: string): Promise<Deck | undefined> {
  const bundled = BUNDLED.find((b) => b.id === id);
  if (bundled) await ensureBundled().catch(() => {});
  const deck = await getDeck(id);
  if (deck || !bundled) return deck;
  return saveDeck(await fetchBundled(bundled.url));
}
