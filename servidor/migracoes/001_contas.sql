CREATE TABLE contas (
    id SERIAL PRIMARY KEY,
    email VARCHAR(254) NOT NULL UNIQUE CHECK (email = lower(email)),
    nome VARCHAR(80) NOT NULL,
    senha TEXT NOT NULL,
    banco VARCHAR(63) NOT NULL UNIQUE,
    dono BOOLEAN NOT NULL DEFAULT FALSE,
    criada_em TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Dos códigos e das sessões só fica o SHA-256: quem lê o banco não consegue usá-los.
CREATE TABLE convites (
    id SERIAL PRIMARY KEY,
    codigo BYTEA NOT NULL UNIQUE,
    email VARCHAR(254) NOT NULL,
    dono BOOLEAN NOT NULL DEFAULT FALSE,
    criado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
    vence_em TIMESTAMPTZ NOT NULL,
    -- preenchidos enquanto o banco da conta é criado
    em_uso_desde TIMESTAMPTZ,
    banco VARCHAR(63),
    usado_em TIMESTAMPTZ
);

CREATE TABLE redefinicoes (
    codigo BYTEA PRIMARY KEY,
    conta_id INTEGER NOT NULL REFERENCES contas(id) ON DELETE CASCADE,
    vence_em TIMESTAMPTZ NOT NULL
);

CREATE TABLE sessoes (
    id SERIAL PRIMARY KEY,
    token BYTEA NOT NULL UNIQUE,
    conta_id INTEGER NOT NULL REFERENCES contas(id) ON DELETE CASCADE,
    aparelho VARCHAR(80) NOT NULL,
    criada_em TIMESTAMPTZ NOT NULL DEFAULT now(),
    usada_em TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX sessoes_conta_idx ON sessoes (conta_id);

CREATE TABLE tentativas (
    chave TEXT PRIMARY KEY,
    falhas INTEGER NOT NULL,
    ultima TIMESTAMPTZ NOT NULL DEFAULT now(),
    livre_em TIMESTAMPTZ NOT NULL DEFAULT now()
);
