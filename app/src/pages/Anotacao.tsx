import { lazy, Suspense, useEffect, useId, useRef, useState, type DragEvent } from "react";
import { Navigate, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, FolderOpen, ImagePlus, NotebookPen } from "lucide-react";
import { AvisoErro, BotaoIcone, CabecalhoPagina, Confirmar, Esqueleto, Painel, Vazio } from "../components/ui";
import { useToast } from "../components/ui/Toast";
import { BarraCriar } from "../components/anotacoes/BarraCriar";
import { CartaoImagem } from "../components/anotacoes/CartaoImagem";
import { CartaoItem } from "../components/anotacoes/CartaoItem";
import { CartaoTexto } from "../components/anotacoes/CartaoTexto";
import { Caminho } from "../components/anotacoes/Caminho";
import { DescricaoPasta } from "../components/anotacoes/DescricaoPasta";
import { NovaPasta } from "../components/anotacoes/NovaPasta";
import { LevarItem } from "../components/anotacoes/LevarItem";
import type { AcoesItem } from "../components/anotacoes/acoesItem";
import { Grade } from "../components/home/Grade";
import { CORES_ANOTACAO } from "../components/anotacoes/aparencia";
import { enviarImagem, imagensDe, nomeSemExtensao } from "../components/anotacoes/imagens";
import { api, mensagemDeErro } from "../lib/api";
import { useCarregar } from "../lib/hooks";
import type { CaminhoAnotacao, ItemAnotacao, TipoAnotacao } from "../lib/types";

const EditorArquivo = lazy(() =>
  import("../components/anotacoes/EditorArquivo").then((m) => ({ default: m.EditorArquivo })),
);

const TEXTO_APAGAR: Record<TipoAnotacao, string> = {
  pasta: "A pasta e tudo que está dentro dela serão apagados. Não tem como desfazer.",
  arquivo: "O arquivo será apagado. Não tem como desfazer.",
  texto: "O texto será apagado. Não tem como desfazer.",
  imagem: "A imagem será apagada. Não tem como desfazer.",
};

function corAleatoria(): string {
  return CORES_ANOTACAO[Math.floor(Math.random() * CORES_ANOTACAO.length)].hex;
}

function ehCampoDeTexto(alvo: EventTarget | null): boolean {
  return alvo instanceof HTMLElement && (alvo.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(alvo.tagName));
}

const TAMANHO_PADRAO: Record<TipoAnotacao, [number, number]> = {
  pasta: [4, 4],
  arquivo: [4, 4],
  texto: [4, 3],
  imagem: [4, 4],
};

function tamanho(item: ItemAnotacao): [number, number] {
  const [cs, rs] = TAMANHO_PADRAO[item.tipo];
  return [item.largura ?? cs, item.altura ?? rs];
}

function ordenar(itens: ItemAnotacao[]): ItemAnotacao[] {
  const fim = Number.MAX_SAFE_INTEGER;
  return [...itens].sort((a, b) => (a.ordem ?? fim) - (b.ordem ?? fim) || a.id - b.id);
}

function rotuloItem(item: ItemAnotacao): string {
  const nomes: Record<TipoAnotacao, string> = { pasta: "Pasta", arquivo: "Arquivo", texto: "Texto", imagem: "Imagem" };
  return `${nomes[item.tipo]} ${item.titulo}`;
}

export function Anotacao() {
  const { parentId } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const pastaId = parentId ? Number(parentId) : null;
  const idEntrada = useId();

  const [criandoPasta, setCriandoPasta] = useState(false);
  const [criandoArquivo, setCriandoArquivo] = useState(false);
  const [textoNovo, setTextoNovo] = useState<number | null>(null);
  const [enviandoImagens, setEnviandoImagens] = useState(0);
  const [arrastando, setArrastando] = useState(false);
  const [paraApagar, setParaApagar] = useState<ItemAnotacao | null>(null);
  const [paraLevar, setParaLevar] = useState<ItemAnotacao | null>(null);
  const idCapa = useId();
  const alvoCapa = useRef<ItemAnotacao | null>(null);

  const atual = useCarregar<ItemAnotacao | null>(
    () => (pastaId ? api<ItemAnotacao>(`/api/anotacoes/${pastaId}`) : Promise.resolve(null)),
    [pastaId],
    null,
  );
  const caminho = useCarregar<CaminhoAnotacao[]>(
    () => (pastaId ? api<CaminhoAnotacao[]>(`/api/anotacoes/${pastaId}/caminho`) : Promise.resolve([])),
    [pastaId],
    [],
  );
  const itens = useCarregar<ItemAnotacao[]>(
    () => api<ItemAnotacao[]>(pastaId ? `/api/anotacoes?parent_id=${pastaId}` : "/api/anotacoes"),
    [pastaId],
    [],
  );
  const { setDados } = itens;

  const criar = async (dados: { titulo: string; tipo: TipoAnotacao; emoji: string; conteudo?: string }) => {
    const corpo = { ...dados, cor: corAleatoria(), parent_id: pastaId };
    const { id } = await api<{ id: number }>("/api/anotacoes", { method: "POST", body: corpo });
    const novo: ItemAnotacao = { ...corpo, id, conteudo: dados.conteudo ?? "", total_itens: 0 };
    setDados((lista) => [...lista, novo]);
    return novo;
  };

  const criarPasta = async (titulo: string) => {
    try {
      await criar({ titulo, tipo: "pasta", emoji: "📁" });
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
      navigate(`/anotacao/${id}`);
    } catch (erro) {
      toast(mensagemDeErro(erro), "erro");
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

  useEffect(() => {
    const aoColar = (e: ClipboardEvent) => {
      if (ehCampoDeTexto(e.target) || ehCampoDeTexto(document.activeElement)) return;
      const arquivos = imagensDe(e.clipboardData?.files);
      if (arquivos.length === 0) return;
      e.preventDefault();
      adicionarImagens(arquivos);
    };
    window.addEventListener("paste", aoColar);
    return () => window.removeEventListener("paste", aoColar);
  });

  const temArquivos = (e: DragEvent) => Array.from(e.dataTransfer.types).includes("Files");
  const foraDoEditor = (e: DragEvent) => !(e.target as HTMLElement).closest(".ProseMirror");

  const apagar = async () => {
    const alvo = paraApagar;
    if (!alvo) return;
    setParaApagar(null);
    try {
      await api(`/api/anotacoes/${alvo.id}`, { method: "DELETE" });
      setDados((lista) => lista.filter((i) => i.id !== alvo.id));
    } catch (erro) {
      toast(mensagemDeErro(erro), "erro");
    }
  };

  const mudarItem = (id: number, mudanca: Partial<ItemAnotacao>) =>
    setDados((lista) => lista.map((i) => (i.id === id ? { ...i, ...mudanca } : i)));

  const salvarDisposicao = async (lista: ItemAnotacao[]) => {
    const anteriores = itens.dados;
    const novos = lista.map((item, ordem) => {
      const [largura, altura] = tamanho(item);
      return { ...item, ordem, largura, altura };
    });
    setDados(novos);
    try {
      await api("/api/anotacoes/disposicao", {
        method: "PUT",
        body: { itens: novos.map(({ id, ordem, largura, altura }) => ({ id, ordem, largura, altura })) },
      });
    } catch (erro) {
      setDados(anteriores);
      toast(mensagemDeErro(erro), "erro");
    }
  };

  const mudarCapa = async (item: ItemAnotacao, capa: string | null) => {
    try {
      await api(`/api/anotacoes/${item.id}`, { method: "PUT", body: { capa } });
      mudarItem(item.id, { capa });
    } catch (erro) {
      toast(mensagemDeErro(erro), "erro");
    }
  };

  const escolherCapa = async (arquivo: File | undefined) => {
    const alvo = alvoCapa.current;
    alvoCapa.current = null;
    if (!alvo || !arquivo) return;
    setEnviandoImagens((n) => n + 1);
    try {
      await mudarCapa(alvo, await enviarImagem(arquivo));
    } catch (erro) {
      toast(mensagemDeErro(erro), "erro");
    } finally {
      setEnviandoImagens((n) => n - 1);
    }
  };

  const acoes: AcoesItem = {
    apagar: setParaApagar,
    levar: setParaLevar,
    escolherCapa: (item) => {
      alvoCapa.current = item;
      document.getElementById(idCapa)?.click();
    },
    tirarCapa: (item) => mudarCapa(item, null),
  };

  if (pastaId && atual.carregando) {
    return (
      <div className="space-y-4">
        <Esqueleto className="h-10 w-64" />
        <Esqueleto className="h-80 rounded-2xl" />
      </div>
    );
  }

  if (pastaId && atual.erro) {
    return <AvisoErro texto={atual.erro} aoTentar={atual.recarregar} />;
  }

  const pasta = atual.dados;

  if (pasta && pasta.tipo === "arquivo") {
    return (
      <Suspense fallback={<Esqueleto className="h-[70vh] rounded-2xl" />}>
        <EditorArquivo key={pasta.id} item={pasta} caminho={caminho.dados.slice(0, -1)} />
      </Suspense>
    );
  }

  if (pasta && (pasta.tipo === "texto" || pasta.tipo === "imagem")) {
    return <Navigate to={pasta.parent_id ? `/anotacao/${pasta.parent_id}` : "/anotacao"} replace />;
  }

  const lista = ordenar(itens.dados);
  const porId = new Map(lista.map((i) => [String(i.id), i]));
  const caixas = lista.map((item) => {
    const [cs, rs] = tamanho(item);
    return { id: String(item.id), cs, rs, item };
  });
  const vazio = itens.dados.length === 0 && !criandoPasta;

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
        adicionarImagens(imagensDe(e.dataTransfer.files));
      }}
    >
      {pasta && <Caminho passos={caminho.dados.slice(0, -1)} />}
      <CabecalhoPagina
        titulo={pasta ? `${pasta.emoji} ${pasta.titulo}` : "Anotações"}
        subtitulo={pasta ? undefined : "Pastas, arquivos, textos e imagens para organizar o que importa."}
        voltar={
          pasta ? (
            <BotaoIcone
              rotulo="Voltar"
              onClick={() => navigate(pasta.parent_id ? `/anotacao/${pasta.parent_id}` : "/anotacao")}
              className="-ml-2 mb-3"
            >
              <ArrowLeft size={20} />
            </BotaoIcone>
          ) : undefined
        }
        acoes={
          <BarraCriar
            enviandoImagens={enviandoImagens}
            aoPasta={() => setCriandoPasta(true)}
            aoArquivo={() => !criandoArquivo && criarArquivo()}
            aoTexto={criarTexto}
            aoImagem={() => document.getElementById(idEntrada)?.click()}
          />
        }
      />
      <input
        id={idEntrada}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        multiple
        hidden
        onChange={(e) => {
          adicionarImagens(imagensDe(e.target.files));
          e.target.value = "";
        }}
      />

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

      {pasta && <DescricaoPasta key={pasta.id} pasta={pasta} />}

      {itens.carregando ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Esqueleto className="h-20 rounded-2xl" />
          <Esqueleto className="h-20 rounded-2xl" />
          <Esqueleto className="h-20 rounded-2xl" />
        </div>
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
        <div className="space-y-3">
          {criandoPasta && (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <NovaPasta aoCriar={criarPasta} aoCancelar={() => setCriandoPasta(false)} />
            </div>
          )}
          <Grade
            itens={caixas}
            editando={false}
            segurarParaArrastar
            rotulo={({ item }) => rotuloItem(item)}
            semMoldura={() => true}
            rotuloRemover="Apagar"
            conteudo={({ item }) =>
              item.tipo === "texto" ? (
                <CartaoTexto
                  item={item}
                  focar={item.id === textoNovo}
                  acoes={acoes}
                  aoMudar={(mudanca) => mudarItem(item.id, mudanca)}
                />
              ) : item.tipo === "imagem" ? (
                <CartaoImagem item={item} acoes={acoes} />
              ) : (
                <CartaoItem item={item} acoes={acoes} />
              )
            }
            onReordenar={(ids) =>
              salvarDisposicao(ids.map((id) => porId.get(id)).filter((i): i is ItemAnotacao => i !== undefined))
            }
            onTamanho={(id, cs, rs) =>
              salvarDisposicao(lista.map((i) => (String(i.id) === id ? { ...i, largura: cs, altura: rs } : i)))
            }
            onRemover={(id) => {
              const alvo = porId.get(id);
              if (alvo) setParaApagar(alvo);
            }}
          />
        </div>
      )}

      {arrastando && (
        <div className="anim-fade pointer-events-none absolute inset-0 z-30 grid place-items-center rounded-3xl border-2 border-dashed border-accent bg-accent-soft/70 backdrop-blur-sm">
          <p className="flex items-center gap-2 font-semibold text-accent-text">
            <ImagePlus size={20} />
            Solte para adicionar ao mural
          </p>
        </div>
      )}

      {paraLevar && (
        <LevarItem
          item={paraLevar}
          aoFechar={() => setParaLevar(null)}
          aoLevar={(destino) => {
            const levado = paraLevar;
            setParaLevar(null);
            setDados((atual) => atual.filter((i) => i.id !== levado.id));
            toast(`"${levado.titulo}" foi para ${destino}.`);
          }}
        />
      )}

      <Confirmar
        aberto={paraApagar !== null}
        titulo={`Apagar "${paraApagar?.titulo ?? ""}"?`}
        texto={paraApagar ? TEXTO_APAGAR[paraApagar.tipo] : ""}
        aoConfirmar={apagar}
        aoCancelar={() => setParaApagar(null)}
      />
    </div>
  );
}
