# Coletores e celulares

O painel separa dois tipos de aparelho (`devices.kind`):

- **Coletor** (`collector`): coletor de carga. Lê o SSW e aparece em Acompanhamento, Cargas, Erros, Colaboradores e
  Relatórios. Todos os aparelhos cadastrados antes desta separação são coletores.
- **Celular** (`phone`): celular de funcionário. Só gestão do aparelho; nunca lê o SSW (`OPS_READER_ON_SQL` exige
  `kind = 'collector'`).

Vale para todas as empresas (não é módulo do plano).

## Como um aparelho ganha o tipo

- O **código de cadastro** leva o tipo (`enrollment_codes.kind`); o aparelho cadastrado com ele já entra classificado.
- Na ficha do aparelho, **Tipo → mudar para celular/coletor** (com confirmação e registro `device_kind_changed`). A
  leitura do SSW liga ou desliga no próximo contato; o histórico de cargas fica guardado.

## Responsável

`devices.assignee` (texto livre: nome, matrícula) e `assigned_at`, atribuídos no painel (ficha do celular). Cada troca
fica registrada (`device_assigned`).

## Nível de controle

O app informa `info.app.isDeviceOwner`:

- **Controle total** (dono do aparelho, configurado zerado por QR/adb): bloqueio de desinstalação, Configurações com
  PIN, restrições, modo perdido travado, kiosk.
- **Só monitorado** (celular da empresa que não pôde ser zerado): telemetria, alarme e bloqueio de tela via
  administrador do dispositivo; desinstalação só depois de desativar o administrador (o painel será avisado); sem
  Configurações com senha nem modo perdido travado.

## Chip, consumo de dados e histórico de rotas (app 0.5.11)

- **Chip**: `info.telephony.sims` (gaveta, operadora, número). Muitos chips não trazem o número gravado: o painel deixa
  digitar (`devices.phone_number`), e o número lido do chip, quando existe, tem preferência.
- **Consumo**: `info.usage` (NetworkStatsManager; precisa do controle total): bytes de dados móveis e Wi-Fi por dia nos
  últimos 31 dias e os 8 apps que mais gastaram no mês. Refeito a cada 10 min.
- **Rotas**: só celulares e só no **expediente** da empresa (`ops_settings.route_*`, padrão seg a sáb, 06h–22h, no fuso
  da operação; muda no painel, aba Rota → Alterar, só administradores). No expediente o GPS entrega a cada 15 s e o
  `RouteRecorder` guarda um ponto a cada 25 m andados (ou 5 min parado), numa fila em disco (`route.jsonl`) que vai no
  check-in até o painel confirmar (`routeUpTo`). O servidor descarta o que cair fora do expediente e apaga com 30 dias
  (`ROUTE_RETENTION_DAYS`). Fora do expediente, só a última posição, como antes. LGPD: `.lgpd/data-map.md` (A010).

## Próximas etapas

1. ~~Tipo, abas Coletores/Celulares em Aparelhos, responsável, coletores separados da Operação.~~
2. ~~Telemetria do celular: sinal Wi-Fi e 4G/5G (dBm, tipo de rede, operadora), dados móveis (dia/mês, por app),
   localização com histórico.~~ Falta: saúde da bateria.
3. Segurança no modo livre: bloqueio de desinstalação, Configurações com PIN (app escondido + liberação temporária),
   restrições (localização, modo avião, redes, VPN, data/hora, redefinição), modo perdido com alarme no volume máximo.
4. Apps mais usados (precisa do "Acesso ao uso" liberado uma vez na instalação).
