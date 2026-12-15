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

## Próximas etapas

1. ~~Tipo, abas Coletores/Celulares em Aparelhos, responsável, coletores separados da Operação.~~
2. Telemetria do celular: sinal Wi-Fi e 4G/5G (dBm, tipo de rede, operadora), dados móveis (dia/mês, por app),
   bateria (saúde, temperatura), localização com histórico.
3. Segurança no modo livre: bloqueio de desinstalação, Configurações com PIN (app escondido + liberação temporária),
   restrições (localização, modo avião, redes, VPN, data/hora, redefinição), modo perdido com alarme no volume máximo.
4. Apps mais usados (precisa do "Acesso ao uso" liberado uma vez na instalação).
