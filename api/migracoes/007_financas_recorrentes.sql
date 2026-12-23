-- Meses já gerados de cada recorrente (desktop/PLANO_FINANCAS.md, etapa 3). Pode rodar mais de uma vez.

CREATE TABLE IF NOT EXISTS fin_recorrentes_meses (
    recorrente_id INTEGER NOT NULL REFERENCES fin_recorrentes(id) ON DELETE CASCADE,
    mes VARCHAR(7) NOT NULL,
    lancamento_id INTEGER REFERENCES fin_lancamentos(id) ON DELETE SET NULL,
    PRIMARY KEY (recorrente_id, mes)
);

CREATE INDEX IF NOT EXISTS fin_recorrentes_meses_lancamento ON fin_recorrentes_meses (lancamento_id);
CREATE INDEX IF NOT EXISTS fin_lancamentos_recorrente ON fin_lancamentos (recorrente_id);
