ALTER TABLE anotacoes ADD COLUMN IF NOT EXISTS versao integer NOT NULL DEFAULT 1;
ALTER TABLE anotacoes ADD COLUMN IF NOT EXISTS gravada_por varchar(36);
ALTER TABLE anotacoes ADD COLUMN IF NOT EXISTS gravada_vez integer;
ALTER TABLE anotacoes ADD COLUMN IF NOT EXISTS copia_de integer;

CREATE TABLE IF NOT EXISTS anotacoes_imagens (
    nome varchar(40) PRIMARY KEY,
    tipo varchar(20) NOT NULL,
    dados bytea NOT NULL,
    enviada_em timestamptz NOT NULL DEFAULT now(),
    solta_em timestamptz
);
ALTER TABLE anotacoes_imagens ALTER COLUMN dados SET STORAGE EXTERNAL;
