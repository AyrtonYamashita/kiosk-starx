"use client";

import { useActionToast } from "@/components/Toasts";
import { useConfirm } from "@/components/ConfirmDialog";
import { FilterSheet } from "@/components/FilterSheet";
import { PageHeader } from "@/components/PageHeader";
import Link from "@/components/Link";
import { useActionState, useMemo, useRef, useState } from "react";
import { CircleCheck, Info, Search, X } from "lucide-react";
import { useMediaQuery } from "@/lib/client";
import { bulkAssignProfile, sendCommand } from "@/lib/actions";
import type { DeviceKind, DeviceSummary, Profile } from "@/lib/api";
import { ago, configStatusLabel, networkLabel } from "@/lib/format";
import {
  AppVersion,
  BATTERY_LEVELS,
  BatteryGlyph,
  BatteryLevel,
  KioskMode,
  WIFI_LEVELS,
  WifiGlyph,
  CellGlyph,
  CellSignal,
  cellLevel,
  WifiLevel,
  WifiOff,
  batteryLevel,
  wifiLevel,
} from "@/components/StatusIcons";

function BulkCommand({ ids, repo }: { ids: string[]; repo: { packageName: string; label: string }[] }) {
  const ask = useConfirm();
  const [state, action, pending] = useActionState(sendCommand, undefined);
  useActionToast(state);
  const [type, setType] = useState("");
  return (
    <form
      action={action}
      onSubmit={(e) => {
        if (type === "reboot")
          ask.submit(e, { title: `Reiniciar ${ids.length} aparelho(s)?`, message: "Os aparelhos selecionados reiniciam na hora.", confirmLabel: "Reiniciar", danger: true });
      }}
      className="row"
    >
      {ids.map((id) => (
        <input key={id} type="hidden" name="deviceId" value={id} />
      ))}
      <select name="type" required value={type} onChange={(e) => setType(e.target.value)} style={{ width: "auto", minWidth: "min(100%, 200px)", maxWidth: "100%" }}>
        <option value="" disabled>
          Enviar comando…
        </option>
        <option value="lock">Bloquear tela</option>
        <option value="reload">Recarregar kiosk</option>
        <option value="screenshot">Capturar tela</option>
        <option value="message">Mensagem</option>
        <option value="install_app">Instalar app (mais nova)</option>
        <option value="reboot">Reiniciar</option>
      </select>
      {type === "message" && <input name="text" required maxLength={1000} placeholder="Mensagem (fica na tela até tocarem em OK)" style={{ width: "auto", minWidth: "min(100%, 280px)", maxWidth: "100%" }} />}
      {type === "install_app" && (
        <select name="app" required defaultValue="" style={{ width: "auto", minWidth: "min(100%, 200px)", maxWidth: "100%" }}>
          <option value="" disabled>
            {repo.length ? "App…" : "repositório vazio"}
          </option>
          {repo.map((a) => (
            <option key={a.packageName} value={a.packageName}>
              {a.label}
            </option>
          ))}
        </select>
      )}
      <button disabled={pending || !type}>Enviar</button>
      {state?.error && <span className="alert error small">{state.error}</span>}
    </form>
  );
}

const modelOf = (d: DeviceSummary) => [d.manufacturer, d.model].filter(Boolean).join(" ") || "sem modelo";
const netOf = (d: DeviceSummary) => (d.network ? (d.network.type === "wifi" ? d.network.ssid ?? "(rede oculta)" : networkLabel[d.network.type] ?? d.network.type) : "sem rede");
const rssiOf = (d: DeviceSummary) => (d.network?.type === "wifi" ? d.network.rssi : null);
/** Faixa do sinal (0 = excelente a 4 = crítico), no Wi-Fi ou nos dados móveis; null sem leitura. */
const signalOf = (d: DeviceSummary) => {
  const r = rssiOf(d);
  if (r != null) return wifiLevel(r);
  const level = d.network?.type === "cellular" ? d.network.cellular?.level : null;
  return level == null ? null : cellLevel(level);
};
const kioskOn = (d: DeviceSummary) => !!(d.kioskEnabled && d.kioskActive !== false);

/** Pessoa do aparelho: no coletor, o usuário logado no SSW; no celular, o responsável atribuído no painel. */
const personOf = (d: DeviceSummary) => (d.kind === "phone" ? d.assignee : d.loggedUser);

/** Busca: serial, usuário/responsável, perfil (e nome, modelo, rede, IP e MAC). */
function haystack(d: DeviceSummary) {
  const n = d.network;
  return [d.name, d.serial, personOf(d), d.profileName, modelOf(d), n?.mac, n?.ip, d.lastIp, n?.ssid].filter(Boolean).join(" ").toLowerCase();
}

type Status = "online" | "offline" | "kiosk";
type Filters = { q: string; status: Status[]; wifi: number[]; battery: number[]; user: string; profile: string; model: string; net: string; version: string };
const DEFAULTS: Filters = { q: "", status: [], wifi: [], battery: [], user: "", profile: "", model: "", net: "", version: "" };
const NONE = "__none__";
/** toque longo que seleciona um aparelho no celular */
const LONG_PRESS_MS = 450;

function passes(d: DeviceSummary, f: Filters, q: string) {
  const conn = f.status.filter((s) => s !== "kiosk");
  if (conn.length && !conn.includes(d.online ? "online" : "offline")) return false;
  if (f.status.includes("kiosk") && !kioskOn(d)) return false;
  // -1 nos filtros de sinal e bateria: "Offline" e "Sem bateria" (sem leitura)
  if (f.wifi.length) {
    const lv = !d.online ? -1 : signalOf(d);
    if (lv == null || !f.wifi.includes(lv)) return false;
  }
  if (f.battery.length) {
    const b = d.battery?.level;
    if (!f.battery.includes(b == null ? -1 : batteryLevel(b))) return false;
  }
  if (f.user && (personOf(d) ?? NONE) !== f.user) return false;
  if (f.profile && (d.profileId ?? NONE) !== f.profile) return false;
  if (f.model && modelOf(d) !== f.model) return false;
  if (f.net && netOf(d) !== f.net) return false;
  if (f.version && (d.appVersion ?? NONE) !== f.version) return false;
  return !q || haystack(d).includes(q);
}

/** Lista de opções de um <select> de filtro a partir dos aparelhos, com contagem e "sem ..." no fim. */
function options(devices: DeviceSummary[], key: (d: DeviceSummary) => string | null, label: (k: string) => string, none: string) {
  const m = new Map<string, number>();
  devices.forEach((d) => {
    const k = key(d) ?? NONE;
    m.set(k, (m.get(k) ?? 0) + 1);
  });
  const named = [...m].filter(([k]) => k !== NONE).map(([k, n]) => ({ key: k, label: label(k), count: n }));
  named.sort((a, b) => a.label.localeCompare(b.label, "pt-BR", { numeric: true }));
  return m.has(NONE) ? [...named, { key: NONE, label: none, count: m.get(NONE)! }] : named;
}

function SelectFilter({ title, all, value, opts, onChange }: { title: string; all: string; value: string; opts: { key: string; label: string; count: number }[]; onChange: (v: string) => void }) {
  if (opts.length === 0) return null;
  return (
    <label className="filter-field">
      <span className="section-label">{title}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">{all}</option>
        {opts.map((o) => (
          <option key={o.key} value={o.key}>
            {o.label} ({o.count})
          </option>
        ))}
      </select>
    </label>
  );
}

/** Legenda dos ícones: popover ao passar o mouse ou focar o (i) ao lado do título; no toque, abre e fecha ao tocar. */
function IconLegend({ phones }: { phones: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <span className={`legend${open ? " open" : ""}`} onMouseLeave={() => setOpen(false)}>
      <button type="button" className="legend-btn" aria-label="Legenda dos ícones" aria-expanded={open} aria-controls="legend-pop" onClick={() => setOpen((o) => !o)}>
        <Info size={18} strokeWidth={1.75} aria-hidden />
      </button>
      <div id="legend-pop" className="legend-pop" role="dialog" aria-label="Legenda dos ícones">
        <div className="legend-head">
          <strong>Legenda</strong>
          <button type="button" className="legend-close" aria-label="Fechar legenda" onClick={() => setOpen(false)}>
            <X size={18} strokeWidth={1.75} aria-hidden />
          </button>
        </div>
        <p className="section-label">Sinal do Wi-Fi</p>
        <ul>
          {WIFI_LEVELS.map((l, i) => (
            <li key={l.id}>
              <WifiGlyph level={i} />
              <span>{l.label}</span>
              <span className="mono muted">{l.range}</span>
            </li>
          ))}
        </ul>
        {phones && (
          <>
            <p className="section-label">Dados móveis (3G, 4G, 5G)</p>
            <ul>
              {WIFI_LEVELS.map((l, i) => (
                <li key={l.id}>
                  <CellGlyph level={i} />
                  <span>{l.label}</span>
                </li>
              ))}
            </ul>
          </>
        )}
        <p className="section-label">Bateria</p>
        <ul>
          {BATTERY_LEVELS.map((l, i) => (
            <li key={l.id}>
              <BatteryGlyph level={i} />
              <span>{l.label}</span>
              <span className="muted">{l.range}</span>
            </li>
          ))}
        </ul>
        <p className="section-label">Outros</p>
        <ul>
          <li>
            <WifiOff />
            <span>Offline</span>
            <span className="muted">sem contato com o painel</span>
          </li>
          <li>
            <KioskMode />
            <span>Em modo kiosk</span>
            <span className="muted">aparelho travado no kiosk</span>
          </li>
          <li>
            <span className="legend-ver mono app-outdated">0.4.3</span>
            <span>Versão desatualizada</span>
            <span className="muted">app atrás da versão atual</span>
          </li>
        </ul>
      </div>
    </span>
  );
}

export function DevicesTable({
  kind,
  tabs,
  devices,
  profiles,
  repo,
  current,
}: {
  /** aba: coletores ou celulares (a lista já vem só deste tipo) */
  kind: DeviceKind;
  /** abas Coletores / Celulares, abaixo do título */
  tabs: React.ReactNode;
  devices: DeviceSummary[];
  profiles: Pick<Profile, "id" | "name">[];
  repo: { packageName: string; label: string }[];
  /** versão atual do app do kiosk e o código de cada versão vista nos aparelhos (para a versão desatualizada em âmbar) */
  current: { versionName: string; versionCode: number; codes: Record<string, number> } | null;
}) {
  const [f, setF] = useState<Filters>(DEFAULTS);
  // painel de filtros (desktop): sempre à esquerda da tabela (canvas "Painel · com filtros"); o menu lateral começa
  // recolhido nesta tela (BRAND), mas expandir não esconde os filtros.
  const set = (patch: Partial<Filters>) => setF((cur) => ({ ...cur, ...patch }));
  const toggleIn = <T,>(arr: T[], v: T) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [state, action, pending] = useActionState(bulkAssignProfile, undefined);
  useActionToast(state);

  const outdated = (d: DeviceSummary) => {
    if (!current || !d.appVersion) return false;
    const code = current.codes[d.appVersion];
    return code !== undefined ? code < current.versionCode : false;
  };

  const opts = useMemo(() => {
    const profileName = new Map(profiles.map((p) => [p.id, p.name]));
    return {
      counts: {
        online: devices.filter((d) => d.online).length,
        offline: devices.filter((d) => !d.online).length,
        kiosk: devices.filter(kioskOn).length,
      },
      user: options(devices, personOf, (k) => k, kind === "phone" ? "Sem responsável" : "Sem usuário"),
      profile: options(devices, (d) => d.profileId, (k) => profileName.get(k) ?? "perfil removido", "Sem perfil"),
      model: options(devices, modelOf, (k) => k, "sem modelo"),
      net: options(devices, netOf, (k) => k, "sem rede"),
      version: options(devices, (d) => d.appVersion, (k) => k, "sem versão"),
    };
  }, [devices, profiles]);

  const list = useMemo(() => {
    const q = f.q.trim().toLowerCase();
    return devices.filter((d) => passes(d, f, q));
  }, [devices, f]);

  const changed = JSON.stringify(f) !== JSON.stringify(DEFAULTS);
  const all = list.length > 0 && list.every((d) => selected.has(d.id));
  const toggle = (id: string) =>
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  /*
    Celular (abaixo de 768 px): sem caixa de seleção à vista. Tocar e segurar um card seleciona; com algo
    selecionado, um toque simples marca/desmarca e não abre o aparelho. No desktop: caixas na primeira coluna.
  */
  const narrow = useMediaQuery("(max-width: 767.98px)");
  const press = useRef<{ timer: number; x: number; y: number } | null>(null);
  const longPressed = useRef(false);
  const cancelPress = () => {
    if (press.current) window.clearTimeout(press.current.timer);
    press.current = null;
  };
  const rowPress = (id: string) =>
    narrow
      ? {
          onPointerDown: (e: React.PointerEvent) => {
            longPressed.current = false;
            if (e.button !== 0) return;
            cancelPress();
            const { clientX: x, clientY: y } = e;
            press.current = {
              x,
              y,
              timer: window.setTimeout(() => {
                press.current = null;
                longPressed.current = true;
                toggle(id);
                navigator.vibrate?.(12);
              }, LONG_PRESS_MS),
            };
          },
          onPointerMove: (e: React.PointerEvent) => {
            const p = press.current;
            if (p && Math.hypot(e.clientX - p.x, e.clientY - p.y) > 10) cancelPress();
          },
          onPointerUp: cancelPress,
          onPointerCancel: cancelPress,
          onPointerLeave: cancelPress,
          onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
          onClickCapture: (e: React.MouseEvent) => {
            if (longPressed.current) {
              longPressed.current = false;
              e.preventDefault();
              e.stopPropagation();
            } else if (selected.size > 0) {
              e.preventDefault();
              e.stopPropagation();
              toggle(id);
            }
          },
        }
      : {};

  const statusOpts: { key: Status; label: string; count: number }[] = [
    { key: "online", label: "Online", count: opts.counts.online },
    { key: "offline", label: "Offline", count: opts.counts.offline },
    { key: "kiosk", label: "Em modo kiosk", count: opts.counts.kiosk },
  ];

  // os mesmos filtros (mesmo estado) no painel lateral do desktop e na folha de baixo do celular
  const filters = (
    <>
      <label className="filter-field">
        <span className="section-label">Busca</span>
        <span className="dev-search">
          <Search size={16} strokeWidth={1.75} aria-hidden />
          <input type="search" value={f.q} onChange={(e) => set({ q: e.target.value })} placeholder={kind === "phone" ? "Serial ou responsável" : "Serial, usuário ou perfil"} />
        </span>
      </label>
      <fieldset className="filter-group">
        <legend className="section-label">Status</legend>
        {statusOpts.map((o) => (
          <label key={o.key} className="check-label dev-check">
            <input type="checkbox" checked={f.status.includes(o.key)} onChange={() => set({ status: toggleIn(f.status, o.key) })} />
            <span className="dev-check-label">{o.label}</span>
            <span className="dev-check-count">{o.count}</span>
          </label>
        ))}
      </fieldset>
      <fieldset className="filter-group">
        <legend className="section-label">{kind === "phone" ? "Sinal (Wi-Fi ou dados)" : "Sinal do Wi-Fi"}</legend>
        <div className="icon-toggles">
          {WIFI_LEVELS.map((l, i) => (
            <button key={l.id} type="button" className="icon-toggle" aria-pressed={f.wifi.includes(i)} title={`${l.label} (${l.range})`} onClick={() => set({ wifi: toggleIn(f.wifi, i) })}>
              <WifiGlyph level={i} size={20} />
            </button>
          ))}
          <button type="button" className="icon-toggle" aria-pressed={f.wifi.includes(-1)} title="Offline (sem contato recente)" onClick={() => set({ wifi: toggleIn(f.wifi, -1) })}>
            <WifiOff size={20} label="Offline" />
          </button>
        </div>
      </fieldset>
      <fieldset className="filter-group">
        <legend className="section-label">Bateria</legend>
        <div className="icon-toggles">
          {BATTERY_LEVELS.map((l, i) => (
            <button key={l.id} type="button" className="icon-toggle" aria-pressed={f.battery.includes(i)} title={`${l.label} (${l.range})`} onClick={() => set({ battery: toggleIn(f.battery, i) })}>
              <BatteryGlyph level={i} size={20} />
            </button>
          ))}
          <button type="button" className="icon-toggle" aria-pressed={f.battery.includes(-1)} title="Sem bateria (o aparelho não informou a carga)" onClick={() => set({ battery: toggleIn(f.battery, -1) })}>
            <BatteryGlyph level={null} size={20} label="Sem bateria" />
          </button>
        </div>
      </fieldset>
      <SelectFilter title={kind === "phone" ? "Responsável" : "Colaborador"} all="Todos" value={f.user} opts={opts.user} onChange={(v) => set({ user: v })} />
      <SelectFilter title="Perfil" all="Todos" value={f.profile} opts={opts.profile} onChange={(v) => set({ profile: v })} />
      <SelectFilter title="Modelo" all="Todos" value={f.model} opts={opts.model} onChange={(v) => set({ model: v })} />
      <SelectFilter title="Rede" all="Todas" value={f.net} opts={opts.net} onChange={(v) => set({ net: v })} />
      <SelectFilter title="Versão do app" all="Todas" value={f.version} opts={opts.version} onChange={(v) => set({ version: v })} />
    </>
  );
  const activeFilters =
    f.status.length + f.wifi.length + f.battery.length + [f.user, f.profile, f.model, f.net, f.version].filter(Boolean).length + (f.q.trim() ? 1 : 0);

  // atalhos do celular (chips): Todos, Online, Offline, Em modo kiosk
  const chip = (key: Status | "all", label: string) => {
    const on = key === "all" ? f.status.length === 0 : f.status.length === 1 && f.status[0] === key;
    return (
      <button key={key} type="button" className="chip" aria-pressed={on} onClick={() => set({ status: key === "all" ? [] : [key] })}>
        {label}
      </button>
    );
  };

  const connection = (d: DeviceSummary) => {
    if (!d.online) return <span className="conn bad"><WifiOff /> <span>Offline</span></span>;
    const r = rssiOf(d);
    if (r != null) return <span className="conn"><WifiLevel dbm={r} /> <span className="mono small">{String(r).replace("-", "−")} dBm</span></span>;
    if (d.network?.type === "cellular") return <span className="conn"><CellSignal cell={d.network.cellular} /></span>;
    return <span className="conn muted">{d.network ? networkLabel[d.network.type] ?? d.network.type : "—"}</span>;
  };

  return (
    <>
      <div className="dev-layout">
        <aside className="dev-filters" id="dev-filtros-painel" aria-label="Filtros">
          <div className="dev-filters-head">
            <h2>Filtros</h2>
            <button type="button" className="link-button strong" onClick={() => setF(DEFAULTS)} disabled={!changed}>
              Limpar
            </button>
          </div>
          {filters}
        </aside>

        <div className="stack dev-main">
          <PageHeader
            title="Aparelhos"
            themeFirst
            aside={
              <>
                <IconLegend phones={kind === "phone"} />
                <span className="mono-count" aria-live="polite">
                  {list.length} de {devices.length}
                </span>
              </>
            }
            actions={
              <>
                <Link href="/enroll" className="button primary">
                  Cadastrar aparelho
                </Link>
              </>
            }
          />
          {tabs}
          <div className="chips dev-chips" role="group" aria-label="Status">
            {chip("all", "Todos")}
            {chip("online", "Online")}
            {chip("offline", "Offline")}
            {chip("kiosk", "Em modo kiosk")}
            <FilterSheet
              id="dev-filtros"
              count={activeFilters}
              inline
              footer={
                <button type="button" className="primary" data-sheet-close>
                  Ver {list.length} {list.length === 1 ? "aparelho" : "aparelhos"}
                </button>
              }
            >
              <div className="dev-filters-sheet">
                <div className="sheet-clear">
                  <button type="button" className="link-button strong" onClick={() => setF(DEFAULTS)} disabled={!changed}>
                    Limpar
                  </button>
                </div>
                {filters}
              </div>
            </FilterSheet>
          </div>

              {selected.size > 0 && (
            <div className="card stack bulk-bar">
              <form action={action} className="row">
                {[...selected].map((id) => (
                  <input key={id} type="hidden" name="deviceId" value={id} />
                ))}
                <strong>{selected.size} selecionado(s)</strong>
                <select name="profileId" required defaultValue="" style={{ width: "auto", minWidth: "min(100%, 220px)", maxWidth: "100%" }}>
                  <option value="" disabled>
                    Aplicar perfil…
                  </option>
                  {profiles.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                  <option value="__none__">— Sem perfil (configuração local)</option>
                </select>
                <button className="primary" disabled={pending}>
                  Aplicar
                </button>
                {narrow && !all && (
                  <button type="button" className="link-button" onClick={() => setSelected(new Set(list.map((d) => d.id)))}>
                    selecionar todos ({list.length})
                  </button>
                )}
                <button type="button" className="link-button" onClick={() => setSelected(new Set())}>
                  limpar seleção
                </button>
                {state?.error && <span className="alert error">{state.error}</span>}
              </form>
              <BulkCommand ids={[...selected]} repo={repo} />
            </div>
          )}

          {list.length === 0 ? (
            devices.length === 0 ? (
              <div className="card muted">
                {kind === "phone"
                  ? "Nenhum celular cadastrado. Gere um código do tipo Celular em Cadastro, ou mude o tipo de um aparelho na ficha dele."
                  : "Nenhum coletor cadastrado. Gere um código do tipo Coletor em Cadastro."}
              </div>
            ) : (
              <div className="card muted">
                Nenhum aparelho com esses filtros.{" "}
                <button type="button" className="link-button" onClick={() => setF(DEFAULTS)}>
                  limpar filtros
                </button>
              </div>
            )
          ) : (
            <div className="card list-card">
              {/* desktop: tabela com o cabeçalho de borda a borda */}
              <div className="list-scroll dev-table-wrap">
                <table className={`dev-table devices-grid${kind === "phone" ? " phones" : ""}${selected.size > 0 ? " has-sel" : ""}`}>
                  <thead>
                    <tr>
                      <th className="sel-cell">
                        <label className="sel-box">
                          <input type="checkbox" aria-label="Selecionar todos os exibidos" checked={all} onChange={() => setSelected(all ? new Set() : new Set(list.map((d) => d.id)))} />
                        </label>
                        Aparelho
                      </th>
                      <th>{kind === "phone" ? "Responsável" : "Usuário"}</th>
                      <th>Perfil</th>
                      <th className="c">Conexão</th>
                      <th className="c">Bateria</th>
                      <th className="c">Kiosk</th>
                      <th className="c">App</th>
                      <th>Última comunicação</th>
                    </tr>
                  </thead>
                  <tbody>
                    {list.map((d) => {
                      const [, cfgLabel, cfgHint] = configStatusLabel[d.configStatus];
                      return (
                        <tr key={d.id} className={selected.has(d.id) ? "selected" : undefined}>
                          <td className="sel-cell">
                            <label className="sel-box">
                              <input type="checkbox" aria-label={`Selecionar ${d.name}`} checked={selected.has(d.id)} onChange={() => toggle(d.id)} />
                            </label>
                            <span className="dev-name-cell">
                              <Link href={`/devices/${d.id}`} className="mono dev-link" title={[d.name, d.serial && d.serial !== d.name ? `Serial ${d.serial}` : null, modelOf(d)].filter(Boolean).join(" · ")}>
                                {d.name}
                              </Link>
                              {kind === "phone" && d.deviceOwner === false && (
                                <span className="dev-monitored" title="Sem controle total: o celular não foi configurado zerado (sem bloqueio de desinstalação, Configurações com senha nem modo perdido travado)">
                                  só monitorado
                                </span>
                              )}
                            </span>
                          </td>
                          <td>
                            {personOf(d) ?? <span className="muted">{kind === "phone" ? "sem responsável" : "—"}</span>}
                          </td>
                          <td>
                            {d.profileName ?? <span className="muted">sem perfil</span>}
                            {d.configStatus === "error" && (
                              <span className="cfg-error" title={cfgHint}>
                                {cfgLabel}
                              </span>
                            )}
                          </td>
                          <td className="c">{connection(d)}</td>
                          <td className="c">
                            {d.battery?.level != null ? (
                              <span className="conn">
                                <BatteryLevel pct={d.battery.level} charging={d.battery.charging} /> <span className={`batt-pct${d.battery.level < 15 ? " crit" : ""}`}>{d.battery.level}%</span>
                              </span>
                            ) : (
                              <span className="conn"><BatteryLevel pct={null} /> <span className="muted">—</span></span>
                            )}
                          </td>
                          <td className="c">{kioskOn(d) ? <KioskMode /> : <span className="muted" aria-label="Fora do modo kiosk">—</span>}</td>
                          <td className="c">
                            <AppVersion version={d.appVersion} current={current?.versionName} outdated={outdated(d)} />
                          </td>
                          <td suppressHydrationWarning>{ago(d.lastSeenAt)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* celular: um card por aparelho */}
              <ul className="dev-cards">
                {list.map((d) => {
                  const sel = selected.has(d.id);
                  return (
                    <li key={d.id} className={`dev-card${sel ? " selected" : ""}`} {...rowPress(d.id)}>
                      <div className="dev-card-top">
                        <Link href={`/devices/${d.id}`} className="mono dev-link dev-card-link">
                          {sel && <CircleCheck size={16} strokeWidth={2.25} className="sel-icon" role="img" aria-label="selecionado" />}
                          {d.name}
                        </Link>
                        {(() => {
                          const b = d.battery?.level;
                          if (!d.online) return <span className="badge danger"><span className="dot" /> Offline</span>;
                          if (b != null && b < 15) return <span className="badge danger"><span className="dot" /> Bateria crítica</span>;
                          if (b != null && b < 40) return <span className="badge warn"><span className="dot" /> Bateria baixa</span>;
                          const w = signalOf(d);
                          if (w != null && w >= 3) return <span className="badge warn"><span className="dot" /> Sinal fraco</span>;
                          if (kioskOn(d)) return <span className="badge blue"><span className="dot" /> Em modo kiosk</span>;
                          return <span className="badge ok"><span className="dot" /> Online</span>;
                        })()}
                      </div>
                      <div className="dev-card-line">
                        <span>{kind === "phone" ? (d.assignee ?? "sem responsável") : (d.profileName ?? "sem perfil")}</span>
                        <span className="dev-card-batt" suppressHydrationWarning>
                          {d.online && d.network?.type === "cellular" && <><CellSignal cell={d.network.cellular} size={18} /> · </>}
                          Bateria {d.battery?.level != null ? `${d.battery.level}%` : "—"} · <span className="dev-card-ago">{ago(d.lastSeenAt)}</span>
                        </span>
                      </div>

                    </li>
                  );
                })}
              </ul>
              {narrow && selected.size === 0 && <p className="dev-select-hint muted small">Toque e segure um aparelho para selecionar.</p>}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
