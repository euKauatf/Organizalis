-- Tabelas que já existiam antes da migração 001. Só roda ao criar uma conta nova no
-- servidor, num banco vazio. As outras tabelas e colunas vêm das migrações.
CREATE TABLE agenda_tarefas (
    id SERIAL PRIMARY KEY,
    titulo VARCHAR(255) NOT NULL,
    descricao TEXT,
    data_tarefa DATE NOT NULL,
    concluida BOOLEAN DEFAULT FALSE,
    criado_em TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE anotacoes (
    id SERIAL PRIMARY KEY,
    titulo VARCHAR(255) NOT NULL,
    emoji VARCHAR(10) DEFAULT '📝',
    cor VARCHAR(50) DEFAULT '#EAF1EE',
    tipo VARCHAR(20) DEFAULT 'pasta',
    parent_id INTEGER REFERENCES anotacoes(id) ON DELETE CASCADE,
    conteudo TEXT DEFAULT '',
    data_criacao TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
