-- Turnos da operação (Relatórios: tempo médio por turno). Cada turno começa em `start` (minutos desde a meia-noite,
-- no fuso da operação) e vai até o começo do próximo; o último dá a volta na meia-noite. A carga entra no turno em
-- que começou. Padrão: Manhã 06h, Tarde 14h, Noite 22h; cada empresa ajusta em Relatórios.
ALTER TABLE ops_settings ADD COLUMN shifts jsonb NOT NULL
  DEFAULT '[{"name":"Manhã","start":360},{"name":"Tarde","start":840},{"name":"Noite","start":1320}]'::jsonb;
