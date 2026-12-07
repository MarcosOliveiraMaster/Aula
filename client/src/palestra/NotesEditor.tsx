import { Bold, IndentDecrease, IndentIncrease, Italic, List, ListOrdered } from "lucide-react";
import { useLayoutEffect, useRef } from "react";
import { notesToHtml, sanitizeNotes } from "./notesFormat";

// Caixa de notas com formatação: negrito, itálico, lista numerada, tópicos e subtópicos.

type Props = {
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
  fontSize?: number;
  className?: string;
  id?: string;
};

const cmd = (name: string) => document.execCommand(name, false);

function inList(): boolean {
  const n = getSelection()?.anchorNode;
  const el = n && (n.nodeType === 1 ? (n as Element) : n.parentElement);
  return !!el?.closest("li");
}

export function NotesEditor({ value, onChange, placeholder, fontSize, className, id }: Props) {
  const box = useRef<HTMLDivElement>(null);

  // Atualiza o conteúdo quando muda de fora (outro slide, outra janela), sem atrapalhar quem digita.
  useLayoutEffect(() => {
    const el = box.current!;
    if (document.activeElement === el) return;
    const html = notesToHtml(value);
    if (el.innerHTML !== html) el.innerHTML = html;
  }, [value]);

  const emit = () => {
    const el = box.current!;
    const empty = !el.textContent?.trim() && !el.querySelector("li");
    onChange(empty ? "" : sanitizeNotes(el.innerHTML));
  };

  const run = (name: string) => {
    box.current!.focus();
    if (name === "indent") {
      if (!inList()) cmd("insertUnorderedList"); // subtópico nasce dentro de uma lista
      else cmd("indent");
    } else cmd(name);
    emit();
  };

  const btn = (name: string, title: string, icon: React.ReactNode) => (
    <button
      type="button"
      className="pl-icon"
      title={title}
      onMouseDown={(e) => e.preventDefault()} // mantém a seleção do texto
      onClick={() => run(name)}
    >
      {icon}
    </button>
  );

  return (
    <div className={"pl-notesed " + (className || "")}>
      <div className="pl-fmt" role="toolbar" aria-label="Formatação das notas">
        {btn("bold", "Negrito (Ctrl+B)", <Bold size={15} />)}
        {btn("italic", "Itálico (Ctrl+I)", <Italic size={15} />)}
        <span className="pl-fmtsep" />
        {btn("insertOrderedList", "Lista numerada", <ListOrdered size={15} />)}
        {btn("insertUnorderedList", "Tópicos", <List size={15} />)}
        {btn("indent", "Subtópico (Tab)", <IndentIncrease size={15} />)}
        {btn("outdent", "Voltar um nível (Shift+Tab)", <IndentDecrease size={15} />)}
      </div>
      <div
        ref={box}
        id={id}
        className="pl-notesbox"
        contentEditable
        suppressContentEditableWarning
        spellCheck
        role="textbox"
        aria-multiline="true"
        data-placeholder={placeholder}
        style={fontSize ? { fontSize } : undefined}
        onInput={emit}
        onBlur={emit}
        onKeyDown={(e) => {
          if (e.key === "Tab" && inList()) {
            e.preventDefault();
            cmd(e.shiftKey ? "outdent" : "indent");
            emit();
          } else if (e.key === "Escape") {
            (e.target as HTMLElement).blur();
          }
        }}
        onPaste={(e) => {
          e.preventDefault();
          const html = e.clipboardData.getData("text/html");
          const text = e.clipboardData.getData("text/plain");
          if (html) document.execCommand("insertHTML", false, sanitizeNotes(html));
          else document.execCommand("insertText", false, text);
          emit();
        }}
      />
    </div>
  );
}
