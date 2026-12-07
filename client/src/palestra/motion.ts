// Motor de animação dos slides.
//
// Os slides guardam as animações em atributos, para que elas sobrevivam às edições:
//   data-motion='{"d":atraso,"t":duração,"p":[propriedades],"k":[[offset, valores...]]}'  entrada (gravada do original)
//   data-anim="fade-up|pop" data-delay="ms"                                               entrada simples (elementos novos)
//   data-count='{"d":atraso,"t":duração}'                                                  número que conta a partir de 0
//   data-loop='{"t":duração,"p":[...],"k":[...],"e":easing}'                               movimento contínuo
//   data-fx="typing" (com <span data-phrase>) / data-fx="rotate" (com .tip)               efeitos de texto
//
// playSlide é autossuficiente (sem imports nem variáveis de fora): o mesmo código é copiado
// para dentro da página HTML exportada.

export type Stop = () => void;

export function playSlide(root: ParentNode, dir: number): Stop {
  const anims: Animation[] = [];
  const timers: number[] = [];
  let alive = true;
  const undo: (() => void)[] = [];
  const all = (sel: string) => Array.from(root.querySelectorAll<HTMLElement>(sel));
  const json = (el: Element, attr: string) => {
    try {
      return JSON.parse(el.getAttribute(attr) || "");
    } catch {
      return null;
    }
  };
  const camel = (p: string) => (p === "r" ? "r" : p.replace(/^@/, "").replace(/-([a-z])/g, (_m, c) => c.toUpperCase()));
  const keyframes = (m: { p: string[]; k: (string | number)[][] }) =>
    m.k.map((f) => {
      const o: Record<string, string | number> = { offset: +f[0] };
      m.p.forEach((p, i) => {
        const v = f[i + 1];
        if (v !== "" && v != null) o[camel(p)] = String(v);
      });
      return o;
    });
  const run = (el: Element, k: Keyframe[], o: KeyframeAnimationOptions) => {
    try {
      anims.push(el.animate(k, o));
    } catch {
      /* propriedade não suportada neste navegador */
    }
  };

  // Estilos usados só durante a apresentação.
  const host = (root as ShadowRoot).host ? root : document.head;
  if (!host.querySelector("style[data-motion-css]")) {
    const st = document.createElement("style");
    st.setAttribute("data-motion-css", "");
    st.textContent =
      ".g{transition:transform .35s cubic-bezier(.2,.8,.2,1),box-shadow .35s}" +
      ".g:hover{transform:translateY(-4px);box-shadow:0 22px 50px rgba(255,106,0,.22)}" +
      ".rot.fx-on{display:flex;align-items:center}.rot.fx-on>.tip{display:none}.rot.fx-on>.tip.on{display:inline-flex}" +
      "@keyframes blink{50%{opacity:0}}.typing .tw .caret{display:inline-block;width:2px;height:1.1em;background:currentColor;margin:0 1px -3px;animation:blink 1s steps(1) infinite}";
    host.appendChild(st);
  }

  // Entrada do slide (desliza na direção do avanço).
  const slide = root.querySelector("section.slide, .slide, section");
  if (slide && dir) {
    run(slide, [{ opacity: 0, transform: `translateX(${60 * dir}px)` }, { opacity: 1, transform: "none" }], {
      duration: 400,
      easing: "cubic-bezier(.2,.8,.2,1)",
    });
  }

  // Entradas gravadas do original.
  for (const el of all("[data-motion]")) {
    const m = json(el, "data-motion");
    if (!m || !m.k || !m.p) continue;
    run(el, keyframes(m), { duration: Math.max(1, m.t), delay: m.d || 0, fill: "backwards", easing: "linear" });
  }

  // Entradas simples (caixas de texto e imagens adicionadas no editor).
  for (const el of all("[data-anim]")) {
    const kind = el.getAttribute("data-anim");
    const delay = +(el.getAttribute("data-delay") || 300);
    const k =
      kind === "pop"
        ? [{ opacity: 0, transform: "scale(.85)" }, { opacity: 1, transform: "none" }]
        : [{ opacity: 0, transform: "translateY(26px)" }, { opacity: 1, transform: "none" }];
    run(el, k, { duration: 700, delay, fill: "backwards", easing: "cubic-bezier(.2,.8,.2,1)" });
  }

  // Números que contam a partir de zero.
  for (const el of all("[data-count]")) {
    const m = json(el, "data-count") || { d: 300, t: 1100 };
    const text = el.textContent || "";
    const mt = /\d[\d.]*/.exec(text);
    if (!mt) continue;
    const dotted = mt[0].includes(".") && /^\d{1,3}(\.\d{3})+$/.test(mt[0]);
    const target = dotted ? +mt[0].replace(/\./g, "") : +mt[0];
    if (!isFinite(target)) continue;
    const pre = text.slice(0, mt.index);
    const post = text.slice(mt.index + mt[0].length);
    const fmt = (n: number) => (dotted ? n.toLocaleString("pt-BR") : String(n));
    const t0 = performance.now() + (m.d || 0);
    const dur = Math.max(300, m.t || 1100);
    el.textContent = pre + fmt(0) + post;
    const step = () => {
      const f = Math.min(Math.max((performance.now() - t0) / dur, 0), 1);
      el.textContent = f >= 1 ? text : pre + fmt(Math.round(target * (1 - Math.pow(1 - f, 3)))) + post;
      if (f < 1 && alive) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
    undo.push(() => (el.textContent = text));
  }

  // Movimentos contínuos (fundo, ondas no mapa…).
  for (const el of all("[data-loop]")) {
    const m = json(el, "data-loop");
    if (!m) continue;
    run(el, keyframes(m), { duration: m.t, iterations: Infinity, easing: m.e || "linear" });
  }

  // Texto que se digita, pisca e se apaga, alternando frases (ciclo de 8 s).
  for (const el of all('[data-fx="typing"]')) {
    const phrases = Array.from(el.querySelectorAll("[data-phrase]"), (s) => s.textContent || "").filter(Boolean);
    if (!phrases.length) continue;
    const bad = el.getAttribute("data-kind") === "bad";
    const base = el.className.replace(/\b(green|red|off|fx-on)\b/g, "").trim();
    const out = document.createElement("span");
    out.className = "tw";
    el.appendChild(out);
    const t0 = performance.now();
    const tick = () => {
      const T = performance.now() - t0;
      const t = T % 8000;
      const ph = phrases[Math.floor(T / 8000) % phrases.length];
      let n = ph.length;
      let cls = bad ? "" : "green";
      if (t < 1000) n = Math.ceil((ph.length * t) / 1000);
      else if (bad && t >= 6000 && t < 7000) cls = "red" + (Math.floor((t - 6000) / 200) % 2 ? " off" : "");
      else if (t >= 7000) {
        n = Math.floor(ph.length * (1 - (t - 7000) / 1000));
        if (bad) cls = "red";
      }
      el.className = `${base} fx-on ${cls}`.trim();
      out.textContent = "“" + ph.slice(0, Math.max(0, n));
      const caret = document.createElement("span");
      caret.className = "caret";
      out.append(caret, "”");
      if (alive) requestAnimationFrame(tick);
    };
    tick();
    undo.push(() => {
      out.remove();
      el.className = base + (bad ? "" : " green");
    });
  }

  // Dicas que giram uma por vez.
  for (const el of all('[data-fx="rotate"]')) {
    const items = Array.from(el.children) as HTMLElement[];
    if (items.length < 2) continue;
    const every = +(el.getAttribute("data-every") || 3000);
    let i = 0;
    el.classList.add("fx-on");
    const show = (k: number) => {
      items.forEach((it, j) => it.classList.toggle("on", j === k));
      run(items[k], [{ opacity: 0, transform: "translateY(8px)" }, { opacity: 1, transform: "none" }], { duration: 500 });
    };
    show(0);
    timers.push(
      window.setInterval(() => {
        const cur = items[i];
        i = (i + 1) % items.length;
        const next = i;
        try {
          const a = cur.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translateY(-8px)" }], { duration: 500, fill: "forwards" });
          anims.push(a);
          a.onfinish = () => {
            a.cancel();
            show(next);
          };
        } catch {
          show(next);
        }
      }, every),
    );
    undo.push(() => {
      el.classList.remove("fx-on");
      items.forEach((it) => it.classList.remove("on"));
    });
  }

  // Vídeos dos mockups começam do início.
  for (const v of all("video")) {
    try {
      (v as unknown as HTMLVideoElement).currentTime = 0;
      (v as unknown as HTMLVideoElement).play().catch(() => {});
    } catch {
      /* nada */
    }
  }

  return () => {
    anims.forEach((a) => a.cancel());
    alive = false;
    timers.forEach((t) => clearInterval(t));
    undo.forEach((u) => u());
  };
}
