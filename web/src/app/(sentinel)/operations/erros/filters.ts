/**
 * Filtros da tela Erros de bipagem (no endereço e na API /v1/admin/ops/scan-errors).
 * "user" e "device" são exatos (links de outras telas); "who" e "dev" buscam por parte do nome.
 * "lidos" = "1" mostra as repetições de leitura (volume já lido ou já bipado), que por padrão ficam de fora.
 */
export const FILTER_KEYS = ["type", "sev", "who", "dev", "plate", "from", "to", "user", "device", "lidos"] as const;
export type ErrorsFilters = Partial<Record<(typeof FILTER_KEYS)[number], string>>;
/** erros por página */
export const PAGE_SIZE = 20;
