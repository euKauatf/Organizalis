-- Agenda: horário, repetição e categorias com cor.
-- Pode rodar mais de uma vez sem estragar nada (IF NOT EXISTS em tudo).

CREATE TABLE IF NOT EXISTS agenda_categorias (
    id SERIAL PRIMARY KEY,
    nome VARCHAR(40) NOT NULL,
    cor VARCHAR(20) NOT NULL DEFAULT 'azul',
    criado_em TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE agenda_tarefas
    -- sem horário = dia inteiro
    ADD COLUMN IF NOT EXISTS hora_inicio TIME,
    ADD COLUMN IF NOT EXISTS hora_fim TIME,
    -- 'diaria', 'semanal', 'mensal' ou 'anual'; vazio = não repete
    ADD COLUMN IF NOT EXISTS recorrencia VARCHAR(10),
    -- true quando a próxima repetição já foi criada (evita criar duas vezes ao marcar e desmarcar)
    ADD COLUMN IF NOT EXISTS recorrencia_gerada BOOLEAN NOT NULL DEFAULT FALSE,
    -- apagar a categoria deixa o compromisso sem categoria
    ADD COLUMN IF NOT EXISTS categoria_id INTEGER REFERENCES agenda_categorias(id) ON DELETE SET NULL;
