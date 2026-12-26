import type { DeviceKind, DeviceSummary } from "@/lib/api";
import { networkLabel } from "@/lib/format";
import { BATTERY_LOW, wifiBand } from "@/ds/components/DeviceGlyphs";

/* Regras do Painel de aparelhos (filtros, busca, estados), separadas da tela para ficarem legíveis. */

export const modelOf = (d: DeviceSummary) => [d.manufacturer, d.model].filter(Boolean).join(" ") || "sem modelo";
export const netOf = (d: DeviceSummary) => (d.network ? (d.network.type === "wifi" ? d.network.ssid ?? "(rede oculta)" : networkLabel[d.network.type] ?? d.network.type) : "sem rede");
export const kioskOn = (d: DeviceSummary) => !!(d.kioskEnabled && d.kioskActive !== false);
/** Pessoa do aparelho: no coletor, o usuário logado no SSW; no celular, o responsável atribuído no painel. */
export const personOf = (d: DeviceSummary) => (d.kind === "phone" ? d.assignee : d.loggedUser);
export const lowBattery = (d: DeviceSummary) => d.battery?.level != null && d.battery.level < BATTERY_LOW && !d.battery.charging;
/** Sinal fraco: Wi-Fi abaixo de -75 dBm ou dados móveis com uma barra ou nenhuma. */
export const weakSignal = (d: DeviceSummary) => {
  if (!d.online || !d.network) return false;
  if (d.network.type === "wifi") return d.network.rssi != null && wifiBand(d.network.rssi) === "weak";
  if (d.network.type === "cellular") return d.network.cellular?.level != null && d.network.cellular.level <= 1;
  return false;
};

/** Texto pesquisado: nome, serial, pessoa, perfil, modelo, rede, IP e MAC. */
export function haystack(d: DeviceSummary) {
  const n = d.network;
  return [d.name, d.serial, personOf(d), d.profileName, modelOf(d), n?.mac, n?.ip, d.lastIp, n?.ssid].filter(Boolean).join(" ").toLowerCase();
}

export type Conn = "online" | "offline";
export type Link = "wifi" | "cellular" | "weak";
export type State = "low" | "kiosk" | "outdated";
export type Filters = { conn: Conn[]; link: Link[]; state: State[]; user: string; profile: string; model: string; net: string; version: string };
export const EMPTY: Filters = { conn: [], link: [], state: [], user: "", profile: "", model: "", net: "", version: "" };
export const NONE = "__none__";

export const CONN_LABEL: Record<Conn, string> = { online: "Online", offline: "Offline" };
export const LINK_LABEL: Record<Link, string> = { wifi: "Wi-Fi", cellular: "Dados móveis", weak: "Sinal fraco" };
export const STATE_LABEL: Record<State, string> = { low: "Bateria baixa", kiosk: "Kiosk ativo", outdated: "Aplicativo desatualizado" };

export function passes(d: DeviceSummary, f: Filters, q: string, outdated: (d: DeviceSummary) => boolean) {
  if (f.conn.length && !f.conn.includes(d.online ? "online" : "offline")) return false;
  // conectividade: vale qualquer uma das marcadas
  if (f.link.length) {
    const ok = f.link.some((l) => (l === "weak" ? weakSignal(d) : d.online && d.network?.type === l));
    if (!ok) return false;
  }
  // estados: precisa de todos os marcados
  if (f.state.includes("low") && !lowBattery(d)) return false;
  if (f.state.includes("kiosk") && !kioskOn(d)) return false;
  if (f.state.includes("outdated") && !outdated(d)) return false;
  if (f.user && (personOf(d) ?? NONE) !== f.user) return false;
  if (f.profile && (d.profileId ?? NONE) !== f.profile) return false;
  if (f.model && modelOf(d) !== f.model) return false;
  if (f.net && netOf(d) !== f.net) return false;
  if (f.version && (d.appVersion ?? NONE) !== f.version) return false;
  return !q || haystack(d).includes(q);
}

export type Opt = { key: string; label: string; count: number };

/** Opções de um filtro de lista a partir dos aparelhos, com contagem e "sem ..." no fim. */
export function options(devices: DeviceSummary[], key: (d: DeviceSummary) => string | null, label: (k: string) => string, none: string): Opt[] {
  const m = new Map<string, number>();
  devices.forEach((d) => {
    const k = key(d) ?? NONE;
    m.set(k, (m.get(k) ?? 0) + 1);
  });
  const named = [...m].filter(([k]) => k !== NONE).map(([k, n]) => ({ key: k, label: label(k), count: n }));
  named.sort((a, b) => a.label.localeCompare(b.label, "pt-BR", { numeric: true }));
  return m.has(NONE) ? [...named, { key: NONE, label: none, count: m.get(NONE)! }] : named;
}

export const countActive = (f: Filters) => f.conn.length + f.link.length + f.state.length + [f.user, f.profile, f.model, f.net, f.version].filter(Boolean).length;

export const kindNoun = (kind: DeviceKind, n: number) => (kind === "phone" ? (n === 1 ? "celular" : "celulares") : n === 1 ? "coletor" : "coletores");
