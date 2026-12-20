--
-- PostgreSQL database dump
--

\restrict oVAWopFVqoQi4epsGVy1nRkRAHAvZ90TMdJCkXTnNRVXzU6mndd2LXJbFofyMV5

-- Dumped from database version 18.2
-- Dumped by pg_dump version 18.2

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: agenda_categorias; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.agenda_categorias (
    id integer NOT NULL,
    nome character varying(40) NOT NULL,
    cor character varying(20) DEFAULT 'azul'::character varying NOT NULL,
    criado_em timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


--
-- Name: agenda_categorias_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.agenda_categorias_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: agenda_categorias_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.agenda_categorias_id_seq OWNED BY public.agenda_categorias.id;


--
-- Name: agenda_tarefas; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.agenda_tarefas (
    id integer NOT NULL,
    titulo character varying(255) NOT NULL,
    descricao text,
    data_tarefa date NOT NULL,
    concluida boolean DEFAULT false,
    criado_em timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    hora_inicio time without time zone,
    hora_fim time without time zone,
    recorrencia character varying(10),
    recorrencia_gerada boolean DEFAULT false NOT NULL,
    categoria_id integer
);


--
-- Name: agenda_tarefas_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.agenda_tarefas_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: agenda_tarefas_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.agenda_tarefas_id_seq OWNED BY public.agenda_tarefas.id;


--
-- Name: anotacoes; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.anotacoes (
    id integer NOT NULL,
    titulo character varying(255) NOT NULL,
    emoji character varying(10) DEFAULT '📝'::character varying,
    cor character varying(50) DEFAULT '#EAF1EE'::character varying,
    tipo character varying(20) DEFAULT 'pasta'::character varying,
    parent_id integer,
    conteudo text DEFAULT ''::text,
    data_criacao timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


--
-- Name: anotacoes_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.anotacoes_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: anotacoes_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.anotacoes_id_seq OWNED BY public.anotacoes.id;


--
-- Name: gastos_fixos; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.gastos_fixos (
    id integer NOT NULL,
    mes_referencia character varying(7) NOT NULL,
    descricao character varying(255) NOT NULL,
    valor_estimado numeric(10,2) NOT NULL,
    valor_pago numeric(10,2) DEFAULT 0.00,
    pago boolean DEFAULT false,
    data_vencimento date
);


--
-- Name: gastos_fixos_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.gastos_fixos_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: gastos_fixos_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.gastos_fixos_id_seq OWNED BY public.gastos_fixos.id;


--
-- Name: gramatica; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.gramatica (
    id integer NOT NULL,
    titulo character varying(255) NOT NULL,
    categoria character varying(100),
    conteudo text NOT NULL,
    data_criacao timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


--
-- Name: gramatica_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.gramatica_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: gramatica_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.gramatica_id_seq OWNED BY public.gramatica.id;


--
-- Name: metas_investimentos; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.metas_investimentos (
    id integer NOT NULL,
    tipo character varying(20) NOT NULL,
    titulo character varying(255) NOT NULL,
    valor_alvo numeric(10,2) NOT NULL,
    valor_atual numeric(10,2) DEFAULT 0.00,
    status character varying(50) DEFAULT 'em_andamento'::character varying
);


--
-- Name: metas_investimentos_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.metas_investimentos_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: metas_investimentos_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.metas_investimentos_id_seq OWNED BY public.metas_investimentos.id;


--
-- Name: regras_dinheiro; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.regras_dinheiro (
    id integer NOT NULL,
    titulo character varying(255) NOT NULL,
    porcentagem numeric(5,2) NOT NULL,
    tipo_alvo character varying(50) DEFAULT 'geral'::character varying
);


--
-- Name: regras_dinheiro_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.regras_dinheiro_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: regras_dinheiro_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.regras_dinheiro_id_seq OWNED BY public.regras_dinheiro.id;


--
-- Name: resumo_mensal; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.resumo_mensal (
    mes_referencia character varying(7) NOT NULL,
    salario_mes numeric(10,2) DEFAULT 0.00,
    salario_investido numeric(10,2) DEFAULT 0.00,
    reserva_meta numeric(10,2) DEFAULT 0.00,
    reserva_emergencial numeric(10,2) DEFAULT 0.00
);


--
-- Name: transacoes; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.transacoes (
    id integer NOT NULL,
    tipo character varying(10) NOT NULL,
    descricao character varying(255) NOT NULL,
    categoria character varying(100),
    metodo_pgto character varying(50),
    valor numeric(10,2) NOT NULL,
    data date NOT NULL
);


--
-- Name: transacoes_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.transacoes_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: transacoes_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.transacoes_id_seq OWNED BY public.transacoes.id;


--
-- Name: vocabulario; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.vocabulario (
    id integer NOT NULL,
    palavra character varying(100) NOT NULL,
    genero character varying(10),
    traducao character varying(255) NOT NULL,
    classe_gramatical character varying(50),
    ease_factor numeric(5,2) DEFAULT 2.50,
    intervalo integer DEFAULT 0,
    repeticoes integer DEFAULT 0,
    proxima_revisao date DEFAULT CURRENT_DATE,
    dificuldade_atual integer DEFAULT 0,
    plural character varying(100),
    pronuncia character varying(100)
);


--
-- Name: vocabulario_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.vocabulario_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: vocabulario_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.vocabulario_id_seq OWNED BY public.vocabulario.id;


--
-- Name: agenda_categorias id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agenda_categorias ALTER COLUMN id SET DEFAULT nextval('public.agenda_categorias_id_seq'::regclass);


--
-- Name: agenda_tarefas id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agenda_tarefas ALTER COLUMN id SET DEFAULT nextval('public.agenda_tarefas_id_seq'::regclass);


--
-- Name: anotacoes id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.anotacoes ALTER COLUMN id SET DEFAULT nextval('public.anotacoes_id_seq'::regclass);


--
-- Name: gastos_fixos id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.gastos_fixos ALTER COLUMN id SET DEFAULT nextval('public.gastos_fixos_id_seq'::regclass);


--
-- Name: gramatica id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.gramatica ALTER COLUMN id SET DEFAULT nextval('public.gramatica_id_seq'::regclass);


--
-- Name: metas_investimentos id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.metas_investimentos ALTER COLUMN id SET DEFAULT nextval('public.metas_investimentos_id_seq'::regclass);


--
-- Name: regras_dinheiro id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.regras_dinheiro ALTER COLUMN id SET DEFAULT nextval('public.regras_dinheiro_id_seq'::regclass);


--
-- Name: transacoes id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.transacoes ALTER COLUMN id SET DEFAULT nextval('public.transacoes_id_seq'::regclass);


--
-- Name: vocabulario id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vocabulario ALTER COLUMN id SET DEFAULT nextval('public.vocabulario_id_seq'::regclass);


--
-- Name: agenda_categorias agenda_categorias_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agenda_categorias
    ADD CONSTRAINT agenda_categorias_pkey PRIMARY KEY (id);


--
-- Name: agenda_tarefas agenda_tarefas_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agenda_tarefas
    ADD CONSTRAINT agenda_tarefas_pkey PRIMARY KEY (id);


--
-- Name: anotacoes anotacoes_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.anotacoes
    ADD CONSTRAINT anotacoes_pkey PRIMARY KEY (id);


--
-- Name: gastos_fixos gastos_fixos_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.gastos_fixos
    ADD CONSTRAINT gastos_fixos_pkey PRIMARY KEY (id);


--
-- Name: gramatica gramatica_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.gramatica
    ADD CONSTRAINT gramatica_pkey PRIMARY KEY (id);


--
-- Name: metas_investimentos metas_investimentos_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.metas_investimentos
    ADD CONSTRAINT metas_investimentos_pkey PRIMARY KEY (id);


--
-- Name: regras_dinheiro regras_dinheiro_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.regras_dinheiro
    ADD CONSTRAINT regras_dinheiro_pkey PRIMARY KEY (id);


--
-- Name: resumo_mensal resumo_mensal_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.resumo_mensal
    ADD CONSTRAINT resumo_mensal_pkey PRIMARY KEY (mes_referencia);


--
-- Name: transacoes transacoes_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.transacoes
    ADD CONSTRAINT transacoes_pkey PRIMARY KEY (id);


--
-- Name: vocabulario vocabulario_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vocabulario
    ADD CONSTRAINT vocabulario_pkey PRIMARY KEY (id);


--
-- Name: agenda_tarefas agenda_tarefas_categoria_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agenda_tarefas
    ADD CONSTRAINT agenda_tarefas_categoria_id_fkey FOREIGN KEY (categoria_id) REFERENCES public.agenda_categorias(id) ON DELETE SET NULL;


--
-- Name: anotacoes anotacoes_parent_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.anotacoes
    ADD CONSTRAINT anotacoes_parent_id_fkey FOREIGN KEY (parent_id) REFERENCES public.anotacoes(id) ON DELETE CASCADE;


--
-- PostgreSQL database dump complete
--

\unrestrict oVAWopFVqoQi4epsGVy1nRkRAHAvZ90TMdJCkXTnNRVXzU6mndd2LXJbFofyMV5

