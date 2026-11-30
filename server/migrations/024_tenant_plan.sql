-- Plano da empresa (venda por dispositivo): limite de coletores e módulos contratados.
--
--  - device_limit: quantos coletores a empresa pode ter cadastrados (os transferidos para outra empresa não contam).
--    NULL = sem limite. O cadastro de um coletor novo acima do limite é recusado; recadastrar um que já está na empresa
--    (mesmo serial) continua valendo.
--  - modules: módulos além do kiosk/MDM, que é a base. Hoje só 'ssw_reader' (leitura do SSW: Acompanhamento, Cargas,
--    erros de bipagem e o leitor nos coletores).

ALTER TABLE tenants
    ADD COLUMN device_limit integer CHECK (device_limit IS NULL OR device_limit >= 0),
    ADD COLUMN modules text[] NOT NULL DEFAULT '{}' CHECK (modules <@ ARRAY['ssw_reader']::text[]);

-- as empresas que já existem usam a leitura do SSW
UPDATE tenants SET modules = ARRAY['ssw_reader'];
