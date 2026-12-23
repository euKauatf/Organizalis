ALTER TABLE anotacoes ADD COLUMN IF NOT EXISTS editado_em timestamptz;
ALTER TABLE anotacoes ADD COLUMN IF NOT EXISTS fixado_em timestamptz;
UPDATE anotacoes SET editado_em = COALESCE(data_criacao, now()) WHERE editado_em IS NULL;
ALTER TABLE anotacoes ALTER COLUMN editado_em SET DEFAULT now();
