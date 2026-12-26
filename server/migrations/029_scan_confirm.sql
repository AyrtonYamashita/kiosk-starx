-- Confirmação do alerta de erro grave na bipagem (app 0.5.12+: "Confirmar leitura" no alerta "Volume de outra carga").
-- Fica no próprio erro: quando o operador confirmou (hora do coletor, corrigida pelo relógio da API) e quem estava
-- logado no SSW naquele coletor. O aparelho e o código já estão na linha.
ALTER TABLE ops_scans ADD COLUMN confirmed_at timestamptz, ADD COLUMN confirmed_by text;
