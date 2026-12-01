# Starx Kiosk — identidade visual

Fonte de verdade visual: o canvas "Starx Kiosk — Identidade visual" (Logotipo e símbolo, Cores e tipografia, Tokens, Ícones, Favicon e ícone do app, Painel claro e escuro). Este arquivo é o resumo para quem vai aplicar no código.

## Símbolo e logotipo

- **Símbolo:** quatro cantos de mira (o coletor lendo, o aparelho travado na tarefa) com uma estrela de quatro pontas girada 45° (o X de Starx). Arquivos em `assets/`.
- **Logotipo:** símbolo + "Starx **Kiosk**" em Space Grotesk 700; "Kiosk" em peso 500 na cor de marca.
- **Cores do símbolo:** claro = cantos `#0F2A3A` e estrela `#0284C7`. Escuro = cantos `#F1F5F9` e estrela `#16B4F8`. Monocromático: `#3B5567`.
- **Respiro:** um quarto da altura do símbolo. **Mínimo:** símbolo 16 px; logotipo completo 96 px de largura.
- **Favicon:** só a estrela, branca sobre quadrado azul `#0284C7` (a 16 px os cantos somem). **Ícone do app:** símbolo completo, branco sobre azul; versão maskable com mais margem.
- Não girar, esticar, recolorir fora da paleta nem aplicar sombra no símbolo.

## Cores — regra 60/30/10

Definidas em `web/tokens.css` (mesmos nomes de variável que o painel já usa). **60%** fundos e áreas vazias, **30%** menus, cards e bordas, **10%** CTAs e links ativos. Tokens com * foram derivados da paleta (o brief não os definia).

| Papel | Claro | Escuro |
|---|---|---|
| canvas (60%) | `#FCFCFC` | `#0A0F1A` |
| surface (30%): menu e cards | `#EBF3F7` | `#131C2E` |
| line * | `#D3E2EB` | `#22304A` |
| ink * (texto) | `#0F2A3A` | `#F1F5F9` |
| mid * | `#3B5567` | `#B4C0D2` |
| soft * | `#566E80` | `#8FA0B8` |
| blue (10%): CTA | `#0284C7` | `#16B4F8` |
| on-blue | `#FFFFFF` | `#0A0F1A` |
| blue-deep *: links e item ativo | `#0369A1` | `#38BDF8` |
| blue-tint *: fundo do item ativo | `#D6EAF5` | `#0F2F4A` |

Estados (cor do ponto · fundo do badge · texto do badge):

| Estado | Claro | Escuro |
|---|---|---|
| Sucesso | `#16A34A` · `#DCFCE7` · `#14532D` | `#4ADE80` · `#052E16` · `#BBF7D0` |
| Alerta | `#D97706` · `#FEF3C7` · `#78350F` | `#FBBF24` · `#451A03` · `#FDE68A` |
| Erro | `#DC2626` · `#FEE2E2` · `#7F1D1D` | `#F87171` · `#450A0A` · `#FECACA` |
| Informação | `#0284C7` · `#E0F2FE` · `#0C4A6E` | `#38BDF8` · `#082F49` · `#BAE6FD` |

Regras:
- **Estado do aparelho = só ícone, sem badge de texto** (veja a seção "Estado do aparelho"). As colunas fundo e texto da tabela de estados valem para avisos, alertas e toasts: texto sobre o fundo com **no mínimo 4,5:1** (todos os pares passam, de 8,2:1 a 12,3:1). Estado nunca só em cor: a forma do ícone também muda.
- **Texto no claro:** `#EBF3F7` não é cor de texto (1,1:1 sobre o canvas); use `ink`, `mid` e `soft`.
- **Acessibilidade do azul no claro:** `#0284C7` como texto dá 3,99:1 sobre o canvas e 3,65:1 sobre o card, e o branco sobre ele dá 4,10:1. Por isso links e item ativo usam `blue-deep` `#0369A1` (5,3:1 sobre o card). O CTA usa o `#0284C7` pedido; para chegar a 4,5:1 no rótulo, escurecer o fundo do botão para `#0369A1` ou usar texto de 18,7 px em negrito. No escuro não há problema (8,1:1).
- Campos e botões secundários dentro de um card usam o fundo `canvas` e borda `--muted`.
- Bordas, não sombras. Única sombra: `--shadow-float` (Toast, Modal, Drawer e flyout do menu recolhido).
- Nada de cor literal fora de `tokens.css`.

## Tipografia

- **Títulos e logotipo:** Space Grotesk 500/700, tracking -0.02em a -0.03em. Variável `--font-display`.
- **Interface:** Inter 400/500/600. Variável `--font-sans`.
- **Dado de máquina** (serial, IP, pacote, versão, hora): IBM Plex Mono 400/500, que o painel já carrega. Variável `--font-mono`. Use `tabular-nums` em números.
- Carregar com `next/font/google`. Remover Outfit.

## Estado do aparelho: só ícones

Decisão: nada de badge com texto para o estado. Cada informação tem seu ícone, sem moldura, na cor do estado, com `aria-label` e `title` (nome acessível e dica). Componentes prontos em `web/StatusIcons.tsx`; cores em `--icon-good/warn/bad/info` (no claro, variantes escuras com 4,3:1 a 5,3:1 sobre o card; no escuro, as cores normais).

- **Wi-Fi por potência:** Excelente (−30 a −50 dBm): ponto + 3 arcos, verde · Bom (−51 a −67): 2 arcos, verde · Razoável (−68 a −70): 1 arco, âmbar · Fraco (−71 a −80): só o ponto, âmbar · Crítico (−81 a −90): só o ponto + "!", vermelho. Arcos que faltam ficam esmaecidos (25%). Acima de −30 conta como excelente; abaixo de −90, como crítico. **Offline:** Wi-Fi cortado, vermelho.
- **Bateria por percentual:** Cheia (70% ou mais): 3 barras, verde · Média (40–69%): 2 barras, verde · Baixa (15–39%): 1 barra, âmbar · Crítica (menos de 15%): vazia com "!", vermelho · Desconhecida: vazia, neutra. As faixas de bateria são uma sugestão; ajuste se o negócio pedir outras.
- **Modo kiosk:** ícone próprio (`assets/kiosk-mode.svg`), azul. **App desatualizado:** sem ícone; a **versão fica em texto âmbar** (peso 600, `--icon-warn`) com `title` "Desatualizado, versão atual X".
- No mobile, os níveis Razoável, Fraco, Crítico, bateria baixa/crítica e offline ganham também um **texto curto** ("Sinal fraco", "Bateria crítica", "Offline há 3 h"), porque não há tooltip no toque. Estados normais ficam só com o ícone.

## Lista de aparelhos (desktop)

Referência: boards "Painel · claro/escuro" (menu expandido e recolhido) e "Painel · … · com filtros".

- **Colunas, nesta ordem:** Aparelho (serial, mono) · Usuário (quem está logado, ou "—") · Perfil · Conexão (ícone de sinal + dBm em mono; offline mostra "Offline") · Bateria (ícone + %) · Kiosk (ícone) · App (versão em mono; âmbar se desatualizada) · Última comunicação.
- **Cabeçalho de ponta a ponta:** o card da tabela não tem padding e corta o conteúdo com `overflow: hidden` (raio 28); a faixa do cabeçalho (48 px, fundo `--subtle`) vai de borda a borda, com preenchimento uniforme, e segue o raio do card nos cantos de cima. Cabeçalho e linhas usam a **mesma grade** e o mesmo padding lateral (24 px). Colunas de texto à esquerda; colunas de ícone (Conexão, Bateria, Kiosk, App) com cabeçalho e conteúdo **centralizados**. Cabeçalho em maiúsculas de 12 px, cor `soft`.
- **Sem legenda sob a tabela.** Ao lado do título da página há um **ícone de informação discreto** (18 px, cor `soft`, botão de 44 px com `aria-label="Legenda dos ícones"`). Ao passar o mouse ou focar, abre um popover sólido (raio 28, padding 16, 380 px) com a legenda: os 5 níveis de sinal, os 4 de bateria, Offline, Em modo kiosk e versão desatualizada. Sem hover no toque: no mobile a legenda fica numa folha aberta pelo mesmo ícone.
- **Filtros no painel lateral** (264 px), ao lado do menu lateral, que fica **recolhido** nessa tela. Sem filtros no topo. Campos: Busca (serial, usuário, perfil) · Status (Online, Offline, Em modo kiosk, com contagem) · Sinal do Wi-Fi (5 ícones que ligam e desligam) · Bateria (4 ícones) · Colaborador · Perfil · Modelo · Rede · Versão do app (listas de seleção, campos de 44 px). "Limpar" no topo; contador "8 de 214" ao lado do título. Se faltar altura, o painel rola por dentro.

## Superfícies, raios e alturas

- **Sem translúcido.** Cards e menu são **sólidos** (`.card`: `--surface`, borda `--line`). Nada de vidro, `backdrop-filter` ou refração.
- **Regra de borda: raio externo = raio interno + padding.** Controle (botão, campo, item de menu, aba) com 12 px dentro de card com padding de 16 px → card com **28 px**. Tabela: cabeçalho com 20 px dentro de card com padding de 8 px → card com 28 px (12 + 8 = 20). Sempre derive o raio do filho a partir do pai; não use raios soltos. Tokens: `--radius-field` 12, `--radius-inner` 20, `--radius-card` 28, `--card-pad` 16.
- Alvo de toque mínimo 44 px (botões, itens de menu, segmentos, alternador de tema).

## Fundo

- **Sólido, em todas as páginas e nos dois modos:** `--canvas` (`#FCFCFC` claro, `#0A0F1A` escuro). Sem Bubble, sem gradiente, sem transparência. Isso substitui o Bubble do Animate UI pedido antes: não instale `@animate-ui/backgrounds-bubble`.
- O Animate UI continua só nos ícones animados.

## Menu lateral (dashboard)

Referência: boards "Painel · claro/escuro" (expandido) e "Painel · claro/escuro · menu recolhido".

- **Expandido (248 px):** logo, botão de recolher, grupos com submenu e chevron, usuário e Sair no rodapé. Item ativo: fundo `blue-tint`, texto `blue-deep`, peso 600.
  - Acompanhamento: Cargas · Erros de bipagem · Colaboradores
  - Aparelhos
  - Cadastro: Apps · Perfis
  - Conta: Usuários · Privacidade (Usuários e Privacidade não ficam mais no nível de cima; o cartão do usuário no rodapé abre "Minha conta")
  - Submenu: filhos com 40 px de altura, recuados, com uma linha-guia à esquerda (`--line`). Um grupo abre ao clicar; o grupo da rota atual começa aberto.
- **Recolhido (78 px):** só os ícones (44 × 44, com `aria-label` e título), logo só com o símbolo, botão de expandir no topo, avatar e Sair em ícone. Grupo com submenu abre um **flyout** (card sólido de 208 px com o nome do grupo e os filhos) ao passar o mouse ou focar, à direita do ícone.
- A escolha recolhido/expandido persiste por usuário (localStorage) e o conteúdo principal ocupa o espaço liberado. Na página do dispositivo o menu entra recolhido por padrão, para dar espaço ao mapa.
- Itens e submenus de 44 px e 40 px, com foco visível.
- A lista acima é a do pedido; o brief tinha um terceiro item em branco. Itens do painel atual que não estão nela (por exemplo o QR de cadastro) continuam acessíveis pelo botão "Cadastrar aparelho".

## Ícones

- Biblioteca: `lucide-react` (já no painel) com a versão animada do Animate UI: `npx shadcn@latest add @animate-ui/icons-lucide-<nome>`. O primeiro instala o núcleo (`@animate-ui/react/icons`).
- **Todo ícone anima quando possível.** Padrão: `animateOnHover` + `animateOnTap` no pai (`<AnimateIcon animateOnHover animateOnTap asChild><button>…`), assim o ícone anima ao passar o mouse no botão inteiro. `animateOnView` para estados vazios. `loop` só para algo realmente em andamento (sincronizando, carregando).
- Tamanho 18 px no menu, 20 px em botões, traço 1,75.
- O que não existir na coleção animada usa `web/AnimatedIcon.tsx` (envolve o ícone estático do `lucide-react` com um movimento: wiggle, pulse, hop, drive, spin, blink, slide, drop, tilt).

| Uso | Lucide | Animado no Animate UI? | Movimento do fallback |
|---|---|---|---|
| Coletor / Aparelhos | `smartphone` | sim | |
| Acompanhamento | `activity` | sim | |
| Perfis / Políticas | `sliders-horizontal` | sim | |
| Apps | `package` | não | hop |
| Cadastro (QR) | `qr-code` | não | pulse |
| Código de barras | `scan-barcode` | não | pulse |
| Entrega | `truck` | não | drive |
| Depósito | `warehouse` | não | hop |
| Apps permitidos | `layout-grid` | não | pulse |
| Sincronização | `refresh-cw` | sim | |
| Bateria | `battery-charging`, `battery-low` | sim | |
| Conectividade | `wifi`, `wifi-off` | sim | |
| Bloqueio remoto | `lock` | sim | |
| Localização | `map-pin` | sim | |
| Atualização | `download` | sim | |
| Alerta | `triangle-alert` | sim | |
| Grupo de coletores | `layers` | sim | |
| Usuários / Conta / Sair | `shield-check`, `user-round`, `log-out` | sim | |
| Tema | `sun`, `moon` | sim | |
| **Modo kiosk** | próprio: `assets/kiosk-mode.svg` | não | pulse |

A tabela de "sim/não" vem da lista publicada do Animate UI na data da criação; conferir de novo com `npx shadcn@latest add @animate-ui/icons-lucide-<nome>` antes de usar o fallback.

## Página do dispositivo (`/devices/[id]`)

Referência: páginas "Dispositivo · modo escuro" e "Dispositivo · modo claro" do canvas.

- **Mapa em tela cheia:** na página do dispositivo o mapa da localização é o **fundo da tela toda** (1440×900 no canvas; `position:absolute; inset:0` atrás do menu lateral e dos cards). OpenMapTiles: escuro = Dark Matter, claro = estilo claro do mesmo esquema.
- **Cards sólidos sobre o mapa** (`.card`, `--surface`, borda `--line`), sem transparência, desfoque ou refração. Margem de 24 px da borda da tela e 16 px entre colunas e menu. Menu lateral **recolhido** (78 px); as colunas começam em 118 px.
- **Raios aninhados:** card e menu com 28 px e padding de 16 px; controles internos 12 px (28 − 16). Veja a regra de borda em "Superfícies, raios e alturas".
- **Esquerda (440 px, topo em 24 px):** um card compacto com voltar, nome, online/offline, último contato e, numa linha, Bateria, Rede, Armazenamento e Memória (sem ícones, só título e valor). Abaixo, um card com **abas de texto sublinhadas** (ativa: texto `ink`, peso 600, sublinhado 2 px azul; inativa: `soft`, sem borda): Comandos · Leitura SSW · Apps · JSON. O card tem **altura automática** (conteúdo limitado a 340 px, rola por dentro). Fontes menores que o resto do painel (nome 17 px, texto 11–12,5 px).
- **Aba Comandos:** apenas 4 botões em uma linha, ícone em cima e rótulo curto embaixo (Bloquear, Recarregar, Capturar, Reiniciar em vermelho) e a nota "Chegam em até 30 s.". **Sem campo de mensagem e sem lista de últimos comandos** nesta tela (decisão do design); mantenha os endpoints e componentes existentes, só não os renderize aqui.
- **Direita (440 px, 24 px de margem):** card **Aparelho** (modelo, serial, Android, patch, ligado há, app StarX, kiosk, usuário no SSW, cadastro) e card **Configuração pelo painel** (status, perfil, apps gerenciados, salvar e reaplicar), alinhados ao topo e à base do menu lateral.
- **Centro livre (entre as colunas):** marcador de posição com círculo de precisão e um card com coordenadas, precisão, fonte, idade e "Abrir no Google Maps"; crédito do mapa embaixo. Cores do mapa: escuro `#0C1220` (ruas `#162036`/`#1F2D49`), claro `#E4EDF2`.
- **Regras de exibição:**
  - Perfil sem suporte a apps gerenciados: a seção "Apps gerenciados pelo perfil" **não aparece**.
  - Kiosk em modo **site** (`mode: "web"`): a aba **Apps** (instalados) **não aparece**.
  - Sem localização: sem mapa; o fundo é o canvas sólido e o card da posição vira uma mensagem curta.
- Alvos de 44 px; texto sempre com contraste de 4,5:1 sobre os cards sólidos.

## Mobile (até 767 px)

Referência: boards "Mobile · Aparelhos / Ações rápidas (+) / Dispositivo / Conta" em claro e escuro (390 × 844).

- **Sem menu lateral: barra inferior** flutuante e sólida (12 px das bordas, 72 px de altura, raio 28 = 20 do item + 8 de padding) com 5 botões, nesta ordem: **Ao vivo** (Acompanhamento, ícone `radio`), **Cargas** (`truck`), **+** no meio, **Aparelhos** (`smartphone`) e **Conta** (`user-round`). Item ativo: fundo `blue-tint`, ícone e texto `blue-deep`, peso 600. Rótulos de 11 px sob ícones de 22 px.
- **+ (ações rápidas):** botão de 56 px na cor de ação, no centro da barra. Ao tocar, vira ×  e abre uma **folha sólida** logo acima da barra com três ações: **Consultar erro** (erros de bipagem), **Consultar colaborador** e **Consultar carga**, cada uma com ícone, título, subtítulo e chevron (60 px de altura). Fecha ao tocar fora, no × ou ao escolher uma ação. Sem scrim translúcido; o foco vai para a folha ao abrir (`aria-expanded` no botão).
- **Conta:** reúne o que não cabe na barra: Cadastro (Apps, Perfis), Administração (Usuários, Privacidade), Cadastrar aparelho e Sair. O cartão do usuário no topo tem um chevron e abre "Minha conta". O alternador de tema fica no cabeçalho.
- **Cabeçalho:** símbolo, título da página (Space Grotesk 22 px) e alternador de tema. Margem lateral de 16 px. O conteúdo ganha `padding-bottom` para não ficar atrás da barra.
- **Aparelhos:** a tabela vira **lista de cards** (serial em mono, perfil, ícones de conexão e kiosk, ícone e % da bateria, última comunicação; texto curto só nos estados fora do normal). "Cadastrar aparelho" em botão de largura total (48 px). Filtros em chips que rolam na horizontal.
- **Dispositivo:** o mapa ocupa o topo (cerca de 340 px) e uma **folha sólida** sobe por cima, com raio de 28 px só nos cantos de cima. Dentro: nome e estado, quatro dados em uma linha, abas sublinhadas, os 4 comandos em uma linha, depois os cards Aparelho e Configuração em coluna única. A barra inferior continua visível, com Aparelhos ativo. As regras de exibição são as mesmas do desktop.
- Mesmos tokens, mesma regra de borda, alvos de 44 px ou mais, sem transparência. Tabelas largas viram lista de cards; JSON e logs rolam na horizontal dentro do card.
- As rotas de Cargas, Erros de bipagem e Colaboradores seguem a pergunta do passo do menu lateral: se não existirem, os atalhos ficam ocultos ou apontam para páginas vazias.

## Telas do painel (referência: pasta `referencias/`)

As capturas PNG mostram o resultado; os arquivos em `referencias/html/` trazem o mesmo quadro com todas as medidas e textos. O índice está em `referencias/INDICE.md`. Se este texto e a referência divergirem em medida, vale a referência.

Todas as telas têm captura em claro e escuro, desktop (1440 px) e mobile (390 px), em `referencias/desktop-claro|escuro` e `referencias/mobile-claro|escuro`. **Os nomes, números, placas, serials e IPs das capturas são dados de exemplo inventados**: use os dados reais do painel. Todas usam o menu lateral recolhido, exceto onde dito, e a regra de borda. Em cada tela o fim do conteúdo principal alinha com o fim do menu lateral.

### Acompanhamento (ao vivo) — `Acompanhamento-*`, `Mobile-acompanhamento-*`
- Um card por colaborador logado, em tempo real. Abaixo do nome, a função em andamento (Carga de Manifesto, Descarga de Coleta, Descarga de Manifesto) ou "Sem função atribuída".
- Bipagem ok: só a borda do card pulsa em verde; erro: pulsa em vermelho. Com `prefers-reduced-motion` não anima, só o texto muda.
- Estados: Em operação, Parado (sem bipar há mais de 5 min, configurável), Logado (sem carga) e Tela desligada. Ritmo = volumes por hora nos últimos 15 min; término estimado = faltam ÷ ritmo.
- Card: raio 28, padding 16, blocos internos 12. 3 colunas em 1440 px, 2 e 1 abaixo disso. Sem transparência.

### Cargas — `Cargas-*`, `Cargas-filtros-*`, `Mobile-cargas-*`
- Uma linha por função iniciada: início, placa, função, colaborador, coletor (link para o aparelho), volumes bipados/total, valor, duração e situação (Em andamento, Concluída, Com divergência, Interrompida), com ícone e texto. Mais recentes primeiro. Só Em andamento tem o link "Acompanhar" (abre o ao vivo filtrado no colaborador) e a duração corre em tempo real.
- Clicar na linha abre o detalhe da carga. Filtros num painel sólido sobre a tabela (período, situação, função, unidade, colaborador, coletor). Mobile: cards e folha de filtros.

### Detalhe da carga — `Carga-detalhe-*`, `Carga-grafico-sem-erros-*`, `Mobile-carga-*`
- Colaborador (coletor com link, início, cargas de hoje), total lido e faltante (volumes, peso, valor; lidos em verde, faltam em vermelho), tempos (carga, ritmo, término estimado, última bipagem).
- Gráfico de barras a cada 5 min: lidos em verde e erros em vermelho empilhados; faixa tracejada vermelha na janela com mais erros e contorno verde no pico de acertos. Com erros, o título conta o que houve; sem erros, mostra a taxa de assertividade.
- Histórico: hora, código, resultado (ícone), mensagem do SSW, posição de leitura, intervalo desde a bipagem anterior (1 min ou mais em âmbar). Erro não avança a posição.

### Consultar carga — `Consulta-carga-*`, `Mobile-consulta-*`
- Um campo só: código do volume (14 dígitos) ou CTRC, o sistema detecta. Mostra a carga e cada bipagem do volume, ou a lista de volumes do CTRC (sem leitura = "Aguardando leitura"). Sem resultado: "Nada encontrado para este código". Buscas recentes ficam no aparelho do usuário.

### Erros de bipagem — `Erros-bipagem-*`, `Mobile-erros-*`
- Erros por tipo (mensagem do SSW, ocorrências, participação, última vez); clicar filtra o histórico. Histórico: data e hora, mensagem, código (— se não leu), colaborador, carga (link) e coletor (link). Filtros fixos à esquerda no desktop; mobile pelo + > Consultar erro.

### Colaboradores — `Colaboradores-*`, `Mobile-colaboradores-*`
- Uma linha por colaborador: último login, cargas, total descarregado, score com tendência (seta verde para cima, vermelha para baixo, traço cinza quando neutro, até 1 p.p., comparado ao período anterior), coletor mais usado e última carga (links). Score: Ótimo 85% ou mais (verde), Regular 70–84% (âmbar), Atenção abaixo de 70% (vermelho); cortes são sugestão. Padrão: últimos 30 dias.

### Cadastro (códigos) — `Cadastro-*`, `Mobile-cadastro-*`
- Formulário "Novo código": nome, limite de aparelhos, perfil, validade e "Criar código"; configuração avançada recolhida, com JSON em mono e validação (o JSON complementa o perfil). Tabela "Códigos criados": nome, código (copiar), usos (barra), validade, perfil, status com ícone e texto (Ativo, Expirado, Revogado). Revogar pede confirmação.

### Apps — `Apps-*`, `Mobile-apps-*`
- Versão atual do kiosk em destaque; tabela de todas as versões (Atual e Piloto marcadas, o que mudou, coletores em uso e em piloto, ícone de frasco). Envio de nova versão (.apk e descrição obrigatória; "liberar primeiro em piloto" é sugestão). Envio de aplicativo para o repositório (.apk e nome exibido nos aparelhos).

### Perfis — `Perfis-lista-*`, `Perfil-*`, `Mobile-perfil*`
- Lista: perfil, modo (Site, App único, Grade de apps, com ícone), aparelhos, criado em, atualizado em, "Novo perfil". Perfil aberto: identificação acima das abas Kiosk, Tela, Segurança e JSON. Campos de tempo seguem "0 = nunca". PIN com três opções (o campo só aparece em "Definir um PIN"). O JSON reúne todas as abas, é editável, valida e atualiza o formulário (e vice-versa). Mobile: Salvar fixo no rodapé.

### Usuários — `Usuarios-*`, `Mobile-usuarios-*`
- Tabela: usuário, cargo, situação (Ativo/Desativado, ícone e texto), último login, sessões, editar. "Novo usuário" no topo. Editar abre painel à direita (nome, e-mail, cargo, nova senha, zerar 2FA; a situação só aparece para administradores). Novo: nome, usuário, e-mail, papel, senha inicial, repetir senha.
- Na mesma tela, abaixo: **Bloqueios ativos** (conta bloqueada após mais de 5 senhas erradas, com "Desbloquear"), **Sessões ativas** (com "Encerrar", exceto a atual) e **Auditoria** (data e hora, evento, conta, IP, detalhe, gravidade Info/Aviso/Crítico, com filtros e paginação). Mobile: quatro abas (Usuários, Bloqueios, Sessões, Auditoria).

### Privacidade (LGPD, art. 18) — `Privacidade-*`, `Privacidade-anonimizar-*`, `Mobile-privacidade-*`
- Atende pedidos de colaboradores sobre os próprios dados: confirmar o que existe, entregar uma cópia e anonimizar (três cartões no topo).
- Tabela com todos os colaboradores: nome (e usuário do SSW), cargas, bipagens, primeira bipagem, última bipagem e as ações **Exportar** e **Anonimizar**. Busca por **usuário do SSW**.
- Anonimizar abre confirmação (caixa no desktop, folha de baixo no mobile): nome e usuário do SSW viram um código, cargas e bipagens ficam nos relatórios sem identificar a pessoa; não dá para desfazer; digitar o usuário do SSW para confirmar; "Exportar cópia antes". Linha anonimizada mostra a data no lugar das ações. Sugestões da interface: o formato do Exportar (CSV, JSON ou PDF) está em aberto; registrar cada pedido na Auditoria.

### Conta — `Conta-*`, `Mobile-minha-conta-*`
- Perfil (nome, e-mail, cargo só leitura, selo de 2FA ativo/desativado, edição), senha em bloco à parte, aparência (Claro, Escuro, Sistema), notificações (onde receber: celular e painel; quando avisar: carga iniciada, concluída, encerrada sem concluir, erro de bipagem), verificação em duas etapas (passkeys, app autenticador se houver, códigos de recuperação), navegadores confiáveis e minhas sessões (a atual fica marcada). Mobile: abas Perfil, Segurança e Acessos.

### Página 404 — `Erro-404-*`, `Mobile-404-*`
- Mantém o menu lateral (ou a barra inferior no mobile), sem item ativo. Ilustração animada (`web/NotFoundIllustration.tsx` e `web/not-found.css`), "404", "Página não encontrada", texto "O endereço não existe ou foi movido…", o endereço pedido em mono e os botões "Ir para o Acompanhamento" e "Voltar". Sem login, mesma tela sem o menu, com o botão levando ao Entrar. Respeita `prefers-reduced-motion`.

## Notificações (popups) — `Notificacoes-*`, `Mobile-notificacoes-*`

Componente pronto em `web/Toast.tsx` (só a parte visual).
- Quatro tipos, sempre com **ícone + título + mensagem + hora + botão de fechar** (a cor nunca vale sozinha): Sucesso (círculo com visto), Informativo (i), Alerta (triângulo), Crítico (círculo com X). Borda 1 px na cor do tipo (`--icon-*`), fundo `--surface`, tile do ícone com `--*-tint`.
- Duas formas: Padrão e Com ação (até 2 botões de 40 px, 44 px no mobile; no Crítico o principal é vermelho e preenchido).
- Raio 28 (= 12 do tile + 16 de padding), largura até 440 px. É um dos poucos elementos com sombra (`--shadow-float`).
- Duração: Sucesso e Informativo 5 s, Alerta 8 s, Crítico até fechar; barra de 4 px na base mostra o tempo. Pausa ao passar o mouse ou focar. Desktop: canto superior direito, a 24 px da borda; mobile: topo, largura da tela. No máximo 3 visíveis, o mais novo em cima. Sucesso e Informativo usam `role="status"`; Alerta e Crítico, `role="alert"`.
- As mensagens de carga iniciada, concluída, encerrada sem concluir e erro de bipagem seguem as preferências de notificação da tela Conta.

## Android (app Kotlin)

- Tela do kiosk e rodapé: fundo `starx_night` `#0A0F1A` (substitui `#001425`), cards `starx_night_surface` `#131C2E`, texto `starx_night_ink`, acento `starx_night_accent` `#16B4F8`.
- Telas de configuração (claras): acento `starx_blue`, fundo `starx_canvas`.
- Ícone do app: adaptativo (`assets/android/`), com camada monocromática para ícones temáticos do Android 13+. `ic_kiosk` troca o escudo pelo símbolo.
- Fontes: Space Grotesk (títulos) e Inter (texto) como recursos de fonte, no lugar de Outfit. Manter IBM Plex Mono para dados de máquina.
- Sem Animate UI no Android (é do painel web).

## Não fazer

- Outro azul, outro matiz de acento ou gradiente colorido no fundo (o acento é só `#0284C7` / `#16B4F8`).
- Badge de estado com texto na lista de aparelhos; cor sem forma diferente para indicar estado.
- Preto puro no modo escuro, ou branco puro de fundo no claro (usar `canvas`). `#EBF3F7` nunca como cor de texto.
- Ícone estático onde há versão animada.
- Sombra em cartão, transparência, desfoque ou vidro (a sombra `--shadow-float` é só de Toast, Modal, Drawer e flyout).
- Raios soltos que não sigam raio externo = interno + padding.
