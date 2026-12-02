/** Formatação dos Relatórios (servidor e cliente): números pt-BR, minutos, segundos e percentuais. */

const int = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 });
const one = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export const fInt = (v: number) => int.format(Math.round(v));
export const fOne = (v: number) => one.format(v);
/** percentual com uma casa (sem o "%") */
export const fPct = (v: number | null) => (v == null ? "—" : one.format(v));
export const fMin = (sec: number | null) => (sec == null ? "—" : int.format(Math.round(sec / 60)));
export const fSec = (sec: number | null) => (sec == null ? "—" : one.format(sec));
/** "06h" a partir de minutos do dia (com minutos quando não é hora cheia: "06h30") */
export const fHour = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}h${m % 60 ? String(m % 60).padStart(2, "0") : ""}`;

export const initials = (u: string) => u.replace(/[^a-z0-9]/gi, "").slice(0, 2).toUpperCase() || "?";
