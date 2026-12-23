-- Envios já atendidos: repetir um pedido que caiu devolve a mesma resposta, sem criar de novo.
CREATE TABLE IF NOT EXISTS envios (
    chave varchar(36) PRIMARY KEY,
    resposta text,
    criado_em timestamptz NOT NULL DEFAULT now()
);
