import { lazy, Suspense, useEffect, useId, useRef, useState, type DragEvent, type MouseEvent } from "react";
import { Navigate, useLocation, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, FolderOpen, ImagePlus, NotebookPen, Search, Trash2 } from "lucide-react";
import { AvisoErro, BotaoIcone, CabecalhoPagina, Painel, Vazio } from "../components/ui";
import { useToast } from "../components/ui/Toast";
import { MoldeArquivo, MoldeMural, MoldePasta } from "../components/layout/Moldes";
import { AcessoRapido } from "../components/anotacoes/AcessoRapido";
import { AcoesCartao } from "../components/anotacoes/AcoesCartao";
import { BarraCriar } from "../components/anotacoes/BarraCriar";
import { BuscaAnotacoes } from "../components/anotacoes/BuscaAnotacoes";
import { CartaoImagem } from "../components/anotacoes/CartaoImagem";
import { CartaoItem } from "../components/anotacoes/CartaoItem";
import { CartaoPasta } from "../components/anotacoes/CartaoPasta";
import { CartaoTexto } from "../components/anotacoes/CartaoTexto";
import { Caminho } from "../components/anotacoes/Caminho";
import { DescricaoPasta } from "../components/anotacoes/DescricaoPasta";
import { NovaPasta } from "../components/anotacoes/NovaPasta";
import { HistoricoNota } from "../components/anotacoes/HistoricoNota";
import { LevarItem } from "../components/anotacoes/LevarItem";
import { Lixeira } from "../components/anotacoes/Lixeira";
import { MenuAcoes } from "../components/anotacoes/MenuAcoes";
import { PersonalizarItem } from "../components/anotacoes/PersonalizarItem";
import { destinoDe, pastaDe, type Destaque } from "../components/anotacoes/achar";
import { acoesComCapa } from "../components/anotacoes/acoesComCapa";
import { ArrumarItem } from "../components/anotacoes/ArrumarItem";
import { devolverAoLugar, gravarDisposicao, numerar, ordenar, tamanho } from "../components/anotacoes/disposicao";
import { AjustarEnquadre } from "../components/anotacoes/AjustarEnquadre";
import { proporcaoNaTela } from "../components/anotacoes/enquadre";
import { nomeCurto, type AcoesItem, type PontoMenu } from "../components/anotacoes/acoesItem";
import { Grade } from "../components/home/Grade";
import { CORES_ANOTACAO, EMOJI_PASTA } from "../components/anotacoes/aparencia";
import { esperarGravacoes } from "../components/anotacoes/caneta";
import { avisoSoImagens, enviarImagem, imagensDe, nomeSemExtensao, outrosArquivos } from "../components/anotacoes/imagens";
import { useAoVoltar } from "../components/anotacoes/useAoVoltar";
import { tituloDoCartao, trocarTexto } from "../components/anotacoes/voltarVersao";
import { api, mensagemDeErro } from "../lib/api";
import { useAgora, useCarregar } from "../lib/hooks";
import type { CaminhoAnotacao, ItemAnotacao, TipoAnotacao } from "../lib/types";

const EditorArquivo = lazy(() =>
  import("../components/anotacoes/EditorArquivo").then((m) => ({ default: m.EditorArquivo })),
);

const ID_LIXEIRA = "abrir-lixeira";
const ID_BUSCA = "abrir-busca";
const ITEM_RESTAURADO = "anotacao-restaurada";

async function lerItem(id: number | null): Promise<ItemAnotacao | null> {
  if (!id) return null;
  await esperarGravacoes();
  return api<ItemAnotacao>(`/api/anotacoes/${id}`);
}

async function lerLista(pasta: number | null): Promise<ItemAnotacao[]> {
  await esperarGravacoes();
  return api<ItemAnotacao[]>(pasta ? `/api/anotacoes?parent_id=${pasta}` : "/api/anotacoes");
}

function focoVizinho(id: number): HTMLElement | null {
  const moldura = document.querySelector(`[data-moldura="${id}"]`);
  const vizinho = moldura?.nextElementSibling ?? moldura?.previousElementSibling;
  return vizinho?.querySelector<HTMLElement>("[aria-haspopup=menu]") ?? document.getElementById(ID_LIXEIRA);
}

function focarVizinho(id: number) {
  const moldura = document.querySelector(`[data-moldura="${id}"]`);
  if (!moldura?.contains(document.activeElement) || !document.activeElement?.matches(":focus-visible")) return;
  focoVizinho(id)?.focus({ preventScroll: true });
}

function destacarItem(id: number, semRolagemSuave = false) {
  const moldura = document.querySelector<HTMLElement>(`[data-moldura="${id}"]`);
  if (!moldura) return;
  const parado = semRolagemSuave || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  moldura.scrollIntoView({ block: "center", behavior: parado ? "auto" : "smooth" });
  moldura.querySelector<HTMLElement>("[aria-haspopup=menu]")?.focus({ preventScroll: true });
  const cor = getComputedStyle(moldura).getPropertyValue("--accent").trim();
  const contorno = { outline: `3px solid ${cor}`, outlineOffset: "3px", borderRadius: "1rem" };
  moldura.animate([contorno, { ...contorno, offset: 0.75 }, { ...contorno, outlineColor: "transparent" }], 2200);
}

function corAleatoria(): string {
  return CORES_ANOTACAO[Math.floor(Math.random() * CORES_ANOTACAO.length)].hex;
}

function ehCampoDeTexto(alvo: EventTarget | null): boolean {
  return alvo instanceof HTMLElement && (alvo.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(alvo.tagName));
}

function rotuloItem(item: ItemAnotacao): string {
  const nomes: Record<TipoAnotacao, string> = { pasta: "Pasta", arquivo: "Arquivo", texto: "Texto", imagem: "Imagem" };
  return `${nomes[item.tipo]} ${item.titulo}`;
}

export function Anotacao() {
  const { parentId } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const pastaId = Number(parentId) || null;
  const idEntrada = useId();
  const agora = useAgora();
  const { state, key: visita, pathname } = useLocation();
  const { destacar, enquadrar: enquadrarAoChegar = false, recemCriado = false, procurar } = (state as Partial<Destaque> | null) ?? {};

  const [criandoPasta, setCriandoPasta] = useState(false);
  const [criandoArquivo, setCriandoArquivo] = useState(false);
  const [textoNovo, setTextoNovo] = useState<number | null>(null);
  const [enviandoImagens, setEnviandoImagens] = useState(0);
  const [arrastando, setArrastando] = useState(false);
  const [menu, setMenu] = useState<{ item: ItemAnotacao; ponto: PontoMenu; origem: HTMLElement | null } | null>(null);
  const [paraPersonalizar, setParaPersonalizar] = useState<ItemAnotacao | null>(null);
  const [buscaAberta, setBuscaAberta] = useState(false);
  const [versaoInicio, setVersaoInicio] = useState(0);
  const [lixeiraAberta, setLixeiraAberta] = useState(false);
  const [paraLevar, setParaLevar] = useState<ItemAnotacao | null>(null);
  const [paraHistorico, setParaHistorico] = useState<ItemAnotacao | null>(null);
  const idCapa = useId();
  const [paraEnquadrar, setParaEnquadrar] = useState<{ item: ItemAnotacao; proporcao: number | null } | null>(null);
  const [arrumando, setArrumando] = useState<{ id: number; vez: number } | null>(null);
  const [guardando, setGuardando] = useState<number[]>([]);
  const [refeitos, setRefeitos] = useState<Record<number, number>>({});
  const disposicaoSalva = useRef<ItemAnotacao[] | null>(null);
  const gravacoes = useRef(0);
  const [alvoCapa, setAlvoCapa] = useState<ItemAnotacao | null>(null);

  const atual = useCarregar<ItemAnotacao | null>(
    () => lerItem(pastaId),
    [pastaId],
    null,
  );
  const caminho = useCarregar<CaminhoAnotacao[]>(
    () => (pastaId ? api<CaminhoAnotacao[]>(`/api/anotacoes/${pastaId}/caminho`) : Promise.resolve([])),
    [pastaId],
    [],
  );
  const itens = useCarregar<ItemAnotacao[]>(
    () => lerLista(pastaId),
    [pastaId],
    [],
  );
  const { setDados, recarregar: recarregarItens } = itens;
  const { setDados: setAtual } = atual;
  const { recarregar: recarregarCaminho } = caminho;

  const pastaVisivel = useRef(pastaId);
  useEffect(() => {
    if (pastaVisivel.current !== pastaId) disposicaoSalva.current = null;
    pastaVisivel.current = pastaId;
  });

  const [pastaAnterior, setPastaAnterior] = useState(pastaId);
  if (pastaAnterior !== pastaId) {
    setPastaAnterior(pastaId);
    setTextoNovo(null);
    setMenu(null);
    setParaEnquadrar(null);
    setParaHistorico(null);
    setArrumando(null);
  }

  useEffect(() => {
    const aoRestaurar = () => {
      void recarregarItens();
      void recarregarCaminho();
      setVersaoInicio((v) => v + 1);
    };
    window.addEventListener(ITEM_RESTAURADO, aoRestaurar);
    return () => window.removeEventListener(ITEM_RESTAURADO, aoRestaurar);
  }, [recarregarItens, recarregarCaminho]);

  const conferirMudancas = async () => {
    const [itemAntes, listaAntes, gravacao] = [atual.dados, itens.dados, gravacoes.current];
    if (disposicaoSalva.current) return;
    const [item, lista] = await Promise.all([lerItem(pastaId), lerLista(pastaId)]).catch(() => [null, null]);
    if (!lista || pastaVisivel.current !== pastaId || gravacao !== gravacoes.current) return;
    if (item) setAtual((antes) => (antes === itemAntes ? item : antes));
    setDados((antes) => (antes === listaAntes ? lista : antes));
  };
  useAoVoltar(conferirMudancas);

  const mostrarAsDuas = async (id: number, verCopia?: number) => {
    const daqui = pastaId ? `/anotacao/${pastaId}` : "/anotacao";
    const irAteACopia = (replace: boolean) =>
      navigate(daqui, { replace, state: { destacar: verCopia } satisfies Partial<Destaque> });
    if (window.location.pathname !== daqui) {
      if (verCopia) irAteACopia(false);
      return;
    }
    try {
      const [item, lista] = await Promise.all([lerItem(pastaId), lerLista(pastaId)]);
      if (pastaVisivel.current !== pastaId) return;
      setTextoNovo(null);
      setAtual(item);
      setDados(lista);
      setRefeitos((antes) => ({ ...antes, [id]: (antes[id] ?? 0) + 1 }));
      if (verCopia) irAteACopia(true);
    } catch (erro) {
      toast(mensagemDeErro(erro), "erro");
    }
  };

  const listaPronta = itens.pronto && !itens.carregando && !(pastaId && atual.carregando);
  useEffect(() => {
    if (!destacar || !listaPronta) return;
    requestAnimationFrame(() => {
      destacarItem(destacar, enquadrarAoChegar);
      if (!enquadrarAoChegar) return;
      const item = atual.dados?.id === destacar ? atual.dados : itens.dados.find((i) => i.id === destacar);
      if (!item) return;
      if (item === atual.dados) {
        document.querySelector<HTMLElement>("h1 [aria-haspopup=menu]")?.focus({ preventScroll: true });
      }
      setParaEnquadrar({ item, proporcao: proporcaoNaTela(item.id) });
    });
    navigate(pathname, { replace: true, state: null });
  }, [destacar, enquadrarAoChegar, atual.dados, itens.dados, listaPronta, visita, pathname, navigate]);

  useEffect(() => {
    const aoTeclar = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || e.key.toLowerCase() !== "k") return;
      if (e.defaultPrevented) return;
      e.preventDefault();
      if (document.querySelector("[role=dialog]")) return;
      document.querySelector<HTMLElement>("[aria-haspopup=menu][aria-expanded=true]")?.focus({ preventScroll: true });
      setMenu(null);
      setBuscaAberta(true);
    };
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  }, []);

  const criar = async (dados: { titulo: string; tipo: TipoAnotacao; emoji: string; conteudo?: string }) => {
    const corpo = { ...dados, cor: corAleatoria(), parent_id: pastaId };
    const { id, versao } = await api<{ id: number; versao: number }>("/api/anotacoes", { method: "POST", body: corpo });
    const novo: ItemAnotacao = { ...corpo, id, versao, conteudo: dados.conteudo ?? "", total_itens: 0, editado_em: new Date().toISOString() };
    if (pastaVisivel.current === pastaId) {
      setDados((lista) => (lista.some((i) => i.id === id) ? lista : [...lista, novo]));
    }
    return novo;
  };

  const criarPasta = async (titulo: string) => {
    try {
      await criar({ titulo, tipo: "pasta", emoji: EMOJI_PASTA });
      setCriandoPasta(false);
      return true;
    } catch (erro) {
      toast(mensagemDeErro(erro), "erro");
      return false;
    }
  };

  const criarArquivo = async () => {
    setCriandoArquivo(true);
    try {
      const { id } = await criar({ titulo: "Sem título", tipo: "arquivo", emoji: "📝" });
      navigate(`/anotacao/${id}`, { state: { recemCriado: true } satisfies Partial<Destaque> });
    } catch (erro) {
      toast(mensagemDeErro(erro), "erro");
    } finally {
      setCriandoArquivo(false);
    }
  };

  const criarTexto = async () => {
    try {
      const { id } = await criar({ titulo: "Texto", tipo: "texto", emoji: "🗒️" });
      setTextoNovo(id);
    } catch (erro) {
      toast(mensagemDeErro(erro), "erro");
    }
  };

  const adicionarImagens = async (arquivos: File[]) => {
    if (arquivos.length === 0) return;
    setEnviandoImagens((n) => n + arquivos.length);
    for (const arquivo of arquivos) {
      try {
        const url = await enviarImagem(arquivo);
        const titulo = (nomeSemExtensao(arquivo.name).trim() || "Imagem").slice(0, 255);
        await criar({ titulo, tipo: "imagem", emoji: "🖼️", conteudo: url });
      } catch (erro) {
        toast(mensagemDeErro(erro), "erro");
      } finally {
        setEnviandoImagens((n) => n - 1);
      }
    }
  };

  const adicionarArquivos = (arquivos: FileList | null) => {
    const recusados = outrosArquivos(arquivos);
    if (recusados.length > 0) toast(avisoSoImagens(recusados), "erro");
    void adicionarImagens(imagensDe(arquivos));
  };

  useEffect(() => {
    const aoColar = (e: ClipboardEvent) => {
      if (pastaId && (atual.carregando || atual.dados?.tipo !== "pasta")) return;
      if (ehCampoDeTexto(e.target) || ehCampoDeTexto(document.activeElement)) return;
      if (!e.clipboardData?.files.length) return;
      e.preventDefault();
      adicionarArquivos(e.clipboardData.files);
    };
    window.addEventListener("paste", aoColar);
    return () => window.removeEventListener("paste", aoColar);
  });

  const temArquivos = (e: DragEvent) => Array.from(e.dataTransfer.types).includes("Files");
  const foraDoEditor = (e: DragEvent) => !(e.target as HTMLElement).closest(".ProseMirror");

  const restaurar = async (item: ItemAnotacao) => {
    try {
      const { parent_id } = await api<{ parent_id: number | null }>(`/api/anotacoes/${item.id}/restaurar`, {
        method: "PUT",
      });
      window.dispatchEvent(new Event(ITEM_RESTAURADO));
      toast(
        parent_id === item.parent_id
          ? `"${nomeCurto(item)}" voltou para o lugar.`
          : `"${nomeCurto(item)}" voltou para Anotações, porque a pasta de origem está na lixeira.`,
      );
      return true;
    } catch (erro) {
      toast(mensagemDeErro(erro), "erro");
      return false;
    }
  };

  const lista = ordenar(itens.dados);

  const tirarDaLista = (id: number, destino?: number | null) => {
    setArrumando((atual) => (atual?.id === id ? null : atual));
    setDados((lista) =>
      lista
        .filter((i) => i.id !== id)
        .map((i) => (i.id === destino ? { ...i, total_itens: (i.total_itens ?? 0) + 1 } : i)),
    );
  };

  const seguintesDe = (id: number): number[] => {
    const posicao = lista.findIndex((i) => i.id === id);
    return posicao < 0 ? [] : lista.slice(posicao + 1).map((i) => i.id);
  };

  const apagar = async (item: ItemAnotacao) => {
    try {
      await api(`/api/anotacoes/${item.id}/lixeira`, { method: "PUT" });
    } catch (erro) {
      toast(mensagemDeErro(erro), "erro");
      return;
    }
    if (item.id === pastaId) navigate(item.parent_id ? `/anotacao/${item.parent_id}` : "/anotacao");
    else {
      focarVizinho(item.id);
      tirarDaLista(item.id);
      setVersaoInicio((v) => v + 1);
    }
    toast(`"${nomeCurto(item)}" foi para a lixeira.`, "sucesso", {
      rotulo: "Desfazer",
      aoClicar: () => restaurar(item),
    });
  };

  const mudarItem = (id: number, campos: Partial<ItemAnotacao>) => {
    const editou = "titulo" in campos || "conteudo" in campos;
    const mudanca = editou ? { ...campos, editado_em: new Date().toISOString() } : campos;
    if (editou) setVersaoInicio((v) => v + 1);
    atual.setDados((p) => (p?.id === id ? { ...p, ...mudanca } : p));
    setDados((lista) => lista.map((i) => (i.id === id ? { ...i, ...mudanca } : i)));
  };

  const fixar = async (item: ItemAnotacao) => {
    const fixado = !item.fixado_em;
    try {
      await api(`/api/anotacoes/${item.id}`, { method: "PUT", body: { fixado } });
    } catch (erro) {
      toast(mensagemDeErro(erro), "erro");
      return;
    }
    mudarItem(item.id, { fixado_em: fixado ? new Date().toISOString() : null });
    setVersaoInicio((v) => v + 1);
    toast(
      fixado
        ? `"${nomeCurto(item)}" está fixado no início de Anotações.`
        : `"${nomeCurto(item)}" não está mais fixado.`,
    );
  };

  const salvarDisposicao = async (lista: ItemAnotacao[]) => {
    const novos = numerar(lista);
    const minha = ++gravacoes.current;
    disposicaoSalva.current ??= itens.dados;
    setDados(novos);
    try {
      const gravou = await gravarDisposicao(pastaId, novos);
      if (minha === gravacoes.current) disposicaoSalva.current = null;
      else if (gravou && pastaVisivel.current === pastaId) disposicaoSalva.current = novos;
    } catch (erro) {
      const salvos = new Map(disposicaoSalva.current?.map((i) => [i.id, i]));
      disposicaoSalva.current = null;
      setDados((atuais) =>
        atuais.map((i) => {
          const { ordem, largura, altura } = salvos.get(i.id) ?? i;
          return { ...i, ordem, largura, altura };
        }),
      );
      toast(mensagemDeErro(erro), "erro");
    }
  };

  const avisarMudanca = (item: ItemAnotacao, destino: string, seguintes: number[]) =>
    toast(`"${nomeCurto(item)}" foi para ${destino}.`, "sucesso", {
      rotulo: "Desfazer",
      aoClicar: async () => {
        try {
          await devolverAoLugar(item, seguintes);
          mudarItem(item.id, { parent_id: item.parent_id });
          toast(`"${nomeCurto(item)}" voltou para o lugar.`);
        } catch (erro) {
          toast(mensagemDeErro(erro), "erro");
        }
        window.dispatchEvent(new Event(ITEM_RESTAURADO));
      },
    });

  const guardar = async (item: ItemAnotacao, destino: ItemAnotacao) => {
    if (guardando.includes(item.id)) return;
    const seguintes = seguintesDe(item.id);
    setGuardando((ids) => [...ids, item.id]);
    try {
      await api(`/api/anotacoes/${item.id}`, { method: "PUT", body: { parent_id: destino.id } });
      if (pastaVisivel.current === pastaId) tirarDaLista(item.id, destino.id);
      setVersaoInicio((v) => v + 1);
      avisarMudanca(item, `a pasta "${nomeCurto(destino)}"`, seguintes);
    } catch (erro) {
      toast(mensagemDeErro(erro), "erro");
    }
    setGuardando((ids) => ids.filter((id) => id !== item.id));
  };

  const enquadrar = (item: ItemAnotacao) => setParaEnquadrar({ item, proporcao: proporcaoNaTela(item.id) });

  const enquadrarPeloAviso = async (id: number) => {
    try {
      const item = await api<ItemAnotacao>(`/api/anotacoes/${id}`);
      if (!item.capa) return toast("Esse item não tem mais capa.", "erro");
      const aqui = window.location.pathname;
      const destino = aqui === `/anotacao/${id}` ? aqui : pastaDe(item);
      navigate(destino, {
        replace: destino === aqui,
        state: { destacar: id, enquadrar: true } satisfies Destaque,
      });
    } catch (erro) {
      toast(mensagemDeErro(erro), "erro");
    }
  };

  const mudarCapa = async (item: ItemAnotacao, capa: string | null) => {
    try {
      await api(`/api/anotacoes/${item.id}`, { method: "PUT", body: { capa } });
      mudarItem(item.id, { capa, enquadre_x: null, enquadre_y: null });
      if (!capa) return;
      toast("Capa salva.", "sucesso", {
        rotulo: "Ajustar o enquadramento",
        aoClicar: () => enquadrarPeloAviso(item.id),
      });
    } catch (erro) {
      toast(mensagemDeErro(erro), "erro");
    }
  };

  const escolherCapa = async (arquivo: File | undefined) => {
    if (!alvoCapa || !arquivo) return;
    setEnviandoImagens((n) => n + 1);
    try {
      await mudarCapa(alvoCapa, await enviarImagem(arquivo));
    } catch (erro) {
      toast(mensagemDeErro(erro), "erro");
    } finally {
      setEnviandoImagens((n) => n - 1);
    }
  };

  const voltarVersao = async (item: ItemAnotacao, conteudo: string, desfazendo = false) => {
    try {
      const { antes, igual, separou, depois } = await trocarTexto(item.id, conteudo);
      setVersaoInicio((v) => v + 1);
      if (depois) toast("A troca ficou guardada neste aparelho. O texto muda assim que a conexão voltar.", "erro");
      else if (separou) {
        toast("A nota mudou em outro lugar agora mesmo. A versão antiga ficou numa cópia ao lado.", "erro");
        window.dispatchEvent(new Event(ITEM_RESTAURADO));
      } else if (igual) toast("O texto já está assim.");
      else if (desfazendo) toast("O texto voltou a ser o de antes.");
      else {
        toast("O texto voltou a essa versão.", "sucesso", {
          rotulo: "Desfazer",
          aoClicar: () => voltarVersao(item, antes, true),
        });
      }
      return true;
    } catch (erro) {
      toast(mensagemDeErro(erro), "erro");
      return false;
    }
  };

  const criarDaVersao = async (item: ItemAnotacao, conteudo: string, quando: string) => {
    const daPasta = item.tipo === "pasta";
    const sufixo = ` (${quando.toLowerCase()})`;
    const corpo = {
      titulo: item.tipo === "texto" ? tituloDoCartao(conteudo) : item.titulo.slice(0, 255 - sufixo.length) + sufixo,
      tipo: item.tipo === "texto" ? item.tipo : ("arquivo" as const),
      emoji: daPasta ? "📝" : item.emoji,
      cor: item.cor,
      parent_id: daPasta ? item.id : item.parent_id,
      conteudo,
    };
    try {
      const { id } = await api<{ id: number }>("/api/anotacoes", { method: "POST", body: corpo });
      window.dispatchEvent(new Event(ITEM_RESTAURADO));
      const { to, state } = destinoDe({ ...corpo, id });
      toast("Nota criada com o texto dessa versão.", "sucesso", {
        rotulo: "Abrir",
        aoClicar: () => navigate(to, { state }),
      });
      return true;
    } catch (erro) {
      toast(mensagemDeErro(erro), "erro");
      return false;
    }
  };

  const acoes: AcoesItem = {
    menuAberto: menu?.item.id ?? null,
    alternarMenu: (item, ponto, origem) => setMenu(menu?.item.id === item.id ? null : { item, ponto, origem }),
    personalizar: setParaPersonalizar,
    fixar,
    apagar,
    levar: setParaLevar,
    escolherCapa: (item) => {
      setAlvoCapa(item);
      document.getElementById(idCapa)?.click();
    },
    tirarCapa: (item) => mudarCapa(item, null),
    enquadrar,
    historico: setParaHistorico,
  };

  if (pastaId && atual.carregando) {
    return <MoldePasta />;
  }

  const acoesDoMenu = (item: ItemAnotacao): AcoesItem => {
    if (item.id !== pastaId) {
      return { ...acoes, arrumar: () => setArrumando((antes) => ({ id: item.id, vez: (antes?.vez ?? 0) + 1 })) };
    }
    return item.tipo === "arquivo" ? { ...acoes, personalizar: undefined } : acoes;
  };

  const busca = buscaAberta && <BuscaAnotacoes agora={agora} aoFechar={() => setBuscaAberta(false)} />;

  const ajusteDeCapa = paraEnquadrar && (
    <AjustarEnquadre
      item={paraEnquadrar.item}
      proporcao={paraEnquadrar.proporcao}
      aoFechar={() => setParaEnquadrar(null)}
      aoSalvar={(enquadre) => {
        mudarItem(paraEnquadrar.item.id, enquadre);
        setVersaoInicio((v) => v + 1);
        setParaEnquadrar(null);
      }}
    />
  );

  if (pastaId && atual.erro) {
    return (
      <>
        <AvisoErro texto={atual.erro} aoTentar={atual.recarregar} />
        {busca}
      </>
    );
  }

  const pasta = atual.dados?.id === pastaId ? atual.dados : null;

  const itemDoMenu = menu && (pasta && menu.item.id === pasta.id ? pasta : menu.item);

  const janelas = (
    <>
      <input
        id={idCapa}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        hidden
        onChange={(e) => {
          escolherCapa(e.target.files?.[0]);
          e.target.value = "";
        }}
      />

      {paraLevar && (
        <LevarItem
          item={paraLevar}
          aoFechar={() => setParaLevar(null)}
          aoLevar={(destino, pastaDestino) => {
            const levado = paraLevar;
            const seguintes = seguintesDe(levado.id);
            setParaLevar(null);
            if (levado.id === pastaId) {
              if (pastaDestino !== undefined) mudarItem(levado.id, { parent_id: pastaDestino });
              caminho.recarregar();
            } else {
              const vizinho = focoVizinho(levado.id);
              tirarDaLista(levado.id, pastaDestino);
              setTimeout(() => vizinho?.focus({ preventScroll: true }));
            }
            setVersaoInicio((v) => v + 1);
            if (pastaDestino === undefined) toast(`"${nomeCurto(levado)}" foi para ${destino}.`);
            else avisarMudanca(levado, destino, seguintes);
          }}
        />
      )}

      {ajusteDeCapa}

      {paraHistorico && (
        <HistoricoNota
          item={paraHistorico}
          agora={agora}
          aoVoltar={(conteudo) => voltarVersao(paraHistorico, conteudo)}
          aoCriar={(conteudo, quando) => criarDaVersao(paraHistorico, conteudo, quando)}
          aoFechar={() => setParaHistorico(null)}
        />
      )}

      {busca}

      {menu && itemDoMenu && (
        <MenuAcoes
          rotulo={`Ações de ${itemDoMenu.titulo}`}
          ponto={menu.ponto}
          origem={menu.origem}
          acoes={acoesComCapa(itemDoMenu, acoesDoMenu(itemDoMenu))}
          aoFechar={() => setMenu(null)}
        />
      )}
    </>
  );

  if (pasta && pasta.tipo === "arquivo") {
    return (
      <>
        <Suspense fallback={<MoldeArquivo />}>
          <EditorArquivo
            key={`${pasta.id}-${refeitos[pasta.id] ?? 0}`}
            item={pasta}
            caminho={caminho.dados.slice(0, -1)}
            agora={agora}
            recemCriado={recemCriado}
            procurar={procurar}
            enviandoCapa={enviandoImagens > 0}
            acoes={acoes}
            aoProcurar={() => navigate(pathname, { replace: true, state: null })}
            aoMudar={(mudanca) => mudarItem(pasta.id, mudanca)}
            aoBuscar={() => setBuscaAberta(true)}
            aoAbrirOutra={() => mostrarAsDuas(pasta.id)}
          />
        </Suspense>
        {janelas}
      </>
    );
  }

  if (pasta && (pasta.tipo === "texto" || pasta.tipo === "imagem")) {
    return <Navigate to={pasta.parent_id ? `/anotacao/${pasta.parent_id}` : "/anotacao"} replace />;
  }

  const porId = new Map(lista.map((i) => [String(i.id), i]));
  const caixas = lista.map((item) => {
    const [cs, rs] = tamanho(item);
    return { id: String(item.id), cs, rs, item };
  });
  const vazio = itens.dados.length === 0 && !criandoPasta;

  const posicaoArrumando = lista.findIndex((i) => i.id === arrumando?.id);
  const itemArrumando = lista[posicaoArrumando];

  const abrirNoCursor = (e: MouseEvent<HTMLElement>) => {
    const alvo = e.target as HTMLElement;
    const moldura = alvo.closest<HTMLElement>("[data-moldura]");
    const item = porId.get(moldura?.dataset.moldura ?? "");
    if (!moldura || !item || alvo.closest(".ProseMirror, [role=dialog]")) return;
    e.preventDefault();
    setMenu({ item, ponto: { x: e.clientX, y: e.clientY }, origem: moldura.querySelector("[aria-haspopup=menu]") });
  };

  return (
    <div
      className="anim-rise relative"
      onDragOver={(e) => {
        if (!temArquivos(e) || !foraDoEditor(e)) return;
        e.preventDefault();
        setArrastando(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setArrastando(false);
      }}
      onDrop={(e) => {
        setArrastando(false);
        if (!temArquivos(e) || !foraDoEditor(e)) return;
        e.preventDefault();
        adicionarArquivos(e.dataTransfer.files);
      }}
    >
      <CabecalhoPagina
        titulo={
          pasta ? (
            <>
              {pasta.emoji} {pasta.titulo}
              <span className="ml-2 inline-block align-middle font-sans">
                <AcoesCartao item={pasta} acoes={acoes} className="" />
              </span>
            </>
          ) : (
            "Anotações"
          )
        }
        subtitulo={pasta ? undefined : "Pastas, arquivos, textos e imagens para organizar o que importa."}
        voltar={
          pasta ? (
            <div className="mb-4 flex items-center gap-1">
              <BotaoIcone
                rotulo="Voltar"
                onClick={() => navigate(pasta.parent_id ? `/anotacao/${pasta.parent_id}` : "/anotacao")}
                className="-ml-2 shrink-0"
              >
                <ArrowLeft size={20} />
              </BotaoIcone>
              <div className="min-w-0 [&>nav]:mb-0">
                <Caminho passos={caminho.dados.slice(0, -1)} />
              </div>
            </div>
          ) : undefined
        }
        acoes={
          <>
            <button
              id={ID_BUSCA}
              type="button"
              aria-label="Buscar nas anotações"
              title="Buscar nas anotações"
              aria-keyshortcuts="Control+K"
              onClick={() => setBuscaAberta(true)}
              className="inline-flex h-[3.125rem] items-center gap-2.5 rounded-xl border border-line bg-surface px-4 text-sm font-medium text-ink-3 shadow-soft transition-colors hover:text-ink max-lg:flex-1 max-sm:h-11 lg:w-52"
            >
              <Search size={17} className="shrink-0" />
              Buscar
              <kbd className="ml-auto rounded-md border border-line px-1.5 py-0.5 font-sans text-micro max-lg:hidden">
                Ctrl K
              </kbd>
            </button>
            <BotaoIcone id={ID_LIXEIRA} rotulo="Lixeira" onClick={() => setLixeiraAberta(true)}>
              <Trash2 size={18} />
            </BotaoIcone>
            <BarraCriar
              enviandoImagens={enviandoImagens}
              aoPasta={() => setCriandoPasta(true)}
              aoArquivo={() => !criandoArquivo && criarArquivo()}
              aoTexto={criarTexto}
              aoImagem={() => document.getElementById(idEntrada)?.click()}
            />
          </>
        }
      />
      <input
        id={idEntrada}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        multiple
        hidden
        onChange={(e) => {
          adicionarArquivos(e.target.files);
          e.target.value = "";
        }}
      />

      {pasta && (
        <DescricaoPasta
          key={`${pasta.id}-${refeitos[pasta.id] ?? 0}`}
          pasta={pasta}
          aoSeparar={(verCopia) => mostrarAsDuas(pasta.id, verCopia)}
        />
      )}

      {!pastaId && !itens.erro && (
        <AcessoRapido
          versao={versaoInicio}
          agora={agora}
          aoDesafixar={(item) => {
            document.getElementById(ID_BUSCA)?.focus({ preventScroll: true });
            fixar(item);
          }}
        />
      )}

      {itens.carregando ? (
        <MoldeMural />
      ) : itens.erro ? (
        <AvisoErro texto={itens.erro} aoTentar={itens.recarregar} />
      ) : vazio ? (
        <Painel>
          <Vazio
            icone={pasta ? <FolderOpen size={36} /> : <NotebookPen size={36} />}
            titulo={pasta ? "Esta pasta está vazia." : "Nenhuma anotação ainda."}
            texto="Use os botões acima para criar uma pasta, um arquivo ou um texto. Imagens podem ser arrastadas ou coladas aqui."
          />
        </Painel>
      ) : (
        <div className="space-y-3" onContextMenu={abrirNoCursor}>
          {criandoPasta && (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <NovaPasta aoCriar={criarPasta} aoCancelar={() => setCriandoPasta(false)} />
            </div>
          )}
          {arrumando && itemArrumando && (
            <ArrumarItem
              key={`${arrumando.id}-${arrumando.vez}`}
              item={itemArrumando}
              posicao={posicaoArrumando}
              total={lista.length}
              tamanho={tamanho(itemArrumando)}
              aoMover={(posicao) => {
                const nova = lista.filter((i) => i.id !== itemArrumando.id);
                nova.splice(posicao, 0, itemArrumando);
                salvarDisposicao(nova);
              }}
              aoRedimensionar={(largura, altura) =>
                salvarDisposicao(lista.map((i) => (i.id === itemArrumando.id ? { ...i, largura, altura } : i)))
              }
              aoFechar={() => setArrumando(null)}
            />
          )}
          <Grade
            itens={caixas}
            editando={false}
            segurarParaArrastar
            animar
            destaque={itemArrumando && String(itemArrumando.id)}
            saindo={guardando.map(String)}
            recebe={(alvo) => alvo.item.tipo === "pasta"}
            onGuardar={(id, idAlvo) => {
              const item = porId.get(id);
              const alvo = porId.get(idAlvo);
              if (item && alvo) guardar(item, alvo);
            }}
            rotulo={({ item }) => rotuloItem(item)}
            semMoldura={() => true}
            meia={({ item }) => item.tipo === "pasta"}
            conteudo={({ item }) =>
              item.tipo === "texto" ? (
                <CartaoTexto
                  key={refeitos[item.id] ?? 0}
                  item={item}
                  focar={item.id === textoNovo}
                  acoes={acoes}
                  aoMudar={(mudanca) => mudarItem(item.id, mudanca)}
                  aoSeparar={(verCopia) => mostrarAsDuas(item.id, verCopia)}
                />
              ) : item.tipo === "imagem" ? (
                <CartaoImagem item={item} acoes={acoes} />
              ) : item.tipo === "pasta" ? (
                <CartaoPasta item={item} acoes={acoes} />
              ) : (
                <CartaoItem item={item} acoes={acoes} agora={agora} />
              )
            }
            onReordenar={(ids) =>
              salvarDisposicao(ids.map((id) => porId.get(id)).filter((i): i is ItemAnotacao => i !== undefined))
            }
            onTamanho={(id, cs, rs) =>
              salvarDisposicao(lista.map((i) => (String(i.id) === id ? { ...i, largura: cs, altura: rs } : i)))
            }
          />
        </div>
      )}

      {arrastando && (
        <div className="anim-fade pointer-events-none absolute inset-0 z-30 grid place-items-center rounded-3xl border-2 border-dashed border-accent bg-accent-soft/70 backdrop-blur-sm">
          <p className="flex items-center gap-2 font-semibold text-accent-text">
            <ImagePlus size={20} />
            Solte para adicionar aqui
          </p>
        </div>
      )}

      {paraPersonalizar && (
        <PersonalizarItem
          item={paraPersonalizar}
          aoFechar={() => setParaPersonalizar(null)}
          aoSalvar={(mudanca) => {
            mudarItem(paraPersonalizar.id, mudanca);
            if (!("titulo" in mudanca)) setVersaoInicio((v) => v + 1);
            setParaPersonalizar(null);
          }}
        />
      )}

      {janelas}

      {lixeiraAberta && <Lixeira aoFechar={() => setLixeiraAberta(false)} aoRestaurar={restaurar} />}
    </div>
  );
}
