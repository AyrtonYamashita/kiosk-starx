/*
  Preferências de acessibilidade (Minha conta > Acessibilidade). Valem para este navegador: ficam no armazenamento
  local e viram atributos no <html>, que o DS lê (foundation.css). O script A11Y_SCRIPT aplica antes de pintar a tela.
*/

export type A11yPrefs = {
  density: "compact" | "default" | "comfortable";
  text: "default" | "large" | "xlarge";
  contrast: boolean;
  motion: boolean;
  statusText: boolean;
  focus: boolean;
  announce: boolean;
  touch: boolean;
};

export const A11Y_DEFAULTS: A11yPrefs = {
  density: "default",
  text: "default",
  contrast: false,
  motion: false,
  statusText: false,
  focus: false,
  announce: true,
  touch: false,
};

export const A11Y_KEY = "sentinel.acessibilidade";

/** Preferência → atributo do <html> (sem atributo = padrão). */
function attrs(p: A11yPrefs): Record<string, string | null> {
  return {
    "data-density": p.density === "default" ? null : p.density,
    "data-text": p.text === "default" ? null : p.text,
    "data-contrast": p.contrast ? "high" : null,
    "data-motion": p.motion ? "reduced" : null,
    "data-status-text": p.statusText ? "on" : null,
    "data-focus": p.focus ? "strong" : null,
    "data-announce": p.announce ? null : "off",
    "data-touch": p.touch ? "large" : null,
  };
}

export function readA11y(): A11yPrefs {
  try {
    const raw = localStorage.getItem(A11Y_KEY);
    return raw ? { ...A11Y_DEFAULTS, ...(JSON.parse(raw) as Partial<A11yPrefs>) } : A11Y_DEFAULTS;
  } catch {
    return A11Y_DEFAULTS;
  }
}

export function applyA11y(p: A11yPrefs) {
  const html = document.documentElement;
  for (const [k, v] of Object.entries(attrs(p))) {
    if (v === null) html.removeAttribute(k);
    else html.setAttribute(k, v);
  }
}

export function saveA11y(p: A11yPrefs) {
  try {
    localStorage.setItem(A11Y_KEY, JSON.stringify(p));
  } catch {
    // armazenamento bloqueado: vale só até recarregar
  }
  applyA11y(p);
}

/** Aplica as preferências guardadas antes da primeira pintura (vai num <script> no <head>). */
export const A11Y_SCRIPT = `(function(){try{var p=JSON.parse(localStorage.getItem(${JSON.stringify(A11Y_KEY)})||"{}"),h=document.documentElement;
if(p.density&&p.density!=="default")h.setAttribute("data-density",p.density);
if(p.text&&p.text!=="default")h.setAttribute("data-text",p.text);
if(p.contrast)h.setAttribute("data-contrast","high");
if(p.motion)h.setAttribute("data-motion","reduced");
if(p.statusText)h.setAttribute("data-status-text","on");
if(p.focus)h.setAttribute("data-focus","strong");
if(p.announce===false)h.setAttribute("data-announce","off");
if(p.touch)h.setAttribute("data-touch","large");}catch(e){}})();`;
