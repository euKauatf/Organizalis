CREATE TABLE IF NOT EXISTS anotacoes_versoes (
    id serial PRIMARY KEY,
    anotacao_id integer NOT NULL REFERENCES anotacoes(id) ON DELETE CASCADE,
    conteudo text NOT NULL,
    palavras integer NOT NULL,
    motivo varchar(10) NOT NULL,
    escrita_em timestamptz,
    guardada_em timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS anotacoes_versoes_da_nota ON anotacoes_versoes (anotacao_id, id DESC);
ALTER TABLE anotacoes ADD COLUMN IF NOT EXISTS versao_guardada_em timestamptz;
