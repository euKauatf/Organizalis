import { useState } from "react";
import { ChevronLeft, ChevronRight, Plus, CalendarCheck2 } from "lucide-react";
import { CabecalhoPagina, Painel, Botao, BotaoIcone, Vazio, AvisoErro, Confirmar, Abas, Paginacao } from "../components/ui";
import { TarefaItem } from "../components/TarefaItem";
import { TarefaForm } from "../components/TarefaForm";
import { TarefaDetalhes } from "../components/TarefaDetalhes";
import { useAgenda } from "../lib/agenda";
import {
  capitalizar,
  DIAS_SEMANA_CURTO,
  inicioDoDia,
  isoDia,
  lerData,
  mesmoDia,
  MESES,
  relativo,
  somarDias,
} from "../lib/format";
import type { Tarefa } from "../lib/types";

const DIA_SEMANA_LONGO = new Intl.DateTimeFormat("pt-BR", { weekday: "long" });

const POR_PAGINA = 5;

type FiltroAtraso = "7" | "30" | "90" | "tudo";
const FILTROS_ATRASO: { id: FiltroAtraso; rotulo: string }[] = [
  { id: "7", rotulo: "7 dias" },
  { id: "30", rotulo: "30 dias" },
  { id: "90", rotulo: "90 dias" },
  { id: "tudo", rotulo: "Tudo" },
];

export function Agenda() {
  const hoje = inicioDoDia();
  const agenda = useAgenda();
  const [mesVisivel, setMesVisivel] = useState(new Date(hoje.getFullYear(), hoje.getMonth(), 1));
  const [diaSel, setDiaSel] = useState<Date>(hoje);
  const [form, setForm] = useState<{ aberto: boolean; tarefa: Tarefa | null }>({ aberto: false, tarefa: null });
  const [paraApagar, setParaApagar] = useState<Tarefa | null>(null);
  const [detalhe, setDetalhe] = useState<Tarefa | null>(null);
  const detalheAtual = detalhe ? (agenda.tarefas.find((t) => t.id === detalhe.id) ?? null) : null;
  const [filtroAtraso, setFiltroAtraso] = useState<FiltroAtraso>("tudo");
  const [pagAtrasadas, setPagAtrasadas] = useState(1);
  const [pagProximas, setPagProximas] = useState(1);

  const porDia = new Map<string, Tarefa[]>();
  agenda.tarefas.forEach((t) => {
    const k = t.data_tarefa.slice(0, 10);
    porDia.set(k, [...(porDia.get(k) ?? []), t]);
  });

  const mudarMes = (delta: number) =>
    setMesVisivel(new Date(mesVisivel.getFullYear(), mesVisivel.getMonth() + delta, 1));

  const irParaHoje = () => {
    setMesVisivel(new Date(hoje.getFullYear(), hoje.getMonth(), 1));
    setDiaSel(hoje);
  };

  const primeiro = new Date(mesVisivel.getFullYear(), mesVisivel.getMonth(), 1);
  const inicioGrade = somarDias(primeiro, -primeiro.getDay());
  const diasNoMes = new Date(mesVisivel.getFullYear(), mesVisivel.getMonth() + 1, 0).getDate();
  const semanas = Math.ceil((primeiro.getDay() + diasNoMes) / 7);
  const celulas = Array.from({ length: semanas * 7 }, (_, i) => somarDias(inicioGrade, i));

  const tarefasDoDia = (porDia.get(isoDia(diaSel)) ?? []).sort(
    (a, b) => Number(a.concluida) - Number(b.concluida),
  );

  const pendentes = agenda.tarefas.filter((t) => !t.concluida);
  const atrasadas = pendentes
    .filter((t) => lerData(t.data_tarefa) < hoje)
    .sort((a, b) => a.data_tarefa.localeCompare(b.data_tarefa));
  const em30 = somarDias(hoje, 30);
  const proximas = pendentes
    .filter((t) => {
      const d = lerData(t.data_tarefa);
      return d > hoje && d <= em30;
    })
    .sort((a, b) => a.data_tarefa.localeCompare(b.data_tarefa));

  const diasAtraso = filtroAtraso === "tudo" ? null : Number(filtroAtraso);
  const atrasadasFiltradas =
    diasAtraso === null
      ? atrasadas
      : atrasadas.filter((t) => lerData(t.data_tarefa) >= somarDias(hoje, -diasAtraso));
  const totalPagAtrasadas = Math.max(1, Math.ceil(atrasadasFiltradas.length / POR_PAGINA));
  const paginaAtrasadas = Math.min(pagAtrasadas, totalPagAtrasadas);
  const visiveisAtrasadas = atrasadasFiltradas.slice(
    (paginaAtrasadas - 1) * POR_PAGINA,
    paginaAtrasadas * POR_PAGINA,
  );

  const totalPagProximas = Math.max(1, Math.ceil(proximas.length / POR_PAGINA));
  const paginaProximas = Math.min(pagProximas, totalPagProximas);
  const visiveisProximas = proximas.slice((paginaProximas - 1) * POR_PAGINA, paginaProximas * POR_PAGINA);

  const selecionar = (d: Date) => {
    setDiaSel(d);
    if (d.getMonth() !== mesVisivel.getMonth()) setMesVisivel(new Date(d.getFullYear(), d.getMonth(), 1));
  };

  return (
    <>
      <CabecalhoPagina
        titulo="Agenda"
        subtitulo="Seus compromissos, dia a dia."
        acoes={
          <Botao onClick={() => setForm({ aberto: true, tarefa: null })}>
            <Plus size={18} /> Novo compromisso
          </Botao>
        }
      />

      {agenda.erro && (
        <div className="mb-6">
          <AvisoErro texto={agenda.erro} aoTentar={agenda.recarregar} />
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <Painel className="p-4 sm:p-6">
          <div className="flex items-center justify-between gap-2 mb-5">
            <h2 className="font-display text-2xl font-bold tracking-tight">
              {capitalizar(MESES[mesVisivel.getMonth()])}{" "}
              <span className="text-ink-3 font-semibold">{mesVisivel.getFullYear()}</span>
            </h2>
            <div className="flex items-center gap-1">
              <Botao variante="fantasma" tamanho="sm" onClick={irParaHoje}>
                Hoje
              </Botao>
              <BotaoIcone rotulo="Mês anterior" onClick={() => mudarMes(-1)}>
                <ChevronLeft size={20} />
              </BotaoIcone>
              <BotaoIcone rotulo="Próximo mês" onClick={() => mudarMes(1)}>
                <ChevronRight size={20} />
              </BotaoIcone>
            </div>
          </div>

          <div className="grid grid-cols-7 text-center text-xs font-semibold text-ink-3 mb-2">
            {DIAS_SEMANA_CURTO.map((d) => (
              <div key={d}>{d}</div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1">
            {celulas.map((dia) => {
              const k = isoDia(dia);
              const lista = porDia.get(k) ?? [];
              const foraDoMes = dia.getMonth() !== mesVisivel.getMonth();
              const ehHoje = mesmoDia(dia, hoje);
              const sel = mesmoDia(dia, diaSel);
              const abertas = lista.filter((t) => !t.concluida);
              return (
                <button
                  key={k}
                  onClick={() => selecionar(dia)}
                  onDoubleClick={() => {
                    selecionar(dia);
                    setForm({ aberto: true, tarefa: null });
                  }}
                  aria-label={`${dia.getDate()} de ${MESES[dia.getMonth()]}${lista.length ? `, ${lista.length} compromisso(s)` : ""}`}
                  aria-pressed={sel}
                  className={`relative text-left rounded-xl p-1.5 sm:p-2 min-h-14 sm:min-h-[88px] flex flex-col transition-colors border ${
                    sel
                      ? "border-accent bg-accent-soft"
                      : "border-transparent hover:bg-surface-2"
                  } ${foraDoMes ? "opacity-40" : ""}`}
                >
                  <span
                    className={`tabular text-sm font-semibold w-7 h-7 grid place-items-center rounded-full ${
                      ehHoje ? "bg-accent text-accent-ink" : "text-ink"
                    }`}
                  >
                    {dia.getDate()}
                  </span>
                  <span className="hidden sm:flex flex-col gap-0.5 mt-1 w-full">
                    {lista.slice(0, 2).map((t) => (
                      <span
                        key={t.id}
                        className={`truncate text-[11px] leading-tight rounded px-1 py-0.5 ${
                          t.concluida ? "text-ink-3 line-through" : "bg-gold-soft text-ink"
                        }`}
                      >
                        {t.titulo}
                      </span>
                    ))}
                    {lista.length > 2 && <span className="text-[11px] text-ink-3 px-1">+{lista.length - 2}</span>}
                  </span>
                  {abertas.length > 0 && (
                    <span className="sm:hidden absolute bottom-1.5 left-1/2 -translate-x-1/2 flex gap-0.5">
                      {abertas.slice(0, 3).map((t) => (
                        <span key={t.id} className="w-1 h-1 rounded-full bg-gold" />
                      ))}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          <p className="hidden sm:block text-xs text-ink-3 mt-3">Dica: dois cliques num dia criam um compromisso nele.</p>
        </Painel>

        <Painel className="flex flex-col p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-accent-text">{capitalizar(relativo(isoDia(diaSel)))}</p>
              <h2 className="font-display text-2xl font-bold tracking-tight">
                {diaSel.getDate()} de {MESES[diaSel.getMonth()]}
              </h2>
              <p className="text-sm text-ink-3">{capitalizar(DIA_SEMANA_LONGO.format(diaSel))}</p>
            </div>
            <BotaoIcone
              rotulo="Adicionar neste dia"
              onClick={() => setForm({ aberto: true, tarefa: null })}
              className="bg-accent-soft !text-accent-text hover:!bg-accent hover:!text-accent-ink"
            >
              <Plus size={19} />
            </BotaoIcone>
          </div>
          {tarefasDoDia.length === 0 ? (
            <Vazio icone={<CalendarCheck2 size={28} />} titulo="Dia livre" texto="Nada marcado para este dia." />
          ) : (
            <ul className="divide-y divide-line mt-3">
              {tarefasDoDia.map((t) => (
                <TarefaItem
                  key={t.id}
                  tarefa={t}
                  aoAlternar={agenda.alternar}
                  aoEditar={(x) => setForm({ aberto: true, tarefa: x })}
                  aoApagar={setParaApagar}
                  aoVerDetalhes={setDetalhe}
                />
              ))}
            </ul>
          )}
        </Painel>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px] mt-6">
        <Painel className="p-5 sm:p-6">
          <h2 className="section-title">
            Ficaram para trás{" "}
            <span className={`ml-1 rounded-full px-2 py-0.5 text-xs font-semibold tabular align-middle ${atrasadas.length ? "bg-bad-soft text-bad" : "bg-surface-2 text-ink-3"}`}>
              {atrasadasFiltradas.length}
            </span>
          </h2>
          {atrasadas.length > 0 && (
            <div className="mt-3">
              <p className="text-xs font-medium text-ink-3 mb-1.5">Filtrar por atraso</p>
              <Abas
                abas={FILTROS_ATRASO}
                atual={filtroAtraso}
                aoMudar={(f) => {
                  setFiltroAtraso(f);
                  setPagAtrasadas(1);
                }}
              />
            </div>
          )}
          {atrasadas.length === 0 ? (
            <p className="text-sm text-ink-3 mt-3">Nada atrasado. Bom trabalho.</p>
          ) : atrasadasFiltradas.length === 0 ? (
            <p className="text-sm text-ink-3 mt-3">Nenhuma tarefa atrasada nesse período.</p>
          ) : (
            <ul className="divide-y divide-line mt-2">
              {visiveisAtrasadas.map((t) => (
                <TarefaItem key={t.id} tarefa={t} mostrarData aoAlternar={agenda.alternar} aoEditar={(x) => setForm({ aberto: true, tarefa: x })} aoApagar={setParaApagar} aoVerDetalhes={setDetalhe} />
              ))}
            </ul>
          )}
          <Paginacao pagina={paginaAtrasadas} total={totalPagAtrasadas} aoMudar={setPagAtrasadas} />
        </Painel>
        <Painel className="p-5 sm:p-6">
          <h2 className="section-title">
            Próximos 30 dias{" "}
            <span className="ml-1 rounded-full bg-surface-2 px-2 py-0.5 text-xs font-semibold tabular align-middle text-ink-3">
              {proximas.length}
            </span>
          </h2>
          {proximas.length === 0 ? (
            <p className="text-sm text-ink-3 mt-3">Nada no horizonte.</p>
          ) : (
            <ul className="divide-y divide-line mt-2">
              {visiveisProximas.map((t) => (
                <TarefaItem key={t.id} tarefa={t} mostrarData aoAlternar={agenda.alternar} aoEditar={(x) => setForm({ aberto: true, tarefa: x })} aoApagar={setParaApagar} aoVerDetalhes={setDetalhe} />
              ))}
            </ul>
          )}
          <Paginacao pagina={paginaProximas} total={totalPagProximas} aoMudar={setPagProximas} />
        </Painel>
      </div>

      <TarefaForm
        aberto={form.aberto}
        tarefa={form.tarefa}
        dataPadrao={isoDia(diaSel)}
        aoFechar={() => setForm({ aberto: false, tarefa: null })}
        aoSalvar={async (d) => {
          if (await agenda.salvar(d, form.tarefa)) setForm({ aberto: false, tarefa: null });
        }}
      />
      <TarefaDetalhes
        tarefa={detalheAtual}
        aoFechar={() => setDetalhe(null)}
        aoAlternar={agenda.alternar}
        aoEditar={(t) => {
          setDetalhe(null);
          setForm({ aberto: true, tarefa: t });
        }}
        aoApagar={(t) => {
          setDetalhe(null);
          setParaApagar(t);
        }}
      />
      <Confirmar
        aberto={!!paraApagar}
        titulo="Apagar compromisso?"
        texto={paraApagar ? `"${paraApagar.titulo}" vai sair da agenda.` : undefined}
        aoCancelar={() => setParaApagar(null)}
        aoConfirmar={() => {
          if (paraApagar) agenda.apagar(paraApagar);
          setParaApagar(null);
        }}
      />
    </>
  );
}
