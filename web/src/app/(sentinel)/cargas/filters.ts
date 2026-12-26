/** Filtros da tela Cargas (no endereço e na API /v1/admin/ops/operations). */
export const FILTER_KEYS = ["plate", "user", "who", "fn", "status", "errors", "branch", "device", "from", "to"] as const;
export type CargasFilters = Partial<Record<(typeof FILTER_KEYS)[number], string>>;
