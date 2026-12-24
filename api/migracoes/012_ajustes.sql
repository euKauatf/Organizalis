-- Ajustes da pessoa (tema, blocos da Home etc.), em JSON. mudado_em é a hora em milissegundos.
CREATE TABLE IF NOT EXISTS ajustes (
    chave varchar(40) PRIMARY KEY,
    valor text NOT NULL,
    mudado_em bigint NOT NULL
);
-- Quando a foto deixou de aparecer nos ajustes. Trinta dias depois, ela é apagada.
ALTER TABLE imagens_home ADD COLUMN IF NOT EXISTS solta_em timestamptz;
-- Última gravação de quem fechou a página sem ver a resposta. Se o aparelho mandar de novo, ela é
-- reconhecida em vez de virar uma cópia da nota.
CREATE TABLE IF NOT EXISTS anotacoes_saidas (
    gravador varchar(36) PRIMARY KEY,
    vez integer NOT NULL,
    quando timestamptz NOT NULL DEFAULT now()
);
