-- Finanças do zero (desktop/PLANO_FINANCAS.md). As tabelas antigas continuam intactas.
-- Valores em centavos (BIGINT). Pode rodar mais de uma vez.

CREATE TABLE IF NOT EXISTS fin_contas (
    id SERIAL PRIMARY KEY,
    nome VARCHAR(60) NOT NULL,
    tipo VARCHAR(20) NOT NULL DEFAULT 'corrente'
        CHECK (tipo IN ('corrente', 'poupanca', 'carteira', 'investimento')),
    cor VARCHAR(20) NOT NULL DEFAULT 'azul',
    saldo_inicial BIGINT NOT NULL DEFAULT 0,
    arquivada BOOLEAN NOT NULL DEFAULT FALSE,
    criado_em TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS fin_cartoes (
    id SERIAL PRIMARY KEY,
    nome VARCHAR(60) NOT NULL,
    cor VARCHAR(20) NOT NULL DEFAULT 'roxo',
    limite BIGINT NOT NULL DEFAULT 0,
    dia_fechamento SMALLINT NOT NULL CHECK (dia_fechamento BETWEEN 1 AND 31),
    dia_vencimento SMALLINT NOT NULL CHECK (dia_vencimento BETWEEN 1 AND 31),
    conta_pagamento_id INTEGER REFERENCES fin_contas(id) ON DELETE SET NULL,
    arquivado BOOLEAN NOT NULL DEFAULT FALSE,
    criado_em TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS fin_categorias (
    id SERIAL PRIMARY KEY,
    nome VARCHAR(40) NOT NULL,
    tipo VARCHAR(10) NOT NULL CHECK (tipo IN ('entrada', 'saida')),
    cor VARCHAR(20) NOT NULL DEFAULT 'cinza',
    icone VARCHAR(30) NOT NULL DEFAULT 'circulo',
    arquivada BOOLEAN NOT NULL DEFAULT FALSE,
    criado_em TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS fin_metas (
    id SERIAL PRIMARY KEY,
    titulo VARCHAR(80) NOT NULL,
    valor_alvo BIGINT NOT NULL CHECK (valor_alvo > 0),
    prazo DATE,
    conta_id INTEGER REFERENCES fin_contas(id) ON DELETE SET NULL,
    cor VARCHAR(20) NOT NULL DEFAULT 'verde',
    concluida_em DATE,
    criado_em TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS fin_recorrentes (
    id SERIAL PRIMARY KEY,
    descricao VARCHAR(120) NOT NULL,
    tipo VARCHAR(10) NOT NULL CHECK (tipo IN ('entrada', 'saida')),
    valor BIGINT NOT NULL CHECK (valor > 0),
    categoria_id INTEGER REFERENCES fin_categorias(id) ON DELETE SET NULL,
    conta_id INTEGER REFERENCES fin_contas(id) ON DELETE SET NULL,
    cartao_id INTEGER REFERENCES fin_cartoes(id) ON DELETE SET NULL,
    dia SMALLINT NOT NULL CHECK (dia BETWEEN 1 AND 31),
    inicio DATE NOT NULL,
    fim DATE,
    ativo BOOLEAN NOT NULL DEFAULT TRUE,
    criado_em TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS fin_lancamentos (
    id SERIAL PRIMARY KEY,
    tipo VARCHAR(20) NOT NULL
        CHECK (tipo IN ('entrada', 'saida', 'transferencia', 'pagamento_fatura')),
    descricao VARCHAR(120) NOT NULL,
    valor BIGINT NOT NULL CHECK (valor > 0),
    data DATE NOT NULL,
    categoria_id INTEGER REFERENCES fin_categorias(id) ON DELETE SET NULL,
    -- origem do dinheiro; apagar uma conta com lançamentos é recusado
    conta_id INTEGER REFERENCES fin_contas(id) ON DELETE RESTRICT,
    conta_destino_id INTEGER REFERENCES fin_contas(id) ON DELETE RESTRICT,
    cartao_id INTEGER REFERENCES fin_cartoes(id) ON DELETE RESTRICT,
    fatura_mes VARCHAR(7),
    parcela_num SMALLINT,
    parcela_total SMALLINT,
    grupo_parcela INTEGER,
    recorrente_id INTEGER REFERENCES fin_recorrentes(id) ON DELETE SET NULL,
    meta_id INTEGER REFERENCES fin_metas(id) ON DELETE SET NULL,
    -- false = previsto (ainda não aconteceu)
    pago BOOLEAN NOT NULL DEFAULT TRUE,
    observacao TEXT,
    criado_em TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS fin_lancamentos_data ON fin_lancamentos (data);
CREATE INDEX IF NOT EXISTS fin_lancamentos_conta ON fin_lancamentos (conta_id);
CREATE INDEX IF NOT EXISTS fin_lancamentos_fatura ON fin_lancamentos (cartao_id, fatura_mes);

CREATE TABLE IF NOT EXISTS fin_orcamentos (
    id SERIAL PRIMARY KEY,
    categoria_id INTEGER NOT NULL REFERENCES fin_categorias(id) ON DELETE CASCADE,
    -- sem mês = vale para todos os meses
    mes VARCHAR(7),
    limite BIGINT NOT NULL CHECK (limite > 0)
);

CREATE UNIQUE INDEX IF NOT EXISTS fin_orcamentos_padrao ON fin_orcamentos (categoria_id) WHERE mes IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS fin_orcamentos_do_mes ON fin_orcamentos (categoria_id, mes) WHERE mes IS NOT NULL;

INSERT INTO fin_categorias (nome, tipo, cor, icone)
SELECT nome, tipo, cor, icone FROM (VALUES
    ('Alimentação', 'saida', 'laranja', 'talheres'),
    ('Mercado', 'saida', 'verde', 'carrinho'),
    ('Transporte', 'saida', 'azul', 'onibus'),
    ('Moradia', 'saida', 'roxo', 'casa'),
    ('Contas', 'saida', 'cinza', 'recibo'),
    ('Lazer', 'saida', 'rosa', 'lazer'),
    ('Saúde', 'saida', 'vermelho', 'saude'),
    ('Educação', 'saida', 'amarelo', 'estudo'),
    ('Igreja', 'saida', 'roxo', 'igreja'),
    ('Pessoal', 'saida', 'cinza', 'pessoa'),
    ('Salário', 'entrada', 'verde', 'maleta'),
    ('Freela', 'entrada', 'azul', 'notebook'),
    ('Outras entradas', 'entrada', 'cinza', 'circulo')
) AS padrao (nome, tipo, cor, icone)
WHERE NOT EXISTS (SELECT 1 FROM fin_categorias);
