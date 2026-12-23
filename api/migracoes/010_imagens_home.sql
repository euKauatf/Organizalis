CREATE TABLE IF NOT EXISTS imagens_home (
    nome varchar(80) PRIMARY KEY,
    tipo varchar(20) NOT NULL,
    dados bytea NOT NULL,
    enviada_em timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE imagens_home ALTER COLUMN dados SET STORAGE EXTERNAL;
