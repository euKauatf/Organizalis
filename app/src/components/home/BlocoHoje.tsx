import { useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { CalendarClock, ChevronDown } from "lucide-react";
import { AvisoErro, Botao } from "../ui";
import { AdicaoRapida } from "../agenda/AdicaoRapida";
import { MoldeLinhas } from "../layout/Moldes";
import { TarefaItem } from "../TarefaItem";
import { porHorario, type useAgenda } from "../../lib/agenda";
import { isoDia } from "../../lib/format";
import type { Categoria, Tarefa } from "../../lib/types";
import { chaveDe, duracao, momentosDoDia, useMinutoDoDia, type Momento } from "./compromissos";

const MAX_ATRASADAS = 3;

function NoTempo({ momento, destaque, children }: { momento: Momento; destaque: boolean; children: ReactNode }) {
  if (momento.tipo === "passou") {
    return (
      <li className="[&_p]:text-ink-3!">
        <span className="sr-only">Já passou do horário</span>
        <ul>{children}</ul>
      </li>
    );
  }
  return (
    <li className={destaque ? "-mx-2.5 rounded-xl bg-accent-soft px-2.5 [&_.text-ink-3]:text-ink-2" : ""}>
      <p className="-mb-1.5 pl-9 pt-2 text-xs font-semibold text-accent-text tabular">
        {momento.tipo === "agora" ? "Agora" : `Próximo, em ${duracao(momento.faltam)}`}
      </p>
      <ul>{children}</ul>
    </li>
  );
}

export function BlocoHoje({
  hoje,
  agenda,
  categoriaDe,
  feitasAgora,
  aoAlternar,
  aoEditar,
  aoApagar,
  aoVerDetalhes,
}: {
  hoje: Date;
  agenda: ReturnType<typeof useAgenda>;
  categoriaDe: (t: Tarefa) => Categoria | null;
  feitasAgora: ReadonlySet<string>;
  aoAlternar: (t: Tarefa) => void;
  aoEditar: (t: Tarefa) => void;
  aoApagar: (t: Tarefa) => void;
  aoVerDetalhes: (t: Tarefa) => void;
}) {
  const [verFeitas, setVerFeitas] = useState(false);
  const [verAtrasados, setVerAtrasados] = useState(false);
  const tituloRef = useRef<HTMLHeadingElement>(null);

  const dia = isoDia(hoje);
  const naLista = (t: Tarefa) => !t.concluida || feitasAgora.has(chaveDe(t));
  const deHoje = agenda.tarefas.filter((t) => t.data_tarefa.slice(0, 10) === dia).sort(porHorario);
  const visiveis = deHoje.filter(naLista);
  const momentos = momentosDoDia(visiveis, useMinutoDoDia());
  const temAgora = [...momentos.values()].some((m) => m.tipo === "agora");
  const guardadas = deHoje.filter((t) => !naLista(t));
  const feitas = deHoje.filter((t) => t.concluida).length;
  const atrasadas = agenda.tarefas
    .filter((t) => t.data_tarefa.slice(0, 10) < dia && naLista(t))
    .sort((a, b) => b.data_tarefa.localeCompare(a.data_tarefa) || porHorario(a, b));
  const paraTrazer = atrasadas.filter((t) => !t.concluida);
  const escondidas = new Set(paraTrazer.slice(MAX_ATRASADAS).map((t) => t.id));

  const contagem = paraTrazer.length > 0 && (
    <span className="ml-2 rounded-full bg-bad-soft px-2 py-0.5 text-xs text-bad tabular max-md:ml-0.5">{paraTrazer.length}</span>
  );

  const trazerParaHoje = () => {
    tituloRef.current?.focus();
    agenda.moverVarias(paraTrazer, dia);
  };

  const alternar = (t: Tarefa) => {
    if (!naLista(t)) tituloRef.current?.focus();
    aoAlternar(t);
  };

  const item = (t: Tarefa, mostrarData = false) => (
    <TarefaItem
      key={`${dia}-${chaveDe(t)}`}
      tarefa={t}
      mostrarData={mostrarData}
      categoria={categoriaDe(t)}
      aoAlternar={alternar}
      aoEditar={aoEditar}
      aoApagar={aoApagar}
      aoVerDetalhes={aoVerDetalhes}
    />
  );

  const itemDeHoje = (t: Tarefa) => {
    const momento = momentos.get(chaveDe(t));
    return momento ? (
      <NoTempo key={`${dia}-${chaveDe(t)}`} momento={momento} destaque={momento.tipo === "agora" || !temAgora}>
        {item(t)}
      </NoTempo>
    ) : (
      item(t)
    );
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center justify-between gap-3">
        <h2 ref={tituloRef} tabIndex={-1} className="section-title">
          Hoje{" "}
          {agenda.pronto && deHoje.length > 0 && (
            <span className="ml-2.5 font-sans text-sm font-normal tracking-normal text-ink-3 tabular">
              {feitas} de {deHoje.length} {deHoje.length === 1 ? "feito" : "feitos"}
            </span>
          )}
        </h2>
        <Link
          to="/agenda"
          className="inline-flex min-h-11 shrink-0 items-center text-sm font-semibold text-accent-text underline-offset-2 hover:underline mouse:min-h-0"
        >
          Abrir agenda
        </Link>
      </div>

      <AdicaoRapida
        dataPadrao={hoje}
        aoAdicionar={(d) => agenda.salvar(d)}
        placeholder="Adicionar para hoje"
        ajuda='Para outro dia, escreva junto: "Dentista sexta 14h".'
      />

      {agenda.erro && (
        <div className="mt-3">
          <AvisoErro texto={agenda.erro} aoTentar={agenda.recarregar} />
        </div>
      )}

      {!agenda.pronto ? (
        <MoldeLinhas quantas={3} parado={!!agenda.erro} />
      ) : (
        <div className="anim-fade -mx-2.5 mt-3 min-h-0 flex-1 px-2.5 lg:overflow-y-auto">
          {atrasadas.length > 0 && (
            <section aria-label="Atrasados" className="mb-4">
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                <h3 className="text-sm font-semibold text-ink-2">
                  <span className="max-md:hidden">Atrasados {contagem}</span>
                  <button
                    type="button"
                    aria-expanded={verAtrasados}
                    onClick={() => setVerAtrasados((v) => !v)}
                    className="-ml-2 inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 md:hidden"
                  >
                    <ChevronDown size={15} className={`transition-transform ${verAtrasados ? "" : "-rotate-90"}`} />
                    Atrasados {contagem}
                  </button>
                </h3>
                {paraTrazer.length > 0 && (
                  <Botao
                    variante="fantasma"
                    tamanho="sm"
                    onClick={trazerParaHoje}
                    className="-mr-2 min-h-11 !text-accent-text mouse:min-h-0"
                  >
                    <CalendarClock size={15} />
                    <span>
                      {paraTrazer.length === 1 ? "Trazer" : "Trazer todos"}
                      <span className={paraTrazer.length === 1 ? "" : "max-md:sr-only"}> para hoje</span>
                    </span>
                  </Botao>
                )}
              </div>
              <div className={verAtrasados ? "" : "max-md:hidden"}>
                <ul className="divide-y divide-line">{atrasadas.filter((t) => !escondidas.has(t.id)).map((t) => item(t, true))}</ul>
                {escondidas.size > 0 && (
                  <Link
                    to="/agenda#atrasadas"
                    className="inline-flex min-h-11 items-center text-sm font-semibold text-accent-text underline-offset-2 hover:underline mouse:min-h-9"
                  >
                    Ver os {paraTrazer.length} na Agenda
                  </Link>
                )}
              </div>
            </section>
          )}

          {atrasadas.length > 0 && (
            <h3 className="border-t border-line pb-1 pt-4 text-sm font-semibold text-ink-2">Para hoje</h3>
          )}
          {visiveis.length > 0 ? (
            <ul className="divide-y divide-line">{visiveis.map(itemDeHoje)}</ul>
          ) : (
            !agenda.erro && (
              <p className="py-2 text-sm text-ink-3">
                {deHoje.length > 0 ? "Tudo de hoje está feito." : "Nada marcado para hoje."}
              </p>
            )
          )}

          {guardadas.length > 0 && (
            <>
              <button
                type="button"
                aria-expanded={verFeitas}
                onClick={() => setVerFeitas((v) => !v)}
                className="-ml-2 mt-1 inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-ink-3 transition-colors hover:bg-surface-2 hover:text-ink mouse:min-h-9"
              >
                <ChevronDown size={15} className={`transition-transform ${verFeitas ? "" : "-rotate-90"}`} />
                {guardadas.length} {guardadas.length === 1 ? "concluído" : "concluídos"}
              </button>
              {verFeitas && <ul className="anim-fade divide-y divide-line">{guardadas.map((t) => item(t))}</ul>}
            </>
          )}
        </div>
      )}
    </div>
  );
}
