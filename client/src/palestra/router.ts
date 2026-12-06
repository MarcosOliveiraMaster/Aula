import { useEffect, useState } from "react";

// Rotas simples pelo "#" do endereço (funciona em qualquer hospedagem estática).
//   #/                          biblioteca
//   #/editar/<id>/<n>           editor
//   #/apresentar/<id>/<n>       apresentação (tela da plateia)
//   #/apresentador/<id>/<n>     modo apresentador

export type Route =
  | { name: "library" }
  | { name: "edit" | "show" | "presenter"; id: string; n: number };

export function parseRoute(hash: string): Route {
  const [, page, id, n] = hash.replace(/^#/, "").split("/");
  const idx = Math.max(0, (parseInt(n) || 1) - 1);
  if (id && page === "editar") return { name: "edit", id: decodeURIComponent(id), n: idx };
  if (id && page === "apresentar") return { name: "show", id: decodeURIComponent(id), n: idx };
  if (id && page === "apresentador") return { name: "presenter", id: decodeURIComponent(id), n: idx };
  return { name: "library" };
}

export function navigate(hash: string) {
  location.hash = hash;
}

export function useRoute(): Route {
  const [route, setRoute] = useState(() => parseRoute(location.hash));
  useEffect(() => {
    const on = () => setRoute(parseRoute(location.hash));
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  return route;
}
