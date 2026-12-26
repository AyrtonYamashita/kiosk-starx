# Design system do Sentinel MDM

Fonte de verdade: `sentinelmdm/HANDOFF.md` (regras) e o canvas "Sentinel MDM — Identidade visual"
(artifact `f2ace2da-4742-4fe9-aeb9-8591eac6c011`). Onde o canvas e o handoff divergem, vale o handoff.

| Arquivo | O que é |
|---|---|
| `tokens.css`, `tokens.json` | Cópia fiel do handoff. Não editar: trocar o arquivo inteiro quando o canvas mudar. |
| `foundation.css` | O que o handoff descreve e o tokens.css não traz (escala tipográfica, elevação, camadas, foco, estrutura), tirado dos quadros. |
| `base.css` | Base dos elementos, na camada `ds-base` (a mais baixa). Classes de texto `t-display` … `t-mono`. |
| `index.css` | Entrada, carregada pelo layout raiz. Fixa a ordem das camadas. |
| `icons/paths.ts` | Gerado do canvas (quadro Ícones e protótipos). Não editar à mão. |
| `icons/provisional.ts` | Funções do painel sem ícone desenhado no canvas (lucide no traço 1,75). Trocar quando os desenhos chegarem. |
| `brand/` | Logotipo, símbolo e loader (`art.ts` gerado do quadro Logotipo). |

Componentes usam CSS Modules (isolados por nome), nunca as classes do CSS antigo. Importe tudo de `@/ds` (index.ts).

| Componente | Arquivo |
|---|---|
| Button, ButtonLink | `components/Button` |
| Field, Input, SearchInput, Select, Textarea | `components/Field` (o Field liga rótulo, mensagem, aria-describedby e aria-invalid) |
| Checkbox, Radio, ChoiceGroup, Switch, Segmented, Slider | `components/Controls` |
| Tabs, TabList, Tab, TabPanel, Chips, Chip, ClearFilters | `components/Navigation` |
| Badge, StatusIndicator, SeverityBars, ProgressBar, Avatar | `components/Indicators` |
| Table, Th (ordenação), Tr, Td, RowLink, Pagination | `components/Table` |
| Skeleton, TableSkeleton, EmptyState, ErrorState, OfflineBanner | `components/States` |
| Card, KpiCard, DetailSection, DetailRow | `components/Card` |
| Menu, Popover, Tooltip, Modal, ConfirmDialog, Drawer, BottomSheet | `components/Overlay` (Radix por baixo: foco preso, Esc, leitor de tela) |
| ToastProvider, useToast | `components/Toast` |

Regras que os componentes já aplicam: alvo de 44 px até 1024 px (`--control-h`), 48 px com `data-touch="large"`;
modal e painel lateral viram folha inferior até 767 px; movimento reduzido pelo sistema ou por `data-motion="reduced"`.
Gráficos e os indicadores de sinal e bateria entram com as telas que os usam.

## Migração

Concluída em 25/12/2026: todas as telas estão no Sentinel. O CSS e as fontes da identidade antiga, o `(panel)`,
`components/animate-ui` e a classe `.dark` saíram; o tema vai só em `data-theme`.

Catálogo local: `/ds` (fundação) e `/ds/componentes` (não abrem em produção).
