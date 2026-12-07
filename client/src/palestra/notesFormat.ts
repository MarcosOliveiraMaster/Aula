// Notas do apresentador com formatação (negrito, itálico, listas numeradas, tópicos e subtópicos).
// As notas ficam guardadas como HTML simples; notas antigas em texto puro continuam valendo.

const KEEP = new Set(["B", "STRONG", "I", "EM", "U", "UL", "OL", "LI", "BR", "P", "DIV"]);
const DROP = new Set(["SCRIPT", "STYLE", "IFRAME", "OBJECT", "EMBED", "TEMPLATE", "SVG", "MATH", "IMG", "VIDEO", "AUDIO"]);

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function isHtmlNotes(notes: string): boolean {
  return /<(b|strong|i|em|u|ul|ol|li|br|p|div)\b[^>]*>/i.test(notes);
}

/** Mantém só as marcas de formatação permitidas, sem atributos. */
export function sanitizeNotes(html: string): string {
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, "text/html");
  const clean = (el: Element) => {
    for (const c of Array.from(el.children)) {
      if (DROP.has(c.tagName)) {
        c.remove();
        continue;
      }
      clean(c);
      if (KEEP.has(c.tagName)) {
        for (const a of Array.from(c.attributes)) c.removeAttribute(a.name);
      } else {
        c.replaceWith(...Array.from(c.childNodes)); // desembrulha (span, font, a…)
      }
    }
  };
  clean(doc.body);
  return doc.body.innerHTML;
}

/** HTML das notas, convertendo texto puro (uma linha por parágrafo). */
export function notesToHtml(notes: string): string {
  if (!notes) return "";
  if (isHtmlNotes(notes)) return sanitizeNotes(notes);
  return notes
    .split("\n")
    .map((l) => `<div>${esc(l) || "<br>"}</div>`)
    .join("");
}

/** Texto puro das notas (para saber se há notas e comparar versões). */
export function notesText(notes: string): string {
  if (!isHtmlNotes(notes)) return notes;
  const doc = new DOMParser().parseFromString(notes, "text/html");
  return doc.body.textContent || "";
}
