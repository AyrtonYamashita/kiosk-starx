"use client";

import { Toggle } from "@/components/Toggle";
import { useMemo, useState } from "react";
import { Braces, CircleCheck, CircleX, GripVertical, Globe, LayoutGrid, RefreshCw, ScanLine, ShieldCheck, Smartphone, X } from "lucide-react";
import type { CatalogApp } from "@/lib/api";
import type { Json } from "@/lib/api";

/**
 * Editor da configuração do kiosk (mesmo formato do app). Gera um JSON completo no campo oculto `name`.
 * O PIN nunca chega aqui: o servidor manda "<definido>" no lugar do hash.
 */

type Cfg = Record<string, Json>;
type PinMode = "device" | "keep" | "set" | "none";

const DEFAULTS: Cfg = {
  kiosk: { enabled: true, mode: "apps", app: null, apps: [], relaunchDelaySec: 3, web: { url: "", reloadOnErrorSec: 15, inactivityReturnSec: 0, allowZoom: true, reloadButton: false, idleLogoutMin: 0, idleLogoutScanMin: 0 } },
  display: {
    keepScreenOn: true,
    brightness: null,
    dimAfterSec: 0,
    lowBatteryPercent: 15,
    lowBatteryMessage: "Troque a bateria antes de continuar a operação.",
    orientation: "auto",
    showStatusBar: false,
  },
  appearance: { title: "", backgroundColor: "#070E1A", textColor: "#FFFFFF", columns: 4 },
  security: {
    exitCorner: "bottom_right",
    exitTaps: 5,
    allowNotifications: false,
    allowPowerMenu: true,
    disableLockScreen: true,
    blockFactoryReset: true,
    blockSafeBoot: true,
    blockUsbFileTransfer: false,
    blockDebugging: false,
    systemSettingsShortcuts: true,
    reportLocation: true,
  },
};

function deepMerge(base: Cfg, over: Cfg): Cfg {
  const out: Cfg = structuredClone(base);
  for (const [k, v] of Object.entries(over ?? {})) {
    if (v && typeof v === "object" && !Array.isArray(v) && out[k] && typeof out[k] === "object" && !Array.isArray(out[k])) out[k] = deepMerge(out[k], v);
    else out[k] = v;
  }
  return out;
}

function setPath(obj: Cfg, path: string, value: unknown): Cfg {
  const copy = structuredClone(obj);
  const keys = path.split(".");
  let cur = copy;
  for (const k of keys.slice(0, -1)) cur = cur[k] ??= {};
  cur[keys[keys.length - 1]] = value;
  return copy;
}

function initialPinMode(cfg: Cfg | null): PinMode {
  const sec = cfg?.security;
  if (!sec || !("pinHash" in sec)) return "device";
  if (sec.pinHash === null) return "none";
  return "keep";
}

/** Configuração editada → JSON enviado ao servidor (o PIN conforme o modo escolhido). */
function output(cfg: Cfg, pinMode: PinMode, pin: string): Cfg {
  const out = structuredClone(cfg);
  out.schema = 1;
  delete out.security.pin;
  delete out.security.pinHash;
  if (pinMode === "keep") out.security.pinHash = "<definido>";
  if (pinMode === "none") out.security.pinHash = null;
  if (pinMode === "set") out.security.pin = pin;
  return out;
}

// ---------------------------------------------------------------- ajustes de um aparelho (só o que difere do perfil)

const isObj = (v: unknown): v is Cfg => !!v && typeof v === "object" && !Array.isArray(v);

/** Folhas de `cur` diferentes de `base` (listas comparadas inteiras, como no merge do app). */
function diff(cur: unknown, base: unknown): unknown {
  if (isObj(cur) && isObj(base)) {
    const out: Cfg = {};
    for (const k of new Set([...Object.keys(cur), ...Object.keys(base)])) {
      if (!(k in cur)) continue;
      const d = diff(cur[k], base[k]);
      if (d !== undefined) out[k] = d;
    }
    return Object.keys(out).length ? out : undefined;
  }
  return JSON.stringify(cur) === JSON.stringify(base) ? undefined : cur;
}

function paths(obj: Cfg, prefix = ""): string[] {
  return Object.entries(obj).flatMap(([k, v]) => (isObj(v) ? paths(v, `${prefix}${k}.`) : [`${prefix}${k}`]));
}

function withoutPin(cfg: Cfg): Cfg {
  const c = structuredClone(cfg);
  delete c.schema;
  if (c.security) {
    delete c.security.pin;
    delete c.security.pinHash;
  }
  return c;
}

/** Nome legível de cada campo (para a lista "diferente do perfil"). */
const FIELD_LABEL: Record<string, string> = {
  "kiosk.enabled": "Kiosk ligado",
  "kiosk.mode": "Modo",
  "kiosk.app": "App único",
  "kiosk.apps": "Apps da grade",
  "kiosk.relaunchDelaySec": "Reabrir o app",
  "kiosk.web.url": "Site (URL)",
  "kiosk.web.reloadOnErrorSec": "Recarregar após erro",
  "kiosk.web.inactivityReturnSec": "Voltar à página inicial",
  "kiosk.web.idleLogoutMin": "Desconectar operador parado",
  "kiosk.web.idleLogoutScanMin": "Desconectar operador parado na bipagem",
  "kiosk.web.allowZoom": "Zoom",
  "kiosk.web.reloadButton": "Botão de recarregar",
  "display.keepScreenOn": "Manter a tela ligada",
  "display.brightness": "Brilho",
  "display.dimAfterSec": "Escurecer após inatividade",
  "display.lowBatteryPercent": "Aviso de bateria fraca",
  "display.lowBatteryMessage": "Mensagem de bateria fraca",
  "display.orientation": "Orientação",
  "display.showStatusBar": "Barra de status",
  "appearance.title": "Título",
  "appearance.backgroundColor": "Cor de fundo",
  "appearance.textColor": "Cor do texto",
  "appearance.columns": "Colunas da grade",
  "security.pin": "PIN",
  "security.pinHash": "PIN",
  "security.exitCorner": "Canto do gesto",
  "security.exitTaps": "Toques no canto",
  "security.reportLocation": "Enviar localização",
};

const TABS = ["Kiosk", "Tela", "Segurança", "JSON"] as const;
type Tab = (typeof TABS)[number];

/**
 * `base` (opcional): configuração do perfil. Com ela, o editor mostra perfil + `initial` (os ajustes do aparelho) e o
 * campo oculto recebe só o que difere do perfil — mudar o site de um aparelho grava só `kiosk.web.url`.
 */
export function ConfigEditor({
  name,
  initial,
  catalog,
  hasExistingPin,
  base,
  repo,
  managedField,
}: {
  name: string;
  initial: Cfg | null;
  catalog: CatalogApp[];
  hasExistingPin: boolean;
  base?: Cfg | null;
  /** apps do repositório (Cadastro · Apps): a lista dos modos App único e Grade de apps vem daqui */
  repo?: { packageName: string; label: string; version: string | null }[];
  /** nome do campo oculto com os apps gerenciados (perfil): os do repositório escolhidos no modo */
  managedField?: string;
}) {
  const overrideMode = base !== undefined;
  const baseFull = useMemo(() => withoutPin(deepMerge(DEFAULTS, base ?? {})), [base]);
  const [cfg, setCfg] = useState<Cfg>(() => {
    const start = deepMerge(DEFAULTS, overrideMode ? deepMerge(base ?? {}, initial ?? {}) : (initial ?? {}));
    delete start.schema;
    return start;
  });
  const [pinMode, setPinMode] = useState<PinMode>(() => initialPinMode(initial));
  const [pin, setPin] = useState("");
  const [tab, setTab] = useState<Tab>("Kiosk");
  const [jsonText, setJsonText] = useState("");
  const [jsonError, setJsonError] = useState<string | null>(null);

  const set = (path: string, value: unknown) => setCfg((c) => setPath(c, path, value));
  const full = useMemo(() => output(cfg, pinMode, pin), [cfg, pinMode, pin]);
  // ajustes do aparelho: só o que difere do perfil (o PIN só se for trocado/removido aqui)
  const changes = useMemo(() => {
    if (!overrideMode) return null;
    const d = (diff(withoutPin(cfg), baseFull) as Cfg | undefined) ?? {};
    if (pinMode !== "device") {
      d.security = { ...(d.security ?? {}) };
      if (pinMode === "set") d.security.pin = pin;
      if (pinMode === "none") d.security.pinHash = null;
      if (pinMode === "keep") d.security.pinHash = "<definido>";
    }
    return d;
  }, [overrideMode, cfg, baseFull, pinMode, pin]);
  const out = changes ?? full;
  const changedFields = changes ? [...new Set(paths(changes).map((p) => FIELD_LABEL[p] ?? p))] : [];
  const k = cfg.kiosk;
  const d = cfg.display;
  const a = cfg.appearance;
  const s = cfg.security;
  const labelOf = (p: string) => repo?.find((r) => r.packageName === p)?.label ?? catalog.find((c) => c.package === p)?.label ?? p;
  const userApps = catalog.filter((c) => !c.system);
  // lista dos modos App único e Grade: o repositório (perfil) ou, sem ele, os apps vistos nos aparelhos (ajustes do aparelho)
  const choices: { pkg: string; label: string; version: string | null }[] = repo
    ? repo.map((r) => ({ pkg: r.packageName, label: r.label, version: r.version }))
    : userApps.map((c) => ({ pkg: c.package, label: c.label ?? c.package, version: null }));
  const managed: string[] = !repo
    ? []
    : k.mode === "app"
      ? repo.some((r) => r.packageName === k.app)
        ? [k.app as string]
        : []
      : k.mode === "apps"
        ? (k.apps as string[]).filter((x) => repo.some((r) => r.packageName === x))
        : [];

  function jsonFromForm() {
    const view = structuredClone(full);
    if (view.security?.pin) view.security.pin = "••••";
    return JSON.stringify(view, null, 2);
  }
  function openTab(t: Tab) {
    if (t === "JSON") {
      setJsonText(jsonFromForm());
      setJsonError(null);
    }
    setTab(t);
  }

  function applyJson(text = jsonText, quiet = false) {
    try {
      const parsed = JSON.parse(text);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("precisa ser um objeto JSON");
      const next = deepMerge(DEFAULTS, parsed);
      delete next.schema;
      const sec = parsed.security ?? {};
      if (typeof sec.pin === "string" && sec.pin !== "••••") {
        setPinMode("set");
        setPin(sec.pin);
      } else if (!("pinHash" in sec) && !("pin" in sec)) setPinMode("device");
      else if (sec.pinHash === null) setPinMode("none");
      else if (sec.pinHash === "<definido>") setPinMode(hasExistingPin ? "keep" : "device");
      delete next.security.pin;
      delete next.security.pinHash;
      setCfg(next);
      setJsonError(null);
      if (!quiet) setTab("Kiosk");
    } catch (e) {
      if (!quiet) setJsonError((e as Error).message);
    }
  }

  /** Interruptor em linha: título e dica à esquerda, chave à direita (canvas "Perfis"). */
  const check = (path: string, label: string, hint?: string) => {
    const value = path.split(".").reduce((o: Json, key) => o?.[key], cfg);
    return (
      <label className="switch-row">
        <span className="switch-text">
          <span>{label}</span>
          {hint && <span className="muted small">{hint}</span>}
        </span>
        <Toggle checked={!!value} onCheckedChange={(v) => set(path, v)} />
      </label>
    );
  };
  /** Campo numérico com sufixo (segundos, colunas, toques) e a dica "0 = nunca". */
  const num = (path: string, label: string, suffix: string, opts: { min?: number; max?: number; never?: boolean; value?: number } = {}) => {
    const value = opts.value ?? (path.split(".").reduce((o: Json, key) => o?.[key], cfg) as number);
    return (
      <label className="cfg-field">
        {label}
        <span className="suffix-input">
          <input type="number" min={opts.min ?? 0} max={opts.max} value={value ?? 0} onChange={(e) => set(path, Number(e.target.value))} />
          <span aria-hidden>{suffix}</span>
        </span>
        {opts.never && <span className="muted small cfg-hint">0 = nunca</span>}
      </label>
    );
  };
  const MODES: { value: string; label: string; Icon: typeof Globe }[] = [
    { value: "web", label: "Site", Icon: Globe },
    { value: "app", label: "App único", Icon: Smartphone },
    { value: "apps", label: "Grade de apps", Icon: LayoutGrid },
  ];
  const TAB_ICON: Record<Tab, typeof Globe> = { Kiosk: ScanLine, Tela: Smartphone, Segurança: ShieldCheck, JSON: Braces };
  const CORNERS = [
    ["top_left", "Superior esquerdo"],
    ["top_right", "Superior direito"],
    ["bottom_left", "Inferior esquerdo"],
    ["bottom_right", "Inferior direito"],
  ] as const;
  const PIN_OPTIONS: { value: PinMode; label: string }[] = [
    { value: "device", label: overrideMode ? "Seguir o PIN do perfil" : "Não mexer no PIN dos aparelhos" },
    ...(hasExistingPin ? [{ value: "keep" as PinMode, label: "Manter o PIN definido" }] : []),
    { value: "set", label: hasExistingPin ? "Trocar o PIN" : "Definir um PIN" },
    { value: "none", label: "Sem PIN" },
  ];
  const liveJson = (() => {
    if (tab !== "JSON") return null;
    try {
      const v = JSON.parse(jsonText);
      return v && typeof v === "object" && !Array.isArray(v) ? null : "precisa ser um objeto JSON";
    } catch (e) {
      return (e as Error).message;
    }
  })();

  return (
    <div className="cfg-editor">
      <input type="hidden" name={name} value={JSON.stringify(out)} />
      {managedField && managed.map((m) => <input key={m} type="hidden" name={managedField} value={m} />)}
      {overrideMode && changedFields.length > 0 && (
        <div className="row small" style={{ gap: 8 }}>
          <span className="muted">
            Diferente do perfil: <strong style={{ color: "var(--ink)" }}>{changedFields.join(", ")}</strong>
          </span>
          <button
            type="button"
            className="link-button"
            onClick={() => {
              setCfg(structuredClone(baseFull));
              setPinMode("device");
              setPin("");
            }}
          >
            voltar tudo ao perfil
          </button>
        </div>
      )}
      <datalist id="catalog-apps">
        {userApps.map((c) => (
          <option key={c.package} value={c.package}>
            {c.label ?? c.package}
          </option>
        ))}
      </datalist>
      <div className="device-tabs-list cfg-tabs" role="tablist" aria-label="Seções da configuração">
        {TABS.map((t) => {
          const Icon = TAB_ICON[t];
          return (
            <button type="button" key={t} role="tab" aria-selected={t === tab} data-state={t === tab ? "active" : "inactive"} className="device-tab" onClick={() => openTab(t)}>
              <Icon size={16} strokeWidth={1.75} aria-hidden /> {t}
            </button>
          );
        })}
      </div>

      {tab === "Kiosk" && (
        <div className="cfg-grid">
          <div className="cfg-col">
            <section className="cfg-card">
              <h3>Geral</h3>
              {check("kiosk.enabled", "Modo kiosk", "Trava o aparelho no que o perfil define.")}
              <div className="cfg-field">
                <span>Modo</span>
                <div className="mode-buttons" role="radiogroup" aria-label="Modo do kiosk">
                  {MODES.map((m) => (
                    <button key={m.value} type="button" role="radio" aria-checked={k.mode === m.value} className={k.mode === m.value ? "on" : undefined} onClick={() => set("kiosk.mode", m.value)}>
                      <m.Icon size={18} strokeWidth={1.75} aria-hidden /> <span className="t-desk">{m.label}</span>
                      <span className="t-mob">{m.value === "app" ? "App" : m.value === "apps" ? "Grade" : m.label}</span>
                    </button>
                  ))}
                </div>
              </div>
              {num("kiosk.web.inactivityReturnSec", "Voltar à tela inicial após inatividade", "segundos", { max: 86400, never: true })}
            </section>
            {k.mode !== "web" && (
              <section className="cfg-card">
                <h3>Aparência</h3>
                <label className="cfg-field">
                  Título
                  <input value={a.title} maxLength={80} onChange={(e) => set("appearance.title", e.target.value)} />
                </label>
                {num("appearance.columns", "Colunas da grade", "colunas", { min: 2, max: 8 })}
                <div className="cfg-two">
                  <ColorField label="Cor de fundo" value={a.backgroundColor} onChange={(v) => set("appearance.backgroundColor", v)} />
                  <ColorField label="Cor do texto" value={a.textColor} onChange={(v) => set("appearance.textColor", v)} />
                </div>
              </section>
            )}
            {k.mode === "apps" && (
              <section className="cfg-card">
                <h3>Apps gerenciados</h3>
                <span className="muted small cfg-sub">Apps visíveis no kiosk, na ordem da grade.</span>
                <AppsList apps={k.apps} labelOf={labelOf} onChange={(v) => set("kiosk.apps", v)} />
              </section>
            )}
          </div>
          <div className="cfg-col">
            {k.mode === "web" && (
              <section className="cfg-card">
                <h3>Site</h3>
                <label className="cfg-field">
                  Endereço do site
                  <input className="mono" value={k.web.url} placeholder="https://…" onChange={(e) => set("kiosk.web.url", e.target.value.trim())} />
                </label>
                {num("kiosk.web.reloadOnErrorSec", "Recarregar após erro", "segundos", { max: 3600, never: true })}
                {check("kiosk.web.allowZoom", "Permitir zoom", "Deixa dar zoom com gesto de pinça.")}
                {check("kiosk.web.reloadButton", "Botão de recarregar a página", "Mostra um botão para recarregar no kiosk.")}
              </section>
            )}
            {k.mode === "app" && (
              <section className="cfg-card">
                <h3>Apps</h3>
                <span className="muted small cfg-sub">{repo ? "Aplicativos enviados em Cadastro · Apps." : "Aplicativos vistos nos aparelhos."}</span>
                <span className="section-label">
                  {repo ? "Repositório" : "Aparelhos"} · {choices.length} {choices.length === 1 ? "app" : "apps"}
                </span>
                <ul className="app-checklist" role="radiogroup" aria-label="App do kiosk">
                  {choices.map((c) => {
                    const on = k.app === c.pkg;
                    return (
                      <li key={c.pkg}>
                        <label className={on ? "on" : undefined}>
                          <input type="radio" name={`${name}-app`} checked={on} onChange={() => set("kiosk.app", c.pkg)} />
                          <span className="app-initial" aria-hidden>
                            {c.label.slice(0, 1).toUpperCase()}
                          </span>
                          <span className="app-name">
                            <span>{c.label}</span>
                            <span className="mono small muted">{c.pkg}</span>
                          </span>
                          {c.version && <span className="mono small muted app-version">v{c.version}</span>}
                        </label>
                      </li>
                    );
                  })}
                  {choices.length === 0 && <li className="muted small">{repo ? "O repositório está vazio: envie APKs em Cadastro · Apps." : "Nenhum app visto nos aparelhos ainda."}</li>}
                </ul>
                {k.app && !choices.some((c) => c.pkg === k.app) && (
                  <span className="muted small cfg-hint">
                    App atual fora da lista: <span className="mono">{k.app}</span>
                  </span>
                )}
                {num("kiosk.relaunchDelaySec", "Reabrir o app depois de fechar", "segundos", { max: 300, never: true })}
              </section>
            )}
            {k.mode === "apps" && (
              <section className="cfg-card">
                <h3>Apps</h3>
                <span className="muted small cfg-sub">Selecione um ou mais aplicativos.</span>
                <span className="section-label">
                  {repo ? "Repositório" : "Aparelhos"} · {choices.length} {choices.length === 1 ? "app" : "apps"} · marque os que entram na grade
                </span>
                <ul className="app-checklist">
                  {choices.map((c) => {
                    const on = k.apps.includes(c.pkg);
                    return (
                      <li key={c.pkg}>
                        <label className={on ? "on" : undefined}>
                          <input type="checkbox" checked={on} onChange={() => set("kiosk.apps", on ? k.apps.filter((x: string) => x !== c.pkg) : [...k.apps, c.pkg])} />
                          <span className="app-initial" aria-hidden>
                            {c.label.slice(0, 1).toUpperCase()}
                          </span>
                          <span className="app-name">
                            <span>{c.label}</span>
                            <span className="mono small muted">{c.pkg}</span>
                          </span>
                          {c.version && <span className="mono small muted app-version">v{c.version}</span>}
                        </label>
                      </li>
                    );
                  })}
                  {choices.length === 0 && <li className="muted small">{repo ? "O repositório está vazio: envie APKs em Cadastro · Apps." : "Nenhum app visto nos aparelhos ainda."}</li>}
                </ul>
                {num("kiosk.relaunchDelaySec", "Reabrir o app depois de fechar", "segundos", { max: 300, never: true })}
              </section>
            )}
          </div>
        </div>
      )}

      {tab === "Tela" && (
        <div className="cfg-grid">
          <div className="cfg-col">
            <section className="cfg-card">
              <h3>Tela</h3>
              {check(
                "display.keepScreenOn",
                "Manter a tela ligada",
                k.mode === "web" ? "No modo site a tela fica sempre ligada (app 0.5.5+), para não perder a conexão." : "Impede que o aparelho apague a tela.",
              )}
              {check("display.showStatusBar", "Barra de status", "Mostra a barra do Android no topo.")}
              <span title="Sem toque por esse tempo, o brilho cai para 1%; a tela nunca apaga e o primeiro toque devolve o brilho.">
                {num("display.dimAfterSec", "Escurecer após inatividade", "segundos", { max: 86400, never: true, value: d.dimAfterSec ?? 0 })}
              </span>
              <div className="cfg-field">
                <span>Orientação da tela</span>
                <div className="mode-buttons" role="group" aria-label="Orientação da tela">
                  {(
                    [
                      ["auto", "Automática"],
                      ["portrait", "Retrato"],
                      ["landscape", "Paisagem"],
                    ] as const
                  ).map(([v, label]) => (
                    <button key={v} type="button" aria-pressed={d.orientation === v} onClick={() => set("display.orientation", v)}>
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </section>
            <section className="cfg-card">
              <h3>Brilho</h3>
              <label className="switch-row">
                <span className="switch-text">
                  <span>Brilho fixo</span>
                  <span className="muted small">Mantém o brilho no valor abaixo.</span>
                </span>
                <Toggle checked={d.brightness !== null} onCheckedChange={(v) => set("display.brightness", v ? 80 : null)} />
              </label>
              {d.brightness !== null && (
                <div className="cfg-field">
                  <span>Nível do brilho</span>
                  <span className="range-row">
                    <input type="range" min={0} max={100} value={d.brightness} aria-label="Brilho" onChange={(e) => set("display.brightness", Number(e.target.value))} />
                    <span className="range-value">{d.brightness}%</span>
                  </span>
                </div>
              )}
            </section>
          </div>
          <div className="cfg-col">
            <section className="cfg-card">
              <h3>Bateria</h3>
              <span title="Sem carregar e com a bateria nesse nível, o aviso abre por cima de qualquer tela; repete a cada 5% a menos e fecha ao começar a carregar.">
                {num("display.lowBatteryPercent", "Avisar quando a bateria estiver fraca", "%", { max: 50, never: true, value: d.lowBatteryPercent ?? 15 })}
              </span>
              <label className="cfg-field">
                Mensagem de aviso
                <input value={d.lowBatteryMessage ?? ""} maxLength={200} onChange={(e) => set("display.lowBatteryMessage", e.target.value)} />
              </label>
            </section>
          </div>
        </div>
      )}

      {tab === "Segurança" && (
        <div className="cfg-grid">
          <div className="cfg-col">
            <section className="cfg-card">
              <h3>PIN de administrador</h3>
              <div className="radio-list" role="radiogroup" aria-label="PIN de administrador">
                {PIN_OPTIONS.map((o) => (
                  <label key={o.value} className={pinMode === o.value ? "on" : undefined}>
                    <input type="radio" name={`${name}-pin`} checked={pinMode === o.value} onChange={() => setPinMode(o.value)} />
                    {o.label}
                  </label>
                ))}
              </div>
              {pinMode === "set" && (
                <label className="cfg-field">
                  PIN
                  <input type="password" autoComplete="new-password" value={pin} minLength={4} maxLength={32} required onChange={(e) => setPin(e.target.value)} />
                  <span className="muted small cfg-hint">De 4 a 32 caracteres; só números abre o teclado numérico.</span>
                </label>
              )}
            </section>
            <section className="cfg-card">
              <h3>Gesto de administrador</h3>
              <span className="muted small cfg-sub">Toques seguidos no canto abrem a área do administrador.</span>
              <div className="cfg-field">
                <span>Canto do gesto</span>
                <div className="corner-buttons" role="radiogroup" aria-label="Canto do gesto">
                  {CORNERS.map(([v, label]) => (
                    <button key={v} type="button" role="radio" aria-checked={s.exitCorner === v} className={s.exitCorner === v ? "on" : undefined} onClick={() => set("security.exitCorner", v)}>
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              {num("security.exitTaps", "Toques no canto", "toques", { min: 3, max: 10 })}
            </section>
          </div>
          <div className="cfg-col">
            <section className="cfg-card">
              <h3>Durante o kiosk</h3>
              {check("security.allowNotifications", "Notificações")}
              {check("security.allowPowerMenu", "Menu do botão de energia")}
              {check("security.disableLockScreen", "Desativar tela de bloqueio")}
              {check("security.systemSettingsShortcuts", "Atalhos do Android na administração")}
              {check("security.reportLocation", "Enviar localização ao painel")}
            </section>
            <section className="cfg-card">
              <h3>Restrições do aparelho</h3>
              {check("security.blockFactoryReset", "Bloquear reset de fábrica")}
              {check("security.blockSafeBoot", "Bloquear modo de segurança")}
              {check("security.blockUsbFileTransfer", "Bloquear transferência via USB")}
              {check("security.blockDebugging", "Bloquear depuração USB")}
            </section>
          </div>
        </div>
      )}

      {tab === "JSON" && (
        <section className="cfg-card">
          <h3>Configuração completa</h3>
          <span className="muted small cfg-sub">Todas as abas em um só JSON. Editar aqui atualiza o formulário, e o contrário também.</span>
          {/* canvas "Perfil-json": editor com números de linha que cresce com o conteúdo; cada edição válida vai para o formulário */}
          <div className="json-editor">
            <span className="json-lines" aria-hidden>
              {jsonText.split("\n").map((_, i) => (
                <span key={i}>{i + 1}</span>
              ))}
            </span>
            <textarea
              className="mono"
              rows={Math.max(8, jsonText.split("\n").length)}
              value={jsonText}
              onChange={(e) => {
                setJsonText(e.target.value);
                applyJson(e.target.value, true);
              }}
              spellCheck={false}
              wrap="off"
              aria-label="Configuração em JSON"
            />
          </div>
          <div className="json-foot">
            {liveJson ? (
              <span className="state bad">
                <CircleX size={16} strokeWidth={2} aria-hidden /> JSON inválido: {liveJson}
              </span>
            ) : (
              <span className="state good">
                <CircleCheck size={16} strokeWidth={2} aria-hidden /> JSON válido
              </span>
            )}
            <span className="json-actions">
              <button
                type="button"
                disabled={!!liveJson}
                onClick={() => {
                  try {
                    setJsonText(JSON.stringify(JSON.parse(jsonText), null, 2));
                  } catch {}
                }}
              >
                <Braces size={16} strokeWidth={1.75} aria-hidden /> Formatar
              </button>
              <button type="button" onClick={() => setJsonText(jsonFromForm())}>
                <RefreshCw size={16} strokeWidth={1.75} aria-hidden /> Refazer do formulário
              </button>
            </span>
          </div>
          {jsonError && <div className="alert error">JSON inválido: {jsonError}</div>}
        </section>
      )}
    </div>
  );
}

function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="cfg-field">
      {label}
      <span className="color-input">
        <input type="color" value={value.slice(0, 7)} onChange={(e) => onChange(e.target.value.toUpperCase())} aria-label={`${label} (seletor)`} />
        <input value={value} onChange={(e) => onChange(e.target.value.trim())} className="mono" />
      </span>
    </label>
  );
}

function AppsList({ apps, labelOf, onChange }: { apps: string[]; labelOf: (p: string) => string; onChange: (v: string[]) => void }) {
  const [drag, setDrag] = useState<number | null>(null);
  const move = (from: number, to: number) => {
    if (to < 0 || to >= apps.length || from === to) return;
    const next = [...apps];
    const [it] = next.splice(from, 1);
    next.splice(to, 0, it);
    onChange(next);
  };
  if (apps.length === 0) return <span className="muted small">Nenhum app na grade: marque os apps na lista ao lado.</span>;
  return (
    <ol className="grid-apps">
      {apps.map((p, i) => (
        <li
          key={p}
          className={drag === i ? "dragging" : undefined}
          onDragOver={(e) => {
            e.preventDefault();
            if (drag !== null && drag !== i) {
              move(drag, i);
              setDrag(i);
            }
          }}
          onDrop={(e) => e.preventDefault()}
        >
          <span
            className="grid-apps-grip"
            draggable
            tabIndex={0}
            role="button"
            aria-label={`Mover ${labelOf(p)} (setas para cima e para baixo)`}
            onDragStart={(e) => {
              setDrag(i);
              e.dataTransfer.effectAllowed = "move";
            }}
            onDragEnd={() => setDrag(null)}
            onKeyDown={(e) => {
              if (e.key === "ArrowUp") {
                e.preventDefault();
                move(i, i - 1);
              }
              if (e.key === "ArrowDown") {
                e.preventDefault();
                move(i, i + 1);
              }
            }}
          >
            <GripVertical size={16} strokeWidth={1.75} aria-hidden />
          </span>
          <span className="grid-apps-n mono small">{i + 1}</span>
          <span className="app-initial" aria-hidden>
            {labelOf(p).slice(0, 1).toUpperCase()}
          </span>
          <span className="app-name">
            <span>{labelOf(p)}</span>
            <span className="mono small muted">{p}</span>
          </span>
          <button type="button" className="icon-btn" onClick={() => onChange(apps.filter((x) => x !== p))} aria-label={`Tirar ${labelOf(p)} da grade`} title="Tirar da grade">
            <X size={18} strokeWidth={1.75} aria-hidden />
          </button>
        </li>
      ))}
    </ol>
  );
}
