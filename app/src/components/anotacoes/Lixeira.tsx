import { useEffect, useRef, useState } from "react";
import { RotateCcw, Trash2 } from "lucide-react";
import { AvisoErro, Botao, BotaoIcone, Esqueleto, Modal, Vazio } from "../ui";
import { useToast } from "../ui/Toast";
import { nomeCurto } from "./acoesItem";
import { posicaoDaImagem } from "./enquadre";
import { enderecoImagem } from "./extensoes";
import { api, mensagemDeErro } from "../../lib/api";
import { useCarregar } from "../../lib/hooks";
import type { ItemAnotacao, ItemLixeira } from "../../lib/types";

const TIPOS = { pasta: "Pasta", arquivo: "Arquivo", texto: "Texto", imagem: "Imagem" };

function prazo(dias: number): string {
  return dias <= 1 ? "some hoje ou amanhã" : `some em ${dias} dias`;
}

function detalhe(item: ItemLixeira): string {
  const partes = [TIPOS[item.tipo]];
  const total = item.total_itens ?? 0;
  if (item.tipo === "pasta" && total > 0) partes.push(`${total} ${total === 1 ? "item" : "itens"}`);
  partes.push(prazo(item.dias_restantes));
  return partes.join(" · ");
}

export function Lixeira({
  aoFechar,
  aoRestaurar,
}: {
  aoFechar: () => void;
  aoRestaurar: (item: ItemAnotacao) => Promise<boolean>;
}) {
  const toast = useToast();
  const lixeira = useCarregar<ItemLixeira[]>(() => api<ItemLixeira[]>("/api/anotacoes/lixeira"), [], []);
  const [confirmando, setConfirmando] = useState<number | "tudo" | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const itens = lixeira.dados;
  const corpo = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!ocupado && confirmando === null && document.activeElement === document.body) corpo.current?.focus();
  }, [ocupado, confirmando, itens]);

  const executar = async (acao: () => Promise<unknown>) => {
    setOcupado(true);
    try {
      await acao();
      await lixeira.recarregar();
    } catch (erro) {
      toast(mensagemDeErro(erro), "erro");
    } finally {
      setOcupado(false);
      setConfirmando(null);
    }
  };

  const apagarDeVez = (id: number) => executar(() => api(`/api/anotacoes/${id}`, { method: "DELETE" }));
  const esvaziar = () => executar(() => api("/api/anotacoes/lixeira", { method: "DELETE" }));

  return (
    <Modal aberto aoFechar={aoFechar} titulo="Lixeira" largura="max-w-lg">
      <div ref={corpo} tabIndex={-1} className="outline-none">
        {lixeira.erro ? (
          <AvisoErro texto={lixeira.erro} aoTentar={lixeira.recarregar} />
        ) : lixeira.carregando ? (
          <div className="space-y-2">
            <Esqueleto className="h-14" />
            <Esqueleto className="h-14" />
          </div>
        ) : itens.length === 0 ? (
          <Vazio
            icone={<Trash2 size={32} />}
            titulo="A lixeira está vazia."
            texto="O que você apagar fica aqui por 30 dias."
          />
        ) : (
          <>
            <p className="mb-3 text-sm text-ink-2">Cada item fica aqui por 30 dias e depois é apagado de vez.</p>
            <ul className="max-h-[50vh] divide-y divide-line overflow-y-auto rounded-xl border border-line">
              {itens.map((item) => {
                const imagem = enderecoImagem(item.tipo === "imagem" ? item.conteudo : (item.capa ?? null));
                return (
                  <li key={item.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2.5">
                    {imagem ? (
                      <img
                        src={imagem}
                        alt=""
                        style={posicaoDaImagem(item)}
                        className="h-10 w-10 shrink-0 rounded-lg object-cover"
                      />
                    ) : (
                      <span
                        aria-hidden="true"
                        className="amostra-cor grid h-10 w-10 shrink-0 place-items-center rounded-lg text-lg"
                        style={{ "--cor": item.cor } as React.CSSProperties}
                      >
                        {item.emoji}
                      </span>
                    )}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium text-ink">{item.titulo}</span>
                      <span className="block text-xs text-ink-3">{detalhe(item)}</span>
                    </span>
                    {confirmando === item.id ? (
                      <span className="flex gap-1.5">
                        <Botao
                          autoFocus
                          tamanho="sm"
                          variante="fantasma"
                          disabled={ocupado}
                          onClick={() => setConfirmando(null)}
                        >
                          Cancelar
                        </Botao>
                        <Botao tamanho="sm" variante="perigo" carregando={ocupado} onClick={() => apagarDeVez(item.id)}>
                          Apagar de vez
                        </Botao>
                      </span>
                    ) : (
                      <span className="flex items-center gap-1">
                        <Botao
                          tamanho="sm"
                          variante="secundario"
                          disabled={ocupado}
                          aria-label={`Restaurar ${nomeCurto(item)}`}
                          onClick={() => executar(() => aoRestaurar(item))}
                        >
                          <RotateCcw size={14} />
                          Restaurar
                        </Botao>
                        <BotaoIcone
                          rotulo={`Apagar de vez ${nomeCurto(item)}`}
                          disabled={ocupado}
                          onClick={() => setConfirmando(item.id)}
                        >
                          <Trash2 size={16} />
                        </BotaoIcone>
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
            <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
              {confirmando === "tudo" ? (
                <>
                  <span className="mr-auto text-sm text-ink-2">Apagar tudo de vez? Não tem como desfazer.</span>
                  <Botao
                    autoFocus
                    tamanho="sm"
                    variante="fantasma"
                    disabled={ocupado}
                    onClick={() => setConfirmando(null)}
                  >
                    Cancelar
                  </Botao>
                  <Botao tamanho="sm" variante="perigo" carregando={ocupado} onClick={esvaziar}>
                    Apagar tudo
                  </Botao>
                </>
              ) : (
                <Botao tamanho="sm" variante="fantasma" disabled={ocupado} onClick={() => setConfirmando("tudo")}>
                  Esvaziar a lixeira
                </Botao>
              )}
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
