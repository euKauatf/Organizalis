import { useEffect, useRef, useState } from "react";
import { EditorContent } from "@tiptap/react";
import { ArrowLeft, Maximize2, Minimize2, Search } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Botao, BotaoIcone } from "../ui";
import { useToast } from "../ui/Toast";
import { AcoesCartao } from "./AcoesCartao";
import { Caminho } from "./Caminho";
import { BarraFerramentas } from "./BarraFerramentas";
import { SeletorAparencia } from "./SeletorAparencia";
import { criarCaneta, type Gravacao } from "./caneta";
import { quandoEditou } from "./datas";
import { descartarVazio } from "./descartarVazio";
import { posicaoDaImagem } from "./enquadre";
import { enderecoImagem } from "./extensoes";
import { avisoSoImagens } from "./imagens";
import { irAoTrecho } from "./irAoTrecho";
import { useAvisosDaNota, vaiDepois } from "./useAvisosDaNota";
import { useEditorRico } from "./useEditorRico";
import type { AcoesItem } from "./acoesItem";
import { mensagemDeErro } from "../../lib/api";
import { definirModoFoco, useModoFoco } from "../../lib/foco";
import type { CaminhoAnotacao, ItemAnotacao } from "../../lib/types";

const TITULO_NOVO = "Sem título";
const ESPERA_MS = 1_200;
const INSISTIR_MS = 20_000;
const INSISTIR_COM_ERRO_MS = 60_000;

type Estado = "aberto" | "salvo" | "pendente" | "salvando" | "guardado" | "erro";

const TEXTO_ESTADO: Record<Estado, string> = {
  aberto: "",
  salvo: "Salvo",
  pendente: "Editando…",
  salvando: "Salvando…",
  guardado: "Sem conexão. Guardado neste aparelho",
  erro: "Não consegui salvar. Tentar de novo",
};

export function EditorArquivo({
  item,
  caminho,
  agora,
  recemCriado,
  procurar,
  enviandoCapa,
  acoes,
  aoProcurar,
  aoMudar,
  aoBuscar,
  aoAbrirOutra,
}: {
  item: ItemAnotacao;
  caminho: CaminhoAnotacao[];
  agora: Date;
  recemCriado: boolean;
  procurar?: string;
  enviandoCapa: boolean;
  acoes: AcoesItem;
  aoProcurar: () => void;
  aoMudar: (mudanca: Partial<ItemAnotacao>) => void;
  aoBuscar: () => void;
  aoAbrirOutra: () => void;
}) {
  const navigate = useNavigate();
  const toast = useToast();
  const foco = useModoFoco();
  const [estado, setEstado] = useState<Estado>("aberto");
  const novo = item.titulo === TITULO_NOVO && !item.conteudo;
  const [titulo, setTitulo] = useState(novo ? "" : item.titulo);
  const [aparencia, setAparencia] = useState({ emoji: item.emoji, cor: item.cor });

  const alterado = useRef(false);
  const temporizador = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const tituloAtual = useRef(titulo);
  const tituloSalvo = useRef(item.titulo);
  const esperaDoTitulo = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const naTela = useRef(true);
  const [caneta] = useState(() => criarCaneta(item));
  const [copia, setCopia] = useState<string | null>(null);
  const [criado] = useState(recemCriado && novo ? item : null);
  const capa = enderecoImagem(item.capa ?? null);

  const avisarCopia = (gravacao: Gravacao) =>
    toast("Essa nota mudou em outro lugar. O que você escreveu ficou numa cópia ao lado dela.", "erro", {
      rotulo: "Abrir a cópia",
      aoClicar: () => navigate(`/anotacao/${gravacao.id}`),
    });

  const { avisarLixeira, avisarPerda } = useAvisosDaNota(caneta, avisarCopia);

  const mostrarTitulo = (texto: string) => {
    tituloAtual.current = texto;
    setTitulo(texto);
  };

  const tituloPendente = (): string | null => {
    const limpo = tituloAtual.current.trim();
    return limpo && limpo !== tituloSalvo.current ? limpo : null;
  };

  const gravar = async (html: string, aoSair = false, insistindo = false): Promise<Gravacao | null | false> => {
    clearTimeout(temporizador.current);
    alterado.current = false;
    setEstado("salvando");
    const pedido = caneta.gravar({ conteudo: html }, aoSair);
    const vez = caneta.vez();
    try {
      const gravacao = await pedido;
      if (!gravacao) return null;
      if (gravacao.na_lixeira) avisarLixeira(gravacao.id);
      if (gravacao.separou && naTela.current) {
        const nome = gravacao.titulo ?? item.titulo;
        setCopia(nome);
        if (tituloAtual.current.trim() === tituloSalvo.current) mostrarTitulo(nome);
        tituloSalvo.current = nome;
      } else if (gravacao.separou) avisarCopia(gravacao);
      setEstado(alterado.current || tituloPendente() ? "pendente" : "salvo");
      return gravacao;
    } catch (erro) {
      if (caneta.vez() !== vez) return null;
      if (!naTela.current) {
        avisarPerda({ conteudo: html }, erro);
        return false;
      }
      alterado.current = true;
      const guardado = vaiDepois(erro, caneta);
      setEstado(guardado ? "guardado" : "erro");
      if (guardado) return null;
      if (!insistindo) toast(mensagemDeErro(erro), "erro");
      return false;
    }
  };

  const gravarTitulo = async (aoSair = false, insistindo = false) => {
    clearTimeout(esperaDoTitulo.current);
    const novoTitulo = tituloPendente();
    if (!novoTitulo) return;
    setEstado("salvando");
    try {
      if (!(await caneta.gravarTitulo(novoTitulo, tituloSalvo.current, aoSair))) return;
      tituloSalvo.current = novoTitulo;
      if (naTela.current && !caneta.separada()) aoMudar({ titulo: novoTitulo });
      setEstado(alterado.current || tituloPendente() ? "pendente" : "salvo");
    } catch (erro) {
      const guardado = vaiDepois(erro, { guardou: caneta.guardouTitulo });
      if (!naTela.current) {
        toast(guardado ? "O título ficou guardado neste aparelho. Mando assim que a conexão voltar." : mensagemDeErro(erro), "erro");
        return;
      }
      if (tituloPendente() !== novoTitulo) return;
      setEstado(guardado ? "guardado" : "erro");
      if (!guardado && !insistindo) toast(mensagemDeErro(erro), "erro");
    }
  };

  const gravarRef = useRef(gravar);
  const gravarTituloRef = useRef(gravarTitulo);
  useEffect(() => {
    gravarRef.current = gravar;
    gravarTituloRef.current = gravarTitulo;
  });

  const rico = useEditorRico({
    conteudo: item.conteudo ?? "",
    versao: item.versao,
    leitura: item,
    acompanhar: (versao) => {
      if (alterado.current || !caneta.acompanhar(versao)) return false;
      if (tituloAtual.current.trim() === tituloSalvo.current) mostrarTitulo(item.titulo);
      tituloSalvo.current = item.titulo;
      return true;
    },
    rotulo: "Conteúdo da anotação",
    aoAtualizar: (atualizado) => {
      alterado.current = true;
      setEstado("pendente");
      clearTimeout(temporizador.current);
      temporizador.current = setTimeout(() => gravar(atualizado.getHTML()), ESPERA_MS);
    },
    aoRecusar: (arquivos) => toast(avisoSoImagens(arquivos), "erro"),
  });
  const editor = rico.editor;

  const salvarAgora = () => {
    if (editor && alterado.current) gravar(editor.getHTML());
    void gravarTitulo();
  };

  useEffect(() => {
    if ((estado !== "guardado" && estado !== "erro" && estado !== "pendente") || !editor) return;
    const insistir = () => {
      if (alterado.current) gravarRef.current(editor.getHTML(), false, true);
      void gravarTituloRef.current(false, true);
    };
    const relogio = setInterval(insistir, estado === "erro" ? INSISTIR_COM_ERRO_MS : INSISTIR_MS);
    window.addEventListener("online", insistir);
    return () => {
      clearInterval(relogio);
      window.removeEventListener("online", insistir);
    };
  }, [estado, editor]);

  const salvarCampos = async (campos: { emoji?: string; cor?: string }) => {
    try {
      await caneta.gravar(campos);
      if (naTela.current && !caneta.separada()) aoMudar(campos);
      return true;
    } catch (erro) {
      toast(mensagemDeErro(erro), "erro");
      return false;
    }
  };

  useEffect(() => {
    const aoSair = (evento: BeforeUnloadEvent) => {
      const faltaTitulo = tituloPendente() !== null;
      void gravarTitulo(true);
      if (faltaTitulo && !caneta.guardouTitulo()) evento.preventDefault();
      if (!alterado.current) return;
      if (estado !== "guardado") evento.preventDefault();
      if (editor) gravar(editor.getHTML(), true);
    };
    const aoFechar = () => {
      if (alterado.current && editor) gravar(editor.getHTML(), true);
      void gravarTitulo(true);
    };
    const aoEsconder = () => {
      if (document.visibilityState === "hidden") aoFechar();
    };
    window.addEventListener("beforeunload", aoSair);
    window.addEventListener("pagehide", aoFechar);
    document.addEventListener("visibilitychange", aoEsconder);
    return () => {
      window.removeEventListener("beforeunload", aoSair);
      window.removeEventListener("pagehide", aoFechar);
      document.removeEventListener("visibilitychange", aoEsconder);
    };
  });

  useEffect(() => {
    if (!foco) return;
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented && !document.querySelector("[role=dialog]")) {
        definirModoFoco(false);
      }
    };
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  }, [foco]);

  useEffect(() => () => definirModoFoco(false), []);

  const ficouEmBranco = () => criado !== null && !titulo.trim() && !item.capa && !item.fixado_em && !!editor?.isEmpty;

  const voltar = async () => {
    if (alterado.current && editor) {
      const gravacao = await gravar(editor.getHTML());
      if (gravacao === false) return;
      if (gravacao?.separou) avisarCopia(gravacao);
    }
    navigate(item.parent_id ? `/anotacao/${item.parent_id}` : "/anotacao", { replace: ficouEmBranco() });
  };

  const buscar = async () => {
    if (alterado.current && editor && (await gravar(editor.getHTML())) === false) return;
    aoBuscar();
  };

  const abrirOutra = async () => {
    if (alterado.current && editor && (await gravar(editor.getHTML())) === false) return;
    aoAbrirOutra();
  };

  const mudarTitulo = (texto: string) => {
    mostrarTitulo(texto);
    clearTimeout(esperaDoTitulo.current);
    if (!tituloPendente()) {
      if (estado === "pendente" && !alterado.current) setEstado("salvo");
      return;
    }
    setEstado("pendente");
    esperaDoTitulo.current = setTimeout(() => gravarTituloRef.current(), ESPERA_MS);
  };

  const confirmarTitulo = () => {
    if (!titulo.trim()) mostrarTitulo(tituloSalvo.current === TITULO_NOVO ? "" : tituloSalvo.current);
    void gravarTitulo();
  };

  useEffect(() => {
    naTela.current = true;
    return () => {
      naTela.current = false;
      clearTimeout(temporizador.current);
      if (alterado.current && editor) gravarRef.current(editor.getHTML());
      void gravarTituloRef.current();
      if (criado) descartarVazio(criado, caneta, () => naTela.current);
    };
  }, [editor, criado, caneta]);

  useEffect(() => {
    if (!editor || !procurar) return;
    requestAnimationFrame(() => irAoTrecho(editor, procurar));
    aoProcurar();
  }, [editor, procurar, aoProcurar]);

  const mudarAparencia = async (mudanca: { emoji?: string; cor?: string }) => {
    const anterior = aparencia;
    setAparencia({ ...aparencia, ...mudanca });
    if (!(await salvarCampos(mudanca))) setAparencia(anterior);
  };

  const acoesDaqui: AcoesItem = {
    ...acoes,
    alternarMenu: (...pedido) => {
      salvarAgora();
      acoes.alternarMenu(...pedido);
    },
  };

  return (
    <div
      className={`anim-rise mx-auto ${foco ? "max-w-none" : "max-w-4xl"}`}
      onKeyDown={(e) => {
        if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === "s") {
          e.preventDefault();
          salvarAgora();
        }
        if ((e.target as HTMLElement).closest(".ProseMirror")) rico.aoTeclar(e);
      }}
    >
      <div className="mb-2 flex items-center gap-2">
        <BotaoIcone rotulo="Voltar" onClick={voltar} className="-ml-2 shrink-0">
          <ArrowLeft size={20} />
        </BotaoIcone>
        <div className={`min-w-0 flex-1 [&>nav]:mb-0 ${estado === "erro" ? "max-sm:hidden" : ""}`}>
          <Caminho passos={caminho} />
        </div>
        <span aria-live="polite" className={`text-sm ${estado === "erro" || estado === "guardado" ? "min-w-0 text-right max-sm:flex-1" : "shrink-0"}`}>
          {rico.enviandoImagens > 0 || enviandoCapa ? (
            <span className="text-ink-3">Enviando imagem…</span>
          ) : estado === "erro" ? (
            <button type="button" onClick={salvarAgora} className="text-right font-medium text-bad underline underline-offset-2">
              {TEXTO_ESTADO.erro}
            </button>
          ) : estado === "aberto" ? (
            !novo &&
            item.editado_em && (
              <span className="text-ink-3 max-sm:hidden">Editado {quandoEditou(item.editado_em, agora)}</span>
            )
          ) : (
            <span className="text-ink-3">{TEXTO_ESTADO[estado]}</span>
          )}
        </span>
        <BotaoIcone rotulo="Buscar nas anotações" onClick={buscar} className="shrink-0">
          <Search size={18} />
        </BotaoIcone>
        {!copia && <AcoesCartao item={item} acoes={acoesDaqui} className="shrink-0" />}
        <BotaoIcone
          rotulo={foco ? "Sair do modo foco (Esc)" : "Maximizar"}
          aria-pressed={foco}
          onClick={() => definirModoFoco(!foco)}
          className="-mr-2 shrink-0"
        >
          {foco ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
        </BotaoIcone>
      </div>

      {copia && (
        <div
          role="alert"
          className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-line bg-surface-2 px-4 py-3 text-sm text-ink-2"
        >
          <p className="min-w-0 flex-1 basis-72">
            Esta nota mudou em outro lugar enquanto você escrevia. O seu texto está na cópia “{copia}”, na mesma pasta, e
            continua sendo salvo nela.
          </p>
          <Botao variante="secundario" tamanho="sm" onClick={abrirOutra}>
            Abrir a outra versão
          </Botao>
        </div>
      )}

      {editor && (
        <BarraFerramentas
          editor={editor}
          foco={foco}
          aoImagem={rico.pedirImagem}
          aoFormula={rico.pedirFormula}
          aoLink={rico.abrirLink}
        />
      )}

      <article
        className={`overflow-hidden rounded-2xl border border-line bg-surface shadow-soft ${foco ? "min-h-[calc(100vh-9rem)]" : ""}`}
      >
        {capa ? (
          <img
            src={capa}
            alt=""
            style={posicaoDaImagem(item)}
            className={`block w-full object-cover ${foco ? "h-28 md:h-40" : "h-36 md:h-56"}`}
          />
        ) : (
          <div
            aria-hidden="true"
            className={`dark:opacity-30 ${foco ? "h-16 md:h-20" : "h-24 md:h-32"}`}
            style={{ backgroundColor: aparencia.cor }}
          />
        )}
        <div className={`pb-16 ${foco ? "px-5 sm:px-12 md:px-24" : "px-5 sm:px-10 md:px-16"}`}>
          <div className="relative -mt-10 mb-4">
            <SeletorAparencia emoji={aparencia.emoji} cor={aparencia.cor} aoMudar={mudarAparencia} />
          </div>
          <textarea
            value={titulo}
            rows={1}
            maxLength={255}
            aria-label="Título da anotação"
            autoFocus={novo}
            placeholder="Sem título"
            onChange={(e) => mudarTitulo(e.target.value.replace(/\n/g, ""))}
            onBlur={confirmarTitulo}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                editor?.commands.focus("start");
              }
            }}
            className="titulo-anotacao mb-6 w-full resize-none bg-transparent text-ink placeholder:text-ink-3 focus:outline-none"
          />
          <EditorContent editor={editor} className="editor-anotacao" />
        </div>
      </article>

      <p className="mt-3 text-center text-xs text-ink-3">
        Digite / para inserir blocos.
        <span className="pointer-coarse:hidden"> Cole ou arraste imagens direto na página. Ctrl+S salva na hora.</span>
      </p>

      {rico.elementos}
    </div>
  );
}
