-- Hábitos: o que a pessoa quer fazer sempre e os dias em que fez. Pode rodar mais de uma vez.

CREATE TABLE IF NOT EXISTS habitos (
    id SERIAL PRIMARY KEY,
    nome VARCHAR(80) NOT NULL,
    cor VARCHAR(10) NOT NULL,
    -- domingo é 0
    dias_semana SMALLINT[] NOT NULL,
    -- antes dele, os dias não contam como falta
    inicio DATE NOT NULL,
    arquivado_em TIMESTAMPTZ,
    criado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS habitos_feitos (
    habito_id INTEGER NOT NULL REFERENCES habitos(id) ON DELETE CASCADE,
    data DATE NOT NULL,
    PRIMARY KEY (habito_id, data)
);
