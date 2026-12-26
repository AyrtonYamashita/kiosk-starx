import clsx from "clsx";
import s from "./DeviceGlyphs.module.css";

/*
  Indicadores de aparelho do quadro Proto-Painel (legenda dos indicadores):
  - Wi-Fi em três arcos: forte ≥ -60 dBm, médio -61 a -75, fraco abaixo de -75 (âmbar); arco apagado = 22%;
  - dados móveis em quatro barras (nível 0 a 4 do Android), barra apagada = 22%;
  - bateria com preenchimento proporcional; vermelha abaixo de 20%; verde com raio ao carregar.
  Sempre com texto ao lado (dBm, %), nunca só a cor.
*/

export type WifiBand = "strong" | "medium" | "weak";
export const wifiBand = (dbm: number): WifiBand =>
  dbm >= -60 ? "strong" : dbm >= -75 ? "medium" : "weak";
export const BATTERY_LOW = 20;

const DIM = 0.22;
const minus = (n: number) => String(n).replace("-", "−");

export function WifiGlyph({
  dbm,
  size = 18,
  off,
  className,
}: {
  dbm: number | null;
  size?: number;
  off?: boolean;
  className?: string;
}) {
  const band = dbm == null || off ? null : wifiBand(dbm);
  const lit =
    band === "strong" ? 3 : band === "medium" ? 2 : band === "weak" ? 1 : 0;
  const title = off
    ? "Sem sinal"
    : dbm == null
      ? "Wi-Fi"
      : `Wi-Fi ${minus(dbm)} dBm`;
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      role="img"
      aria-label={title}
      className={clsx(
        s.glyph,
        band === "weak" && s.weak,
        off && s.off,
        className,
      )}
    >
      <path d="M9 16a5 5 0 0 1 6 0" opacity={off ? DIM : 1} />
      <path d="M6 12.5a9.5 9.5 0 0 1 12 0" opacity={lit >= 2 ? 1 : DIM} />
      <path d="M3 9a14 14 0 0 1 18 0" opacity={lit >= 3 ? 1 : DIM} />
      <circle cx="12" cy="19" r="1" opacity={off ? DIM : 1} />
    </svg>
  );
}

/** Barras dos dados móveis; level = nível do Android (0 a 4), null sem leitura. */
export function CellGlyph({
  level,
  label,
  size = 18,
  className,
}: {
  level: number | null;
  label: string;
  size?: number;
  className?: string;
}) {
  const lit = level == null ? 0 : Math.max(0, Math.min(4, level));
  const weak = level != null && lit <= 1;
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      role="img"
      aria-label={label}
      className={clsx(s.glyph, weak && s.weak, className)}
    >
      {[0, 1, 2, 3].map((i) => (
        <rect
          key={i}
          x={2.5 + i * 5.2}
          y={16 - i * 4}
          width={3.4}
          height={4 + i * 4}
          rx={1}
          fill="currentColor"
          opacity={i < lit ? 1 : DIM}
        />
      ))}
    </svg>
  );
}

export function BatteryGlyph({
  pct,
  charging,
  size = 20,
  className,
}: {
  pct: number | null;
  charging?: boolean;
  size?: number;
  className?: string;
}) {
  const p = pct == null ? 0 : Math.max(0, Math.min(100, pct));
  const low = pct != null && pct < BATTERY_LOW && !charging;
  const label =
    pct == null
      ? "Bateria sem leitura"
      : `Bateria ${pct}%${charging ? ", carregando" : ""}`;
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      role="img"
      aria-label={label}
      className={clsx(
        s.glyph,
        low && s.low,
        charging && s.charging,
        pct == null && s.off,
        className,
      )}
    >
      <rect x="2" y="7" width="17" height="10" rx="2.5" />
      <path d="M21.5 10.5v3" />
      {pct != null && (
        <rect
          x="4"
          y="9"
          width={Math.max(1.2, (13 * p) / 100)}
          height="6"
          rx="1"
          fill="currentColor"
          stroke="none"
        />
      )}
      {charging && (
        <path
          d="M12.6 8.2 9.2 12.4h2.6l-.9 3.4 3.5-4.4h-2.6z"
          fill="var(--surface-raised)"
          stroke="none"
        />
      )}
    </svg>
  );
}

/** Ícone do modo kiosk (cadeado na tela), na cor da marca. */
export function KioskGlyph({
  size = 18,
  label = "Modo kiosk ativo",
  className,
}: {
  size?: number;
  label?: string;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      role="img"
      aria-label={label}
      className={clsx(s.glyph, s.kiosk, className)}
    >
      <rect x="2.5" y="5" width="19" height="14" rx="2.5" />
      <rect x="10" y="11" width="4" height="3.6" rx="0.8" />
      <path d="M10.8 11V9.9a1.2 1.2 0 0 1 2.4 0V11" />
    </svg>
  );
}

/** Sinal com o número: Wi-Fi em dBm, dados móveis com a geração (4G -84 dBm) ou "sem sinal". */
export function SignalReading({
  online,
  type,
  rssi,
  cellular,
  className,
}: {
  online: boolean;
  type: string | null;
  rssi: number | null;
  cellular?: {
    generation: string | null;
    level: number | null;
    dbm: number | null;
    operator: string | null;
  } | null;
  className?: string;
}) {
  if (!online || !type || type === "none")
    return (
      <span className={clsx(s.reading, s.readingOff, className)}>
        <WifiGlyph dbm={null} off />
        <span className={s.mono}>sem sinal</span>
      </span>
    );
  if (type === "cellular") {
    const lv = cellular?.level ?? null;
    const label = [
      `Dados móveis${cellular?.generation ? ` ${cellular.generation}` : ""}`,
      cellular?.operator,
      cellular?.dbm != null ? `${minus(cellular.dbm)} dBm` : null,
    ]
      .filter(Boolean)
      .join(", ");
    return (
      <span
        className={clsx(
          s.reading,
          lv != null && lv <= 1 && s.readingWeak,
          className,
        )}
      >
        <CellGlyph level={lv} label={label} />
        <span className={s.mono} aria-hidden="true">
          {cellular?.generation ?? "Dados"}
          {cellular?.dbm != null && ` ${minus(cellular.dbm)} dBm`}
        </span>
      </span>
    );
  }
  if (type === "wifi")
    return (
      <span
        className={clsx(
          s.reading,
          rssi != null && wifiBand(rssi) === "weak" && s.readingWeak,
          className,
        )}
      >
        <WifiGlyph dbm={rssi} />
        <span className={s.mono} aria-hidden={rssi != null}>
          {rssi != null ? `${minus(rssi)} dBm` : "Wi-Fi"}
        </span>
      </span>
    );
  return (
    <span className={clsx(s.reading, className)}>
      {type === "ethernet" ? "Cabo" : "Outra rede"}
    </span>
  );
}

/** Bateria com o número ao lado. */
export function BatteryReading({
  pct,
  charging,
  className,
}: {
  pct: number | null;
  charging?: boolean;
  className?: string;
}) {
  const low = pct != null && pct < BATTERY_LOW && !charging;
  return (
    <span
      className={clsx(
        s.reading,
        low && s.readingLow,
        charging && s.readingCharging,
        className,
      )}
    >
      <BatteryGlyph pct={pct} charging={charging} />
      <span className={s.pct} aria-hidden="true">
        {pct == null ? "—" : `${pct}%`}
      </span>
    </span>
  );
}
