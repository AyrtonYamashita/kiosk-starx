import type { ReactNode } from "react";

/*
  Estado do aparelho SÓ COM ÍCONES (sem badge de texto). Cada ícone tem nome acessível (aria-label) e title.
  Cores: tokens --good / --warn / --bad. No claro, o ícone usa a variante escura (4,3:1 a 5,3:1 sobre o card),
  definida em tokens.css como --icon-good / --icon-warn / --icon-bad / --icon-info (no escuro são as cores normais).
  Estes são desenhos próprios (Lucide não tem níveis); os demais ícones da interface seguem o Animate UI.
*/

type Tone = "good" | "warn" | "bad" | "info" | "none";
const color = (t: Tone) => (t === "none" ? "var(--soft)" : `var(--icon-${t})`);

function Svg({ label, tone, size = 22, children }: { label: string; tone: Tone; size?: number; children: ReactNode }) {
  return (
    <span role="img" aria-label={label} title={label} className="inline-flex h-6 w-6 shrink-0 items-center justify-center">
      <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke={color(tone)} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        {children}
      </svg>
    </span>
  );
}

/* ---- Wi-Fi por potência (dBm). Acima de −30 conta como excelente; abaixo de −90, como crítico. */
export const WIFI_LEVELS = [
  { id: "excelente", label: "Excelente", range: "−30 a −50 dBm", arcs: 3, tone: "good" },
  { id: "bom", label: "Bom", range: "−51 a −67 dBm", arcs: 2, tone: "good" },
  { id: "razoavel", label: "Razoável", range: "−68 a −70 dBm", arcs: 1, tone: "warn" },
  { id: "fraco", label: "Fraco", range: "−71 a −80 dBm", arcs: 0, tone: "warn" },
  { id: "critico", label: "Crítico", range: "−81 a −90 dBm", arcs: -1, tone: "bad" },
] as const;

export function wifiLevel(dbm: number) {
  return dbm >= -50 ? 0 : dbm >= -67 ? 1 : dbm >= -70 ? 2 : dbm >= -80 ? 3 : 4;
}

const ARCS = ["M8.5 16.429a5 5 0 0 1 7 0", "M5 12.859a10 10 0 0 1 14 0", "M2 8.82a15 15 0 0 1 20 0"];

export function WifiLevel({ dbm, size }: { dbm: number; size?: number }) {
  const l = WIFI_LEVELS[wifiLevel(dbm)];
  return (
    <Svg label={`Sinal ${l.label.toLowerCase()}, ${String(dbm).replace("-", "−")} dBm`} tone={l.tone} size={size}>
      <path d="M12 20h.01" />
      {ARCS.map((d, i) => (i < Math.max(l.arcs, 0) ? <path key={i} d={d} /> : <g key={i} opacity={0.25}><path d={d} /></g>))}
      {l.arcs < 0 && (<><path d="M20 2v3.2" /><path d="M20 7.6h.01" /></>)}
    </Svg>
  );
}

export function WifiOff({ size }: { size?: number }) {
  return (
    <Svg label="Offline" tone="bad" size={size}>
      <path d="M12 20h.01" /><path d="M8.5 16.429a5 5 0 0 1 7 0" /><path d="M5 12.859a10 10 0 0 1 5.17-2.69" /><path d="M19 12.859a10 10 0 0 0-2.007-1.523" />
      <path d="M2 8.82a15 15 0 0 1 4.177-2.643" /><path d="M22 8.82a15 15 0 0 0-11.288-3.764" /><path d="m2 2 20 20" />
    </Svg>
  );
}

/* ---- Bateria por percentual */
export const BATTERY_LEVELS = [
  { id: "cheia", label: "Cheia", range: "70% ou mais", bars: 3, tone: "good" },
  { id: "media", label: "Média", range: "40% a 69%", bars: 2, tone: "good" },
  { id: "baixa", label: "Baixa", range: "15% a 39%", bars: 1, tone: "warn" },
  { id: "critica", label: "Crítica", range: "menos de 15%", bars: -1, tone: "bad" },
] as const;

export const batteryLevel = (pct: number) => (pct >= 70 ? 0 : pct >= 40 ? 1 : pct >= 15 ? 2 : 3);

export function BatteryLevel({ pct, size }: { pct: number | null; size?: number }) {
  const l = pct == null ? null : BATTERY_LEVELS[batteryLevel(pct)];
  return (
    <Svg label={l ? `Bateria ${l.label.toLowerCase()}, ${pct}%` : "Bateria desconhecida"} tone={l ? l.tone : "none"} size={size}>
      <rect x="2" y="6" width="16" height="12" rx="2" /><path d="M22 11v2" />
      {l && [6, 10, 14].map((x, i) => (i < Math.max(l.bars, 0) ? <path key={x} d={`M${x} 10v4`} /> : null))}
      {l && l.bars < 0 && (<><path d="M10 9.5v3" /><path d="M10 15h.01" /></>)}
    </Svg>
  );
}

/* ---- Modo kiosk. App desatualizado não tem ícone: a versão aparece em texto âmbar (var(--icon-warn)). */
export function KioskMode({ size }: { size?: number }) {
  return (
    <Svg label="Em modo kiosk" tone="info" size={size}>
      <path d="M3 8V5.5A2.5 2.5 0 0 1 5.5 3H8M16 3h2.5A2.5 2.5 0 0 1 21 5.5V8M21 16v2.5a2.5 2.5 0 0 1-2.5 2.5H16M8 21H5.5A2.5 2.5 0 0 1 3 18.5V16" />
      <rect x="9" y="11" width="6" height="5" rx="1" /><path d="M10.2 11V9.8a1.8 1.8 0 0 1 3.6 0V11" />
    </Svg>
  );
}
