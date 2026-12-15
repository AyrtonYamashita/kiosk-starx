-- Coletores e celulares no mesmo painel (docs/celulares.md):
--  - kind: 'collector' (coletor de carga: leitura do SSW, Acompanhamento, Cargas, Relatórios) ou 'phone' (celular de
--    funcionário: só gestão do aparelho). Os aparelhos que já existem são coletores.
--  - assignee: quem está com o aparelho, atribuído no painel (texto livre: nome, matrícula…); assigned_at: desde quando.
--  - o código de cadastro leva o tipo: o aparelho cadastrado com ele já entra classificado.
ALTER TABLE devices
    ADD COLUMN kind        text NOT NULL DEFAULT 'collector' CHECK (kind IN ('collector', 'phone')),
    ADD COLUMN assignee    text CHECK (char_length(assignee) <= 80),
    ADD COLUMN assigned_at timestamptz;
CREATE INDEX devices_tenant_kind_idx ON devices (tenant_id, kind);

ALTER TABLE enrollment_codes
    ADD COLUMN kind text NOT NULL DEFAULT 'collector' CHECK (kind IN ('collector', 'phone'));
