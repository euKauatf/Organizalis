-- Repetição da Agenda em tabela própria (desktop/PLANO_REPETICAO.md). Pode rodar mais de uma vez.

CREATE TABLE IF NOT EXISTS agenda_series (
    id SERIAL PRIMARY KEY,
    -- o que cada repetição nova recebe
    titulo VARCHAR(255) NOT NULL,
    descricao TEXT,
    hora_inicio TIME,
    hora_fim TIME,
    categoria_id INTEGER REFERENCES agenda_categorias(id) ON DELETE SET NULL,
    -- 'diaria', 'semanal', 'mensal' ou 'anual', a cada quantos
    frequencia VARCHAR(10) NOT NULL,
    intervalo SMALLINT NOT NULL DEFAULT 1 CHECK (intervalo BETWEEN 1 AND 99),
    -- domingo é 0; só na semanal
    dias_semana SMALLINT[] NOT NULL DEFAULT '{}',
    -- o dia pedido: 31 continua 31 nos meses curtos
    dia_mes SMALLINT NOT NULL CHECK (dia_mes BETWEEN 1 AND 31),
    inicio DATE NOT NULL,
    fim DATE,
    -- data da série em que ela está; vazio quando terminou
    atual DATE,
    criado_em TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS agenda_series_puladas (
    serie_id INTEGER NOT NULL REFERENCES agenda_series(id) ON DELETE CASCADE,
    data DATE NOT NULL,
    PRIMARY KEY (serie_id, data)
);

ALTER TABLE agenda_tarefas
    ADD COLUMN IF NOT EXISTS serie_id INTEGER REFERENCES agenda_series(id) ON DELETE SET NULL,
    -- a data que a regra deu, mesmo que o compromisso tenha sido movido
    ADD COLUMN IF NOT EXISTS serie_data DATE;

-- dois PCs não criam a mesma repetição
CREATE UNIQUE INDEX IF NOT EXISTS agenda_tarefas_serie ON agenda_tarefas (serie_id, serie_data);

-- Cada repetição em aberto vira uma série. recorrencia e recorrencia_gerada ficam sem uso.
DO $$
DECLARE
    t RECORD;
    dia INTEGER;
    nova INTEGER;
BEGIN
    FOR t IN
        SELECT * FROM agenda_tarefas
        WHERE recorrencia IN ('diaria', 'semanal', 'mensal', 'anual')
          AND NOT recorrencia_gerada AND NOT COALESCE(concluida, FALSE) AND serie_id IS NULL
        ORDER BY id
    LOOP
        dia := EXTRACT(DAY FROM t.data_tarefa);
        -- mensal parada no fim de um mês curto: o dia certo está na repetição do mês anterior
        IF t.recorrencia = 'mensal' AND EXTRACT(DAY FROM t.data_tarefa + 1) = 1 THEN
            SELECT CASE WHEN COUNT(DISTINCT a.data_tarefa) = 1
                        THEN GREATEST(dia, MAX(EXTRACT(DAY FROM a.data_tarefa))::INTEGER)
                        ELSE dia END
            INTO dia
            FROM agenda_tarefas a
            WHERE a.recorrencia_gerada AND a.recorrencia = 'mensal' AND a.titulo = t.titulo
              AND a.serie_id IS NULL
              AND a.data_tarefa < DATE_TRUNC('month', t.data_tarefa)
              AND a.data_tarefa >= DATE_TRUNC('month', t.data_tarefa) - INTERVAL '1 month';
        END IF;

        INSERT INTO agenda_series
            (titulo, descricao, hora_inicio, hora_fim, categoria_id, frequencia, dias_semana,
             dia_mes, inicio, atual)
        VALUES
            (t.titulo, t.descricao, t.hora_inicio, t.hora_fim, t.categoria_id, t.recorrencia,
             CASE WHEN t.recorrencia = 'semanal'
                  THEN ARRAY[EXTRACT(DOW FROM t.data_tarefa)::SMALLINT] ELSE '{}' END,
             dia, t.data_tarefa, t.data_tarefa)
        RETURNING id INTO nova;

        UPDATE agenda_tarefas
        SET serie_id = nova, serie_data = data_tarefa, recorrencia_gerada = TRUE
        WHERE id = t.id;
    END LOOP;
END $$;
