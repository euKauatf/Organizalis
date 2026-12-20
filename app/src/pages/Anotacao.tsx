import { lazy, Suspense, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, FileText, FolderOpen, Plus } from "lucide-react";
import { AvisoErro, BotaoIcone, Botao, CabecalhoPagina, Confirmar, Esqueleto, Painel, Vazio } from "../components/ui";
import { useToast } from "../components/ui/Toast";
import { CartaoItem } from "../components/anotacoes/CartaoItem";
import { Caminho } from "../components/anotacoes/Caminho";
import { NovoItemModal } from "../components/anotacoes/NovoItemModal";
import { api, mensagemDeErro } from "../lib/api";
import { useCarregar } from "../lib/hooks";
import type { CaminhoAnotacao, ItemAnotacao } from "../lib/types";

const EditorArquivo = lazy(() =>
  import("../components/anotacoes/EditorArquivo").then((m) => ({ default: m.EditorArquivo })),
);

function ordenar(itens: ItemAnotacao[]): ItemAnotacao[] {
  return [...itens].sort((a, b) => {
    if (a.tipo !== b.tipo) return a.tipo === "pasta" ? -1 : 1;
    return a.titulo.localeCompare(b.titulo, "pt-BR");
  });
}

export function Anotacao() {
  const { parentId } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const pastaId = parentId ? Number(parentId) : null;

  const [criando, setCriando] = useState(false);
  const [paraApagar, setParaApagar] = useState<ItemAnotacao | null>(null);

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

  const apagar = async () => {
    const alvo = paraApagar;
    if (!alvo) return;
    setParaApagar(null);
    try {
      await api(`/api/anotacoes/${alvo.id}`, { method: "DELETE" });
      toast(`"${alvo.titulo}" apagado.`);
      itens.recarregar();
    } catch (erro) {
      toast(mensagemDeErro(erro), "erro");
    }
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

  const acaoNovo = (
    <Botao onClick={() => setCriando(true)}>
      <Plus size={18} />
      Novo item
    </Botao>
  );

  return (
    <div className="anim-rise">
      {pasta && <Caminho passos={caminho.dados.slice(0, -1)} />}
      <CabecalhoPagina
        titulo={pasta ? `${pasta.emoji} ${pasta.titulo}` : "Anotações"}
        subtitulo={pasta ? "Tudo que está dentro desta pasta." : "Pastas e arquivos para organizar o que importa."}
        voltar={
          pasta ? (
            <BotaoIcone rotulo="Voltar" onClick={() => navigate(pasta.parent_id ? `/anotacao/${pasta.parent_id}` : "/anotacao")} className="-ml-2 mb-3">
              <ArrowLeft size={20} />
            </BotaoIcone>
          ) : undefined
        }
        acoes={acaoNovo}
      />

      {itens.carregando ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Esqueleto className="h-20 rounded-2xl" />
          <Esqueleto className="h-20 rounded-2xl" />
          <Esqueleto className="h-20 rounded-2xl" />
        </div>
      ) : itens.erro ? (
        <AvisoErro texto={itens.erro} aoTentar={itens.recarregar} />
      ) : itens.dados.length === 0 ? (
        <Painel>
          <Vazio
            icone={pasta ? <FolderOpen size={36} /> : <FileText size={36} />}
            titulo={pasta ? "Esta pasta está vazia." : "Nenhuma anotação ainda."}
            texto="Crie uma pasta para agrupar assuntos ou um arquivo para escrever."
            acao={acaoNovo}
          />
        </Painel>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {ordenar(itens.dados).map((item) => (
            <li key={item.id}>
              <CartaoItem item={item} aoApagar={setParaApagar} />
            </li>
          ))}
        </ul>
      )}

      <NovoItemModal
        aberto={criando}
        paiId={pastaId}
        aoFechar={() => setCriando(false)}
        aoCriado={(id, tipo) => {
          setCriando(false);
          if (tipo === "arquivo") navigate(`/anotacao/${id}`);
          else itens.recarregar();
        }}
      />

      <Confirmar
        aberto={paraApagar !== null}
        titulo={`Apagar "${paraApagar?.titulo ?? ""}"?`}
        texto={
          paraApagar?.tipo === "pasta"
            ? "A pasta e tudo que está dentro dela serão apagados. Não tem como desfazer."
            : "O arquivo será apagado. Não tem como desfazer."
        }
        aoConfirmar={apagar}
        aoCancelar={() => setParaApagar(null)}
      />
    </div>
  );
}
