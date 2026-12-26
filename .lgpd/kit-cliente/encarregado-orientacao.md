# Governança de Encarregado / Canal de Privacidade

> **Modelo para o cliente** (controlador). O fornecedor do Sentinel MDM é operador; este documento é preenchido e validado pelo cliente. Escrito a partir do uso real em 2026-11-22.

**Regime adotado**: Rota A — Encarregado formal (Art. 41 LGPD + Res. CD/ANPD nº 18/2024). O controlador **não é ATPP**, então a designação é **obrigatória**.
**Data de formalização**: **PENDENTE**. O usuário não tem estas informações (2026-11-22). Pendência organizacional **P0** em `gaps.md`.

## Rota A — Encarregado designado (a preencher pela empresa)
- **Controlador (razão social / CNPJ)**: `PENDENTE`
- **Ato formal de designação** (documento escrito, datado e assinado; Res. 18/2024, Art. 3º): `PENDENTE`
- **Modalidade**: `PENDENTE` (pessoa natural interna/externa **ou** pessoa jurídica / DPO as a Service)
- **Nome / razão social**: `PENDENTE`
- **Pessoa natural responsável** (obrigatório se PJ; Res. 18/2024, Art. 9º, § 1º): `PENDENTE`
- **Substituto formal** (Res. 18/2024, Art. 5º): `PENDENTE`
- **Avaliação de conflito de interesses** (Arts. 17–19): `PENDENTE`. Evitar quem decide finalidades e meios do Sentinel MDM (ex.: quem administra o sistema ou a operação) sem salvaguardas de independência.

## Canal público de comunicação (obrigatório)
Sugestões técnicas, a confirmar pela empresa:
- **E-mail dedicado**: ex. `privacidade@<domínio da empresa>`. Precisa ser uma caixa monitorada; o prazo de resposta completa ao titular é de 15 dias (Art. 19, II).
- **Página pública**: ex. `https://kiosk.pstarx.com/privacidade`, acessível **sem login** (hoje todo o painel exige login).

## Onde divulgar no Sentinel MDM (preparação técnica)
Implementar depois que a identidade for definida (texto em `policies/`, L13):
1. **Painel**: página pública `/privacidade` com o aviso de privacidade e a identidade e contato do Encarregado; link no rodapé da tela de login e no menu Conta.
2. **Coletor (app)**: aviso curto na primeira vez que o colaborador usa o coletor e um item "Privacidade" na tela de configurações, com o resumo do que é coletado e o contato do Encarregado. Os colaboradores **não acessam o painel**, então o canal precisa chegar a eles pelo coletor e pelos canais internos (RH, mural, contrato).
3. **Canais internos**: política interna de uso dos coletores e de monitoramento, com o mesmo contato.

## Atribuições (Art. 41, § 2º + Res. 18/2024, Arts. 15–16)
Receber pedidos e reclamações dos colaboradores (acesso aos seus dados de produtividade, contestação de registros), receber comunicações da ANPD, orientar quem usa o painel e apoiar ROPA, RIPD, contratos com operadores e comunicação de incidentes.
