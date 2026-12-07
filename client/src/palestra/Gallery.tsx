import { ImagePlus, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

// Galeria de imagens sugeridas (pasta client/public/palestras/galeria).
// Para incluir novas imagens, coloque o arquivo na pasta e acrescente uma linha em galeria.json.

export type GalleryImage = { src: string; label: string; w: number; h: number };

const GALLERY_URL = "palestras/galeria/galeria.json";
let cache: Promise<GalleryImage[]> | null = null;

export function loadGallery(): Promise<GalleryImage[]> {
  if (!cache) {
    cache = fetch(GALLERY_URL, { cache: "no-cache" })
      .then((r) => (r.ok ? r.json() : { images: [] }))
      .then((d) => (d.images || []) as GalleryImage[])
      .catch(() => {
        cache = null;
        return [];
      });
  }
  return cache;
}

type Props = {
  title: string;
  /** Tipos aceitos ao escolher do computador. */
  accept: string;
  onPick: (img: GalleryImage) => void;
  onFile: (file: File) => void;
  onClose: () => void;
};

export function ImagePicker({ title, accept, onPick, onFile, onClose }: Props) {
  const [images, setImages] = useState<GalleryImage[] | null>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    loadGallery().then(setImages);
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onClose]);

  return (
    <div className="pl-modal" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="pl-modalcard pl-gallery" role="dialog" aria-label={title}>
        <div className="pl-galhead">
          <strong>{title}</strong>
          <div className="pl-spacer" />
          <button className="pl-btn primary" onClick={() => input.current?.click()}>
            <ImagePlus size={16} /> Do computador…
          </button>
          <button className="pl-icon" title="Fechar (Esc)" onClick={onClose}><X size={18} /></button>
          <input
            ref={input}
            type="file"
            accept={accept}
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) onFile(f);
            }}
          />
        </div>
        <p>Sugestões de imagens sem fundo — clique numa delas para aplicar.</p>
        {!images ? (
          <p>Carregando…</p>
        ) : images.length === 0 ? (
          <p>Nenhuma sugestão disponível.</p>
        ) : (
          <div className="pl-galgrid">
            {images.map((g) => (
              <button key={g.src} className="pl-galitem" title={g.label} onClick={() => onPick(g)}>
                <img src={g.src} alt={g.label} loading="lazy" />
                <span>{g.label}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
