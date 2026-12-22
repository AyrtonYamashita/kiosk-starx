-- Histórico de rotas dos celulares e número do chip (docs/celulares.md).
--
-- Rota: o app grava a posição só no expediente da empresa (dias e horário abaixo, no fuso da operação), um ponto a cada
-- 15 s ou 25 m em movimento e um a cada 5 min parado, e manda junto com o check-in. Guarda de 30 dias
-- (ROUTE_RETENTION_DAYS, .lgpd/retention.md). Fora do expediente o painel continua só com a última posição.
CREATE TABLE device_route_points (
  tenant_id   uuid NOT NULL REFERENCES tenants (id) ON DELETE CASCADE,
  device_id   uuid NOT NULL REFERENCES devices (id) ON DELETE CASCADE,
  at          timestamptz NOT NULL,
  lat         double precision NOT NULL CHECK (lat BETWEEN -90 AND 90),
  lon         double precision NOT NULL CHECK (lon BETWEEN -180 AND 180),
  accuracy_m  real,
  speed_mps   real,
  PRIMARY KEY (device_id, at)
);
-- limpeza pelo prazo de guarda
CREATE INDEX device_route_points_at_idx ON device_route_points (at);

ALTER TABLE device_route_points ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON device_route_points TO kiosk_app
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

-- Expediente da gravação, por empresa: dias da semana (0 = domingo … 6 = sábado) e horário em minutos desde a
-- meia-noite (início incluído, fim excluído; fim menor que o início = passa da meia-noite).
-- Padrão: segunda a sábado, 06h às 22h.
ALTER TABLE ops_settings
  ADD COLUMN route_history boolean NOT NULL DEFAULT true,
  ADD COLUMN route_days    smallint[] NOT NULL DEFAULT '{1,2,3,4,5,6}',
  ADD COLUMN route_start   smallint NOT NULL DEFAULT 360 CHECK (route_start BETWEEN 0 AND 1439),
  ADD COLUMN route_end     smallint NOT NULL DEFAULT 1320 CHECK (route_end BETWEEN 0 AND 1440);

-- Número do chip digitado no painel (muitos chips não trazem o número gravado; o que o aparelho lê vem em
-- info.telephony.sims).
ALTER TABLE devices ADD COLUMN phone_number text CHECK (char_length(phone_number) <= 32);
