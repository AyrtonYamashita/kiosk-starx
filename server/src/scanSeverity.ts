/**
 * Gravidade dos erros de bipagem (1 a 4), pela mensagem normalizada do SSW (`ops_scans.error_key`: minúsculas, sem
 * acento, números viram #). A primeira regra que casa vale; o que não casa fica em 2.
 *  4 = volume na carga errada (risco de extravio);
 *  3 = CTRC barrado para esta operação ou unidade;
 *  2 = código não reconhecido, apontamento a desfazer ou falha do SSW;
 *  1 = repetição (já lido, já bipado) ou leitura que não aconteceu.
 */
export type Severity = 1 | 2 | 3 | 4;

/** Padrões no formato do LIKE do Postgres (% = qualquer coisa). */
export const SEVERITY_RULES: [pattern: string, level: Severity][] = [
  ["este volume e do ctrc%", 4],
  ["volume de outra carga%", 4],
  ["ctrc % nao pertence a este manifesto%", 4],
  ["ctrc nao se encontra na sua unidade%", 3],
  ["unidade destino do ctrc nao esta nos filtros%", 3],
  ["unidade do ctrc nao esta nos filtros%", 3],
  ["este ctrc ja foi descarregado/conferido%", 3],
  ["nao disponivel para carregamento%", 3],
  ["volume ja apontado%", 2],
  ["codigo nao pertence%", 2],
  ["erro ao processar a requisicao%", 2],
  ["volume ja lido%", 1],
  ["volume ja bipado%", 1],
  ["ctrc % ja foi lido%", 1],
  ["codigo nao encontrado%", 1],
  ["etiqueta ilegivel%", 1],
];
export const DEFAULT_SEVERITY: Severity = 2;

const likeToRegex = (p: string) => new RegExp("^" + p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replaceAll("%", ".*") + "$", "s");
const COMPILED = SEVERITY_RULES.map(([p, n]) => [likeToRegex(p), n] as const);

export function severityOf(key: string | null | undefined): Severity {
  if (!key) return DEFAULT_SEVERITY;
  for (const [re, n] of COMPILED) if (re.test(key)) return n;
  return DEFAULT_SEVERITY;
}

/** A mesma regra em SQL, para filtrar no banco (os padrões são constantes daqui, nunca vêm do pedido). */
export function severitySql(col: string): string {
  const q = (s: string) => "'" + s.replaceAll("'", "''") + "'";
  return `(CASE ${SEVERITY_RULES.map(([p, n]) => `WHEN ${col} LIKE ${q(p)} THEN ${n}`).join(" ")} ELSE ${DEFAULT_SEVERITY} END)`;
}

/**
 * Repetições de leitura (o volume ou o CTRC já tinha sido lido): o erro mais comum e de gravidade baixa. A tela
 * Erros de bipagem as esconde, a não ser que o filtro peça (`hideRead` na API).
 */
export const READ_AGAIN_PATTERNS = ["volume ja lido%", "volume ja bipado%", "ctrc % ja foi lido%"];
export function readAgainSql(col: string): string {
  return "(" + READ_AGAIN_PATTERNS.map((p) => `COALESCE(${col}, '') LIKE '${p}'`).join(" OR ") + ")";
}
