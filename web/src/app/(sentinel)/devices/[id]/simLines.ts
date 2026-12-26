import type { DataUsage, DeviceDetail, Sim } from "@/lib/api";
import { usageTotals } from "./UsageDetails";

/** Uma linha do celular: o chip (gaveta, operadora, número que ele informa) e o que foi digitado no painel. */
export type LineView = {
  slot: number;
  carrier: string | null;
  /** número que o chip informa */
  simNumber: string | null;
  /** número digitado no painel (aba Identidade) */
  number: string | null;
  planMb: number | null;
};

/** Chips informados pelo aparelho (info.telephony.sims), em ordem de gaveta. */
export function deviceSims(d: DeviceDetail): Sim[] {
  const raw = d.info?.telephony?.sims;
  return Array.isArray(raw)
    ? (raw as Sim[]).slice().sort((a, b) => a.slot - b.slot)
    : [];
}

/**
 * As linhas do celular: uma por chip; sem chip informado, uma só (gaveta 0). O número digitado antes das linhas por
 * chip (phone_number) vale para a primeira.
 */
export function lineViews(d: DeviceDetail, sims: Sim[]): LineView[] {
  const base = sims.length ? sims : [{ slot: 0, carrier: null, number: null }];
  return base.map((x, i) => {
    const typed = d.simLines?.[String(x.slot)];
    return {
      slot: x.slot,
      carrier: x.carrier,
      simNumber: x.number,
      number: typed?.number ?? (!d.simLines && i === 0 ? d.phoneNumber : null),
      planMb: typed?.planMb ?? null,
    };
  });
}

/**
 * Consumo de dados móveis de uma linha: hoje e no mês. Com um chip, é o total do aparelho; com dois, o do chip (app
 * 0.5.12+); sem o dado do chip, nulo.
 */
export function lineUsage(
  usage: DataUsage | null,
  slot: number,
  lineCount: number,
) {
  if (!usage || !Array.isArray(usage.days) || !usage.days.length) return null;
  if (lineCount <= 1) {
    const t = usageTotals(usage);
    return { today: t.today.m, month: t.month.m };
  }
  const sim = usage.sims?.find((x) => x.slot === slot);
  if (!sim?.days.length) return null;
  const monthKey = usage.today.slice(0, 7);
  return {
    today: sim.days[sim.days.length - 1]?.m ?? 0,
    month: sim.days
      .filter((x) => x.d.startsWith(monthKey))
      .reduce((a, x) => a + x.m, 0),
  };
}

/** GB com uma casa e vírgula, para o campo de franquia ("5", "2,5"). */
export const planGb = (mb: number | null) =>
  mb ? String(Math.round((mb / 1024) * 10) / 10).replace(".", ",") : "";
