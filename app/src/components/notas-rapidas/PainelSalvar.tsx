import { useState, type FormEvent } from "react";
import { ArrowLeft, ChevronRight, FileText, FilePlus2, Folder, Search } from "lucide-react";
import { Abas, Botao, BotaoIcone, Esqueleto } from "../ui";
import { useToast } from "../ui/Toast";
import { api, mensagemDeErro } from "../../lib/api";
import { useCarregar } from "../../lib/hooks";
import type { ArquivoResumo, ItemAnotacao } from "../../lib/types";
import { CORES_ANOTACAO } from "../anotacoes/aparencia";
import { tituloDaNota } from "./notas";

type Modo = "novo" | "juntar";

interface Passo {
  id: number;
  titulo: string;
  emoji: string;
}

const campoEstilo =
  "h-11 w-full rounded-xl border border-line bg-surface px-3.5 text-ink focus:border-accent focus:outline-none";

export function PainelSalvar({ html, aoFechar, aoSalvo }: { html: string; aoFechar: () => void; aoSalvo: () => void }) {
  const toast = useToast();
  const [modo, setModo] = useState<Modo>("novo");
  const [nome, setNome] = useState(() => tituloDaNota(html));
  const [caminho, setCaminho] = useState<Passo[]>([]);
  const [busca, setBusca] = useState("");
  const [destino, setDestino] = useState<ArquivoResumo | null>(null);
  const [enviando, setEnviando] = useState(false);

  const pastaAtual = caminho.at(-1)?.id ?? null;

  const pastas = useCarregar<ItemAnotacao[]>(
    async () => {
      const itens = await api<ItemAnotacao[]>(pastaAtual ? `/api/anotacoes?parent_id=${pastaAtual}` : "/api/anotacoes");
      return itens.filter((i) => i.tipo === "pasta");
    },
    [pastaAtual],
    [],
  );

  const arquivos = useCarregar<ArquivoResumo[]>(() => api<ArquivoResumo[]>("/api/arquivos"), [], []);

  const termo = busca.trim().toLocaleLowerCase("pt-BR");
  const filtrados = termo
    ? arquivos.dados.filter((a) => a.titulo.toLocaleLowerCase("pt-BR").includes(termo))
    : arquivos.dados;

  const podeSalvar = modo === "novo" ? nome.trim().length > 0 : destino !== null;

  const salvar = async (e: FormEvent) => {
    e.preventDefault();
    if (!podeSalvar || enviando) return;
    setEnviando(true);
    try {
      if (modo === "novo") {
        const titulo = nome.trim();
        const { id } = await api<{ id: number }>("/api/anotacoes", {
          method: "POST",
          body: { titulo, emoji: "📝", cor: CORES_ANOTACAO[0].hex, tipo: "arquivo", parent_id: pastaAtual },
        });
        await api(`/api/anotacoes/${id}`, { method: "PUT", body: { conteudo: html } });
        toast(`Nota salva como "${titulo}".`);
      } else if (destino) {
        const atual = await api<ItemAnotacao>(`/api/anotacoes/${destino.id}`);
        await api(`/api/anotacoes/${destino.id}`, {
          method: "PUT",
          body: { conteudo: `${atual.conteudo ?? ""}${html}` },
        });
        toast(`Nota adicionada ao fim de "${destino.titulo}".`);
      }
      aoSalvo();
    } catch (erro) {
      toast(mensagemDeErro(erro), "erro");
      setEnviando(false);
    }
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex shrink-0 items-center gap-1 px-2 pt-2">
        <BotaoIcone rotulo="Voltar para a nota" onClick={aoFechar}>
          <ArrowLeft size={18} />
        </BotaoIcone>
        <h2 className="text-sm font-semibold text-ink">Salvar nota</h2>
      </div>
      <form onSubmit={salvar} className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 pb-4 pt-2">
        <Abas
          abas={[
            { id: "novo", rotulo: "Novo arquivo", icone: <FilePlus2 size={16} /> },
            { id: "juntar", rotulo: "Juntar a uma anotação", icone: <FileText size={16} /> },
          ]}
          atual={modo}
          aoMudar={setModo}
        />

        {modo === "novo" ? (
          <>
            <label className="block">
              <span className="mb-2 block text-sm font-semibold text-ink-2">Nome do arquivo</span>
              <input
                autoFocus
                required
                type="text"
                maxLength={255}
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                placeholder="Ex.: Ideias da reunião"
                className={campoEstilo}
              />
            </label>

            <div>
              <p className="mb-2 text-sm font-semibold text-ink-2">Pasta</p>
              <nav aria-label="Pasta escolhida" className="mb-2 flex flex-wrap items-center gap-1 text-sm">
                <button
                  type="button"
                  onClick={() => setCaminho([])}
                  className={`rounded-md px-1.5 py-0.5 hover:bg-surface-2 ${caminho.length ? "text-ink-3" : "font-semibold text-ink"}`}
                >
                  Anotações
                </button>
                {caminho.map((passo, i) => (
                  <span key={passo.id} className="flex items-center gap-1">
                    <ChevronRight size={13} className="text-ink-3" />
                    <button
                      type="button"
                      onClick={() => setCaminho(caminho.slice(0, i + 1))}
                      className={`rounded-md px-1.5 py-0.5 hover:bg-surface-2 ${
                        i === caminho.length - 1 ? "font-semibold text-ink" : "text-ink-3"
                      }`}
                    >
                      {passo.emoji} {passo.titulo}
                    </button>
                  </span>
                ))}
              </nav>
              <div className="max-h-48 overflow-y-auto rounded-xl border border-line">
                {pastas.carregando ? (
                  <div className="space-y-1.5 p-2">
                    <Esqueleto className="h-9" />
                    <Esqueleto className="h-9" />
                  </div>
                ) : pastas.erro ? (
                  <p className="p-3 text-sm text-bad">{pastas.erro}</p>
                ) : pastas.dados.length === 0 ? (
                  <p className="p-3 text-sm text-ink-3">Nenhuma pasta aqui dentro. O arquivo fica nesta pasta.</p>
                ) : (
                  pastas.dados.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setCaminho([...caminho, { id: p.id, titulo: p.titulo, emoji: p.emoji }])}
                      className="flex w-full items-center gap-2.5 border-b border-line px-3 py-2 text-left text-sm last:border-b-0 hover:bg-surface-2"
                    >
                      <Folder size={15} className="shrink-0 text-ink-3" />
                      <span className="min-w-0 flex-1 truncate">
                        {p.emoji} {p.titulo}
                      </span>
                      <ChevronRight size={15} className="shrink-0 text-ink-3" />
                    </button>
                  ))
                )}
              </div>
              <p className="mt-2 text-xs text-ink-3">
                Vai ficar em: {["Anotações", ...caminho.map((p) => p.titulo)].join(" › ")}
              </p>
            </div>
          </>
        ) : (
          <div>
            <label className="relative block">
              <span className="sr-only">Buscar anotação</span>
              <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-3" />
              <input
                autoFocus
                type="search"
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                placeholder="Buscar anotação pelo nome"
                className={`${campoEstilo} pl-9`}
              />
            </label>
            <div
              role="radiogroup"
              aria-label="Anotação de destino"
              className="mt-2 max-h-56 overflow-y-auto rounded-xl border border-line"
            >
              {arquivos.carregando ? (
                <div className="space-y-1.5 p-2">
                  <Esqueleto className="h-9" />
                  <Esqueleto className="h-9" />
                </div>
              ) : arquivos.erro ? (
                <p className="p-3 text-sm text-bad">{arquivos.erro}</p>
              ) : filtrados.length === 0 ? (
                <p className="p-3 text-sm text-ink-3">
                  {arquivos.dados.length === 0
                    ? "Você ainda não tem nenhuma anotação."
                    : "Nenhuma anotação com esse nome."}
                </p>
              ) : (
                filtrados.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    role="radio"
                    aria-checked={destino?.id === a.id}
                    onClick={() => setDestino(a)}
                    className={`flex w-full items-center gap-2.5 border-b border-line px-3 py-2 text-left text-sm last:border-b-0 ${
                      destino?.id === a.id ? "bg-accent-soft font-semibold text-accent-text" : "hover:bg-surface-2"
                    }`}
                  >
                    <span aria-hidden="true">{a.emoji}</span>
                    <span className="min-w-0 flex-1 truncate">{a.titulo}</span>
                  </button>
                ))
              )}
            </div>
            <p className="mt-2 text-xs text-ink-3">O texto da nota entra no fim da anotação escolhida.</p>
          </div>
        )}

        <div className="flex justify-end gap-2 pt-1">
          <Botao type="button" variante="secundario" onClick={aoFechar}>
            Cancelar
          </Botao>
          <Botao type="submit" carregando={enviando} disabled={!podeSalvar}>
            {modo === "novo" ? "Criar arquivo" : "Adicionar"}
          </Botao>
        </div>
      </form>
    </div>
  );
}
