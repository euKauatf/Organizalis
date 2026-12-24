import { useState } from "react";
import { Check, Clock, Copy, Pencil, Repeat, Trash2 } from "lucide-react";
import { Modal, Botao, RodapeModal } from "./ui";
import type { Categoria, Tarefa } from "../lib/types";
import { CORES_CATEGORIA, ehPrevista, textoHorario } from "../lib/agenda";
import { textoRepeticao } from "../lib/repeticao";
import { useAgora } from "../lib/hooks";
import { capitalizar, dataLonga, inicioDoDia, isoDia, lerData, relativo, somarDias } from "../lib/format";

function EscolherData({ atual, aoMover }: { atual: string; aoMover: (data: string) => void }) {
  const [data, setData] = useState(atual);
  return (
    <form
      className="flex items-center gap-1.5"
      onSubmit={(e) => {
        e.preventDefault();
        if (data && data !== atual) aoMover(data);
      }}
    >
      <input
        type="date"
        required
        min="2000-01-01"
        max="2099-12-31"
        aria-label="Escolher outra data"
        title="Escolher outra data"
        className="field !w-auto !py-1.5 text-sm"
        value={data}
        onChange={(e) => setData(e.target.value)}
      />
      {data !== atual && (
        <Botao type="submit" tamanho="sm" className="max-md:min-h-10">
          Mover
        </Botao>
      )}
    </form>
  );
}

export function TarefaDetalhes({
  tarefa,
  aoFechar,
  aoAlternar,
  aoEditar,
  aoApagar,
  aoMover,
  aoDuplicar,
  categoria,
}: {
  categoria?: Categoria | null;
  tarefa: Tarefa | null;
  aoFechar: () => void;
  aoAlternar: (t: Tarefa) => void;
  aoEditar: (t: Tarefa) => void;
  aoApagar: (t: Tarefa) => void;
  /** Sem ele, a seção "Reagendar" não aparece. */
  aoMover?: (t: Tarefa, data: string) => void;
  aoDuplicar?: (t: Tarefa) => void;
}) {
  const hoje = inicioDoDia(useAgora());
  const atalhos = [
    { rotulo: "Hoje", data: isoDia(hoje) },
    { rotulo: "Amanhã", data: isoDia(somarDias(hoje, 1)) },
    { rotulo: "Próxima segunda", data: isoDia(somarDias(hoje, (1 - hoje.getDay() + 7) % 7 || 7)) },
  ];
  const atrasada = !!tarefa && !tarefa.concluida && lerData(tarefa.data_tarefa) < hoje;
  const status = !tarefa
    ? null
    : tarefa.concluida
      ? { texto: "Concluído", classe: "bg-good-soft text-good" }
      : atrasada
        ? { texto: "Atrasado", classe: "bg-bad-soft text-bad" }
        : ehPrevista(tarefa)
          ? { texto: "Previsto", classe: "bg-surface-2 text-ink-2" }
          : { texto: "Pendente", classe: "bg-gold-soft text-ink-2" };

  return (
    <Modal aberto={!!tarefa} aoFechar={aoFechar} titulo="Compromisso" largura="max-w-lg">
      {tarefa && status && (
        <div>
          <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${status.classe}`}>
            {status.texto}
          </span>

          <h3
            className={`mt-3 font-display text-2xl font-bold leading-snug tracking-tight break-words ${
              tarefa.concluida ? "text-ink-3 line-through decoration-ink-3/50" : "text-ink"
            }`}
          >
            {tarefa.titulo}
          </h3>

          <div className="mt-4">
            <p className="text-sm font-semibold text-ink-2">Quando</p>
            <p className="mt-1 text-corpo text-ink">
              <span className={atrasada ? "font-semibold text-bad" : "font-semibold"}>
                {capitalizar(relativo(tarefa.data_tarefa.slice(0, 10)))}
              </span>
              <span className="text-ink-3"> · {dataLonga(lerData(tarefa.data_tarefa))}</span>
            </p>
            <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-2">
              <span className="inline-flex items-center gap-1.5">
                <Clock size={14} /> {textoHorario(tarefa) ?? "Dia inteiro"}
              </span>
              {tarefa.repeticao && (
                <span className="inline-flex items-center gap-1.5">
                  <Repeat size={14} className="shrink-0" /> {textoRepeticao(tarefa.repeticao)}
                </span>
              )}
              {categoria && (
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: CORES_CATEGORIA[categoria.cor].hex }}
                  />
                  {categoria.nome}
                </span>
              )}
            </p>
          </div>

          <div className="mt-4">
            <p className="text-sm font-semibold text-ink-2">Detalhes</p>
            <p className="mt-1 whitespace-pre-wrap break-words text-corpo leading-relaxed text-ink">
              {tarefa.descricao || <span className="text-ink-3">Nenhum detalhe adicionado.</span>}
            </p>
          </div>

          {aoMover && (
            <div className="mt-4">
              <p className="text-sm font-semibold text-ink-2">Reagendar</p>
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                {atalhos
                  .filter((a) => a.data !== tarefa.data_tarefa.slice(0, 10))
                  .map((a) => (
                    <Botao key={a.rotulo} variante="secundario" tamanho="sm" onClick={() => aoMover(tarefa, a.data)}>
                      {a.rotulo}
                    </Botao>
                  ))}
                <EscolherData
                  key={`${tarefa.id} ${tarefa.data_tarefa}`}
                  atual={tarefa.data_tarefa.slice(0, 10)}
                  aoMover={(data) => aoMover(tarefa, data)}
                />
              </div>
            </div>
          )}

          <RodapeModal>
            <Botao onClick={() => aoAlternar(tarefa)}>
              <Check size={16} /> {tarefa.concluida ? "Desmarcar" : "Concluir"}
            </Botao>
            <Botao variante="secundario" onClick={() => aoEditar(tarefa)}>
              <Pencil size={16} /> Editar
            </Botao>
            {aoDuplicar && (
              <Botao variante="secundario" onClick={() => aoDuplicar(tarefa)}>
                <Copy size={16} /> Duplicar
              </Botao>
            )}
            <Botao variante="fantasma" className="!text-bad hover:!bg-bad-soft" onClick={() => aoApagar(tarefa)}>
              <Trash2 size={16} /> Apagar
            </Botao>
          </RodapeModal>
        </div>
      )}
    </Modal>
  );
}
