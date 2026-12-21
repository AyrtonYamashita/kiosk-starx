import type { ReactNode } from "react";

/*
  Estado do aparelho SÓ COM ÍCONES (sem badge de texto). Cada ícone tem nome acessível (aria-label) e title.
  Cores: --icon-good / --icon-warn / --icon-bad / --icon-info (no claro, variantes escuras com 4,3:1 a 5,3:1 sobre o card;
  no escuro, as cores normais). Desenhos próprios (o Lucide não tem níveis). Base: starx-kiosk-brand/web/StatusIcons.tsx.
  No celular, os níveis fora do normal também ganham um texto curto (statusText), porque não há tooltip no toque.
*/

type Tone = "good" | "warn" | "bad" | "info" | "none";
const color = (t: Tone) => (t === "none" ? "var(--soft)" : `var(--icon-${t})`);

function Svg({ label, tone, size = 22, children }: { label: string; tone: Tone; size?: number; children: ReactNode }) {
  return (
    <span role="img" aria-label={label} title={label} className="status-ico">
      <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke={color(tone)} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        {children}
      </svg>
    </span>
  );
}

const minus = (n: number) => String(n).replace("-", "−");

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

/**
 * Ícone de um nível de sinal (para a legenda e os filtros), sem valor de dBm. Com `animate` (estado ao vivo), a última
 * barra preenchida pulsa (no "fraco", o ponto da base) e, no crítico, a exclamação; o excelente fica parado.
 */
export function WifiGlyph({ level, size, label, animate }: { level: number; size?: number; label?: string; animate?: boolean }) {
  const l = WIFI_LEVELS[level];
  const pulseArc = animate && l.arcs > 0 && l.arcs < ARCS.length ? l.arcs - 1 : -1;
  return (
    <Svg label={label ?? `Sinal ${l.label.toLowerCase()}`} tone={l.tone} size={size}>
      <path d="M12 20h.01" className={animate && l.arcs === 0 ? "ico-pulse" : undefined} />
      {ARCS.map((d, i) => (i < Math.max(l.arcs, 0) ? <path key={i} d={d} className={i === pulseArc ? "ico-pulse" : undefined} /> : <g key={i} opacity={0.25}><path d={d} /></g>))}
      {l.arcs < 0 && (
        <g className={animate ? "ico-alert" : undefined}>
          <path d="M20 2v3.2" />
          <path d="M20 7.6h.01" />
        </g>
      )}
    </Svg>
  );
}

export function WifiLevel({ dbm, size }: { dbm: number; size?: number }) {
  const lv = wifiLevel(dbm);
  return <WifiGlyph level={lv} size={size} animate label={`Sinal ${WIFI_LEVELS[lv].label.toLowerCase()}, ${minus(dbm)} dBm`} />;
}

/* ---- Dados móveis: antena e três barras. Mesmas cinco faixas, cores e avisos do Wi-Fi; o nível vem do Android (4 a 0). */
const CELL_BARS = ["M13.5 20v-4", "M17.5 20v-9", "M21.5 20V6"];

/** Nível do Android (0 a 4) → faixa de WIFI_LEVELS (0 = excelente, 4 = crítico). */
export const cellLevel = (level: number) => 4 - Math.min(4, Math.max(0, Math.round(level)));

export function CellGlyph({ level, size, label, animate }: { level: number | null; size?: number; label?: string; animate?: boolean }) {
  const l = level == null ? null : WIFI_LEVELS[level];
  const bars = l ? Math.max(l.arcs, 0) : 0;
  const pulseBar = animate && bars > 0 && bars < CELL_BARS.length ? bars - 1 : -1;
  return (
    <Svg label={label ?? (l ? `Dados móveis, sinal ${l.label.toLowerCase()}` : "Dados móveis")} tone={l ? l.tone : "none"} size={size}>
      <g className={animate && l?.arcs === 0 ? "ico-pulse" : undefined}>
        <path d="M6 20V4" />
        <path d="M2 4l4 5.5L10 4" />
      </g>
      {CELL_BARS.map((d, i) => (i < bars ? <path key={i} d={d} className={i === pulseBar ? "ico-pulse" : undefined} /> : <g key={i} opacity={0.25}><path d={d} /></g>))}
      {l && l.arcs < 0 && (
        <g className={animate ? "ico-alert" : undefined}>
          <path d="M14 4v3.6" />
          <path d="M14 11h.01" />
        </g>
      )}
    </Svg>
  );
}

type CellData = { generation: string | null; level: number | null; dbm: number | null; operator: string | null; roaming?: boolean };

/** Ícone + geração ("4G"). Sem os dados (app antigo): antena neutra e "Dados". */
export function CellSignal({ cell, size }: { cell: CellData | null | undefined; size?: number }) {
  const lv = cell?.level == null ? null : cellLevel(cell.level);
  const label = [
    `Dados móveis${cell?.generation ? ` ${cell.generation}` : ""}`,
    cell?.operator,
    lv == null ? null : `sinal ${WIFI_LEVELS[lv].label.toLowerCase()}`,
    cell?.dbm == null ? null : `${minus(cell.dbm)} dBm`,
    cell?.roaming ? "em roaming" : null,
    cell ? null : "o sinal aparece com o app 0.5.10 ou mais novo",
  ].filter(Boolean).join(", ");
  return (
    <>
      <CellGlyph level={lv} size={size} animate label={label} /> <span className="mono small cell-gen">{cell?.generation ?? "Dados"}</span>
    </>
  );
}

export function WifiOff({ size, label = "Offline" }: { size?: number; label?: string }) {
  return (
    <Svg label={label} tone="bad" size={size}>
      <path d="M12 20h.01" /><path d="M8.5 16.429a5 5 0 0 1 7 0" /><path d="M5 12.859a10 10 0 0 1 5.17-2.69" /><path d="M19 12.859a10 10 0 0 0-2.007-1.523" />
      <path d="M2 8.82a15 15 0 0 1 4.177-2.643" /><path d="M22 8.82a15 15 0 0 0-11.288-3.764" /><path d="m2 2 20 20" />
    </Svg>
  );
}

/* ---- Bateria por percentual (faixas sugeridas pelo brand; ajustar aqui se o negócio pedir outras) */
export const BATTERY_LEVELS = [
  { id: "cheia", label: "Cheia", range: "70% ou mais", bars: 3, tone: "good" },
  { id: "media", label: "Média", range: "40% a 69%", bars: 2, tone: "good" },
  { id: "baixa", label: "Baixa", range: "15% a 39%", bars: 1, tone: "warn" },
  { id: "critica", label: "Crítica", range: "menos de 15%", bars: -1, tone: "bad" },
] as const;

export const batteryLevel = (pct: number) => (pct >= 70 ? 0 : pct >= 40 ? 1 : pct >= 15 ? 2 : 3);

/** Com `animate` (estado ao vivo): a última barra pulsa e, na crítica, a exclamação; a cheia fica parada. */
export function BatteryGlyph({ level, size, label, animate }: { level: number | null; size?: number; label?: string; animate?: boolean }) {
  const l = level == null ? null : BATTERY_LEVELS[level];
  const pulseBar = animate && l && l.bars > 0 && l.bars < 3 ? l.bars - 1 : -1;
  return (
    <Svg label={label ?? (l ? `Bateria ${l.label.toLowerCase()}` : "Bateria desconhecida")} tone={l ? l.tone : "none"} size={size}>
      <rect x="2" y="6" width="16" height="12" rx="2" /><path d="M22 11v2" />
      {l && [6, 10, 14].map((x, i) => (i < Math.max(l.bars, 0) ? <path key={x} d={`M${x} 10v4`} className={i === pulseBar ? "ico-pulse" : undefined} /> : null))}
      {l && l.bars < 0 && (
        <g className={animate ? "ico-alert" : undefined}>
          <path d="M10 9.5v3" />
          <path d="M10 15h.01" />
        </g>
      )}
    </Svg>
  );
}

export function BatteryLevel({ pct, charging, size }: { pct: number | null; charging?: boolean; size?: number }) {
  const lv = pct == null ? null : batteryLevel(pct);
  const label = lv == null ? "Bateria desconhecida" : `Bateria ${BATTERY_LEVELS[lv].label.toLowerCase()}, ${pct}%${charging ? ", carregando" : ""}`;
  return <BatteryGlyph level={lv} size={size} label={label} animate />;
}

/* ---- Modo kiosk (ícone próprio, starx-kiosk-brand/assets/kiosk-mode.svg). App desatualizado não tem ícone: versão em âmbar. */
export function KioskMode({ size }: { size?: number }) {
  return (
    <Svg label="Em modo kiosk" tone="info" size={size}>
      <path d="M3 8V5.5A2.5 2.5 0 0 1 5.5 3H8M16 3h2.5A2.5 2.5 0 0 1 21 5.5V8M21 16v2.5a2.5 2.5 0 0 1-2.5 2.5H16M8 21H5.5A2.5 2.5 0 0 1 3 18.5V16" />
      <rect x="9" y="11" width="6" height="5" rx="1" /><path d="M10.2 11V9.8a1.8 1.8 0 0 1 3.6 0V11" />
    </Svg>
  );
}

/** Versão do app em mono; âmbar (600) e com title quando está atrás da versão atual. */
export function AppVersion({ version, current, outdated }: { version: string | null; current?: string | null; outdated?: boolean }) {
  if (!version) return <span className="muted">—</span>;
  return outdated ? (
    <span className="mono app-outdated" title={`Desatualizado, versão atual ${current ?? "?"}`} aria-label={`Versão ${version}, desatualizada (atual ${current ?? "?"})`}>
      {version}
    </span>
  ) : (
    <span className="mono">{version}</span>
  );
}

/* ---- textos curtos para o celular (só fora do normal) */
export function wifiText(dbm: number | null | undefined): string | null {
  if (dbm == null) return null;
  const lv = wifiLevel(dbm);
  return lv === 2 ? "Sinal razoável" : lv === 3 ? "Sinal fraco" : lv === 4 ? "Sinal crítico" : null;
}
export function batteryText(pct: number | null | undefined): string | null {
  if (pct == null) return null;
  const lv = batteryLevel(pct);
  return lv === 2 ? "Bateria baixa" : lv === 3 ? "Bateria crítica" : null;
}
