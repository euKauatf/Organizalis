-- Metas: histórico de quanto foi guardado ou retirado. Pode rodar mais de uma vez.

ALTER TABLE fin_metas
    ADD COLUMN IF NOT EXISTS icone VARCHAR(30) NOT NULL DEFAULT 'porquinho';

CREATE TABLE IF NOT EXISTS fin_metas_movimentos (
    id SERIAL PRIMARY KEY,
    meta_id INTEGER NOT NULL REFERENCES fin_metas(id) ON DELETE CASCADE,
    -- positivo = guardou; negativo = retirou
    valor BIGINT NOT NULL CHECK (valor <> 0),
    data DATE NOT NULL,
    -- transferência entre contas criada junto; apagá-la apaga o movimento
    lancamento_id INTEGER REFERENCES fin_lancamentos(id) ON DELETE CASCADE,
    criado_em TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS fin_metas_movimentos_meta ON fin_metas_movimentos (meta_id, data);
