import { useState } from "react";
import { ChevronRight, FileText, Folder, Home } from "lucide-react";
import { Botao, Esqueleto, Modal } from "../ui";
import { useToast } from "../ui/Toast";
import { API_URL, api, mensagemDeErro } from "../../lib/api";
import { useCarregar } from "../../lib/hooks";
import type { CaminhoAnotacao, ItemAnotacao } from "../../lib/types";

function htmlDaImagem(item: ItemAnotacao): string {
  const img = document.createElement("img");
  img.src = API_URL + (item.conteudo ?? "");
  img.alt = item.titulo;
  return img.outerHTML;
}

export function LevarItem({
  item,
  aoFechar,
  aoLevar,
}: {
  item: ItemAnotacao;
  aoFechar: () => void;
  aoLevar: (destino: string) => void;
}) {
  const toast = useToast();
  const ehImagem = item.tipo === "imagem";
  const [pasta, setPasta] = useState<number | null>(item.parent_id);
  const [ocupado, setOcupado] = useState(false);

  const caminho = useCarregar<CaminhoAnotacao[]>(
    () => (pasta ? api<CaminhoAnotacao[]>(`/api/anotacoes/${pasta}/caminho`) : Promise.resolve([])),
    [pasta],
    [],
  );
  const itens = useCarregar<ItemAnotacao[]>(
    () => api<ItemAnotacao[]>(pasta ? `/api/anotacoes?parent_id=${pasta}` : "/api/anotacoes"),
    [pasta],
    [],
  );
  const pastas = itens.dados.filter((i) => i.tipo === "pasta" && i.id !== item.id);
  const arquivos = ehImagem ? itens.dados.filter((i) => i.tipo === "arquivo") : [];
  const nomePasta = caminho.dados.at(-1)?.titulo ?? "Anotações";

  const executar = async (acao: () => Promise<void>, destino: string) => {
    setOcupado(true);
    try {
      await acao();
      aoLevar(destino);
    } catch (erro) {
      toast(mensagemDeErro(erro), "erro");
      setOcupado(false);
    }
  };

  const moverParaCa = () =>
    executar(() => api(`/api/anotacoes/${item.id}`, { method: "PUT", body: { parent_id: pasta } }), nomePasta);

  const colocarNoArquivo = (arquivo: ItemAnotacao) =>
    executar(async () => {
      const atual = await api<ItemAnotacao>(`/api/anotacoes/${arquivo.id}`);
      await api(`/api/anotacoes/${arquivo.id}`, {
        method: "PUT",
        body: { conteudo: (atual.conteudo ?? "") + htmlDaImagem(item) },
      });
      await api(`/api/anotacoes/${item.id}`, { method: "DELETE" });
    }, arquivo.titulo);

  return (
    <Modal aberto aoFechar={aoFechar} titulo={ehImagem ? "Levar a imagem" : `Mover "${item.titulo}"`}>
      <nav aria-label="Pasta escolhida" className="mb-3 flex flex-wrap items-center gap-1 text-sm">
        <button
          type="button"
          onClick={() => setPasta(null)}
          className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-ink-2 hover:bg-surface-2 hover:text-ink"
        >
          <Home size={14} />
          Anotações
        </button>
        {caminho.dados.map((passo) => (
          <span key={passo.id} className="inline-flex items-center gap-1">
            <ChevronRight size={14} className="text-ink-3" />
            <button
              type="button"
              onClick={() => setPasta(passo.id)}
              className="rounded-md px-1.5 py-1 text-ink-2 hover:bg-surface-2 hover:text-ink"
            >
              {passo.emoji} {passo.titulo}
            </button>
          </span>
        ))}
      </nav>

      <div className="max-h-72 overflow-y-auto rounded-xl border border-line">
        {itens.carregando ? (
          <div className="space-y-2 p-3">
            <Esqueleto className="h-9" />
            <Esqueleto className="h-9" />
          </div>
        ) : pastas.length + arquivos.length === 0 ? (
          <p className="px-4 py-6 text-center text-sm text-ink-3">
            {ehImagem ? "Nenhuma pasta ou arquivo aqui dentro." : "Nenhuma pasta aqui dentro."}
          </p>
        ) : (
          <ul className="divide-y divide-line">
            {pastas.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => setPasta(p.id)}
                  className="flex w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-surface-2"
                >
                  <span className="w-5 text-center">{p.emoji}</span>
                  <span className="min-w-0 flex-1 truncate font-medium text-ink">{p.titulo}</span>
                  <Folder size={14} className="text-ink-3" />
                  <ChevronRight size={15} className="text-ink-3" />
                </button>
              </li>
            ))}
            {arquivos.map((a) => (
              <li key={a.id} className="flex items-center gap-3 px-3 py-2">
                <span className="w-5 text-center">{a.emoji}</span>
                <span className="min-w-0 flex-1 truncate font-medium text-ink">{a.titulo}</span>
                <FileText size={14} className="text-ink-3" />
                <Botao tamanho="sm" variante="secundario" disabled={ocupado} onClick={() => colocarNoArquivo(a)}>
                  Pôr no arquivo
                </Botao>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
        <Botao variante="fantasma" onClick={aoFechar}>
          Cancelar
        </Botao>
        <Botao carregando={ocupado} disabled={pasta === item.parent_id} onClick={moverParaCa}>
          {pasta === item.parent_id ? "Já está aqui" : `Mover para ${nomePasta}`}
        </Botao>
      </div>
    </Modal>
  );
}
