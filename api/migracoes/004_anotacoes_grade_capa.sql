ALTER TABLE anotacoes ADD COLUMN IF NOT EXISTS ordem integer;
ALTER TABLE anotacoes ADD COLUMN IF NOT EXISTS largura smallint;
ALTER TABLE anotacoes ADD COLUMN IF NOT EXISTS altura smallint;
ALTER TABLE anotacoes ADD COLUMN IF NOT EXISTS capa varchar(255);
