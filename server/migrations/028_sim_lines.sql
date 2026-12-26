-- Linhas de um celular, digitadas no painel (aba Identidade da configuração do aparelho), por gaveta do chip:
-- {"0": {"number": "(65) 99999-0000", "planMb": 5120}, "1": {...}}. O número vale quando o chip não informa o dele;
-- a franquia (MB por mês) faz a ficha mostrar o consumo contra ela, com barra. NULL = nada digitado.
-- phone_number continua sendo o número da primeira linha (o que já existia e as listas usam).
ALTER TABLE devices ADD COLUMN sim_lines jsonb;
