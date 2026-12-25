import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { ChevronLeft, ChevronRight, Plus, CalendarCheck2, CheckCheck, Search, X, CalendarClock, Tag } from "lucide-react";
import {
  CabecalhoPagina,
  Painel,
  Botao,
  BotaoIcone,
  Vazio,
  AvisoErro,
  Seletor,
  Paginacao,
  Modal,
  Progresso,
} from "../components/ui";
import { MoldeLinhas } from "../components/layout/Moldes";
import { TarefaItem } from "../components/TarefaItem";
import { TarefaForm } from "../components/TarefaForm";
import { TarefaDetalhes } from "../components/TarefaDetalhes";
import { CalendarioMes } from "../components/agenda/CalendarioMes";
import { CalendarioSemana } from "../components/agenda/CalendarioSemana";
import { AdicaoRapida } from "../components/agenda/AdicaoRapida";
import { ApagarCompromisso } from "../components/agenda/ApagarCompromisso";
import { GerenciarCategorias } from "../components/agenda/GerenciarCategorias";
import { PrevistaComData, PrevistaItem } from "../components/agenda/PrevistaItem";
import {
  alteradosDepois,
  CORES_CATEGORIA,
  ehPrevista,
  emLinhas,
  mesmaOcorrencia,
  naOrdemDoDia,
  normalizarBusca,
  porDataEHorario,
  useAgenda,
  useCategorias,
  usePrevistas,
  type LinhaDaLista,
} from "../lib/agenda";
import { useAgora } from "../lib/hooks";
import { capitalizar, inicioDoDia, isoDia, lerData, mesmoDia, MESES, somarDias } from "../lib/format";
import { inicioDaSemana, usePrefsAgenda, VISOES_AGENDA, type ComecoSemana, type VisaoAgenda } from "../lib/prefsAgenda";
import type { Tarefa } from "../lib/types";

const DIA_SEMANA_LONGO = new Intl.DateTimeFormat("pt-BR", { weekday: "long" });

function textoProgresso(feitas: number, total: number): string {
  if (feitas === total) return "Tudo concluído";
  if (feitas === 0) return "Nenhum concluído ainda";
  return `${feitas} de ${total} concluído${total === 1 ? "" : "s"}`;
}

const POR_PAGINA = 5;
const MAX_DIAS_LONGE = 340;
const POR_PAGINA_BUSCA = 8;

type FiltroAtraso = "7" | "30" | "90" | "tudo";
const FILTROS_ATRASO: { id: FiltroAtraso; rotulo: string }[] = [
  { id: "7", rotulo: "7 dias" },
  { id: "30", rotulo: "30 dias" },
  { id: "90", rotulo: "90 dias" },
  { id: "tudo", rotulo: "Tudo" },
];

function agruparPorDia(tarefas: Tarefa[]): Map<string, Tarefa[]> {
  const mapa = new Map<string, Tarefa[]>();
  for (const t of tarefas) {
    const k = t.data_tarefa.slice(0, 10);
    mapa.set(k, [...(mapa.get(k) ?? []), t]);
  }
  return mapa;
}

/** Recorta a lista na página pedida. A página é limitada ao total, para a lista não sumir quando encolhe. */
function fatiar<T>(lista: T[], pagina: number, porPagina: number) {
  const total = Math.max(1, Math.ceil(lista.length / porPagina));
  const atual = Math.min(pagina, total);
  return { total, atual, itens: lista.slice((atual - 1) * porPagina, atual * porPagina) };
}

function tituloSemana(dia: Date, hoje: Date, comeco: ComecoSemana): string {
  const ini = inicioDaSemana(dia, comeco);
  const fim = somarDias(ini, 6);
  const ano = fim.getFullYear() === hoje.getFullYear() ? "" : ` ${fim.getFullYear()}`;
  if (ini.getMonth() === fim.getMonth()) return `${ini.getDate()} – ${fim.getDate()} de ${MESES[fim.getMonth()]}${ano}`;
  const curto = (d: Date) => `${d.getDate()} ${MESES[d.getMonth()].slice(0, 3)}`;
  return `${curto(ini)} – ${curto(fim)}${ano}`;
}

function pilulaFiltro(ativo: boolean): string {
  return `inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium whitespace-nowrap transition-colors md:min-h-7 md:px-2.5 ${
    ativo ? "border-accent bg-accent-soft text-ink" : "border-line text-ink-2 hover:bg-surface-2"
  }`;
}

function Tecla({ children }: { children: React.ReactNode }) {
  return (
    <kbd className="mx-0.5 inline-grid min-w-5 place-items-center rounded border border-line bg-surface-2 px-1 font-sans text-micro text-ink-2">
      {children}
    </kbd>
  );
}

export function Agenda() {
  const { hash } = useLocation();
  useEffect(() => {
    if (hash === "#atrasadas") document.getElementById("atrasadas")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [hash]);
  const hoje = inicioDoDia(useAgora());
  const isoHoje = isoDia(hoje);
  const agenda = useAgenda();
  const [{ visao: visaoInicial, comecoSemana }] = usePrefsAgenda();
  const [visao, setVisao] = useState<VisaoAgenda>(visaoInicial);
  // vazio = acompanha: o dia segue o hoje, e o mês segue o dia selecionado
  const [diaEscolhido, setDiaEscolhido] = useState<Date | null>(null);
  const [mesEscolhido, setMesEscolhido] = useState<Date | null>(null);
  const diaSel = diaEscolhido ?? hoje;
  const mesVisivel = mesEscolhido ?? new Date(diaSel.getFullYear(), diaSel.getMonth(), 1);
  const [form, setForm] = useState<{ aberto: boolean; tarefa: Tarefa | null; dia: string }>({
    aberto: false,
    tarefa: null,
    dia: isoHoje,
  });
  const [paraApagar, setParaApagar] = useState<Tarefa | null>(null);
  const [detalhe, setDetalhe] = useState<Tarefa | null>(null);
  const [filtroAtraso, setFiltroAtraso] = useState<FiltroAtraso>("tudo");
  const [pagAtrasadas, setPagAtrasadas] = useState(1);
  const [pagProximas, setPagProximas] = useState(1);
  const [busca, setBusca] = useState("");
  const [pagBusca, setPagBusca] = useState(1);
  const [confirmarMover, setConfirmarMover] = useState(false);
  const buscaRef = useRef<HTMLInputElement>(null);

  const categorias = useCategorias();
  const catPorId = new Map(categorias.lista.map((c) => [c.id, c]));
  const catDe = (t: Tarefa) => (t.categoria_id === null ? null : (catPorId.get(t.categoria_id) ?? null));
  const [filtroCat, setFiltroCat] = useState<number | null>(null);
  // se a categoria filtrada for apagada, volta para "Todas"
  const filtroCatValido = filtroCat !== null && catPorId.has(filtroCat) ? filtroCat : null;
  const [gerenciarCats, setGerenciarCats] = useState(false);
  const filtrarCat = (id: number | null) => {
    setFiltroCat(id);
    setPagAtrasadas(1);
    setPagProximas(1);
  };

  // Repetições previstas: a grade do mês visível, e o dia selecionado quando ele está perto dela
  const inicioGrade = inicioDaSemana(mesVisivel, comecoSemana);
  const fimGrade = somarDias(inicioGrade, 41);
  const semanaSel = inicioDaSemana(diaSel, comecoSemana);
  const perto = semanaSel > somarDias(inicioGrade, -MAX_DIAS_LONGE) && semanaSel < somarDias(fimGrade, MAX_DIAS_LONGE);
  const repeticoes = usePrevistas(
    isoDia(perto && semanaSel < inicioGrade ? semanaSel : inicioGrade),
    isoDia(perto && somarDias(semanaSel, 6) > fimGrade ? somarDias(semanaSel, 6) : fimGrade),
    isoHoje,
  );
  // uma previsão que acabou de entrar na agenda não aparece duas vezes
  const foraDaAgenda = (p: Tarefa) => !agenda.tarefas.some((t) => mesmaOcorrencia(t, p));
  // O filtro de categoria vale para o calendário e as listas; a busca procura em tudo.
  const noFiltro = (t: Tarefa) => filtroCatValido === null || t.categoria_id === filtroCatValido;
  const previstasTodas = repeticoes.previstas.filter(foraDaAgenda);
  const previstas = agruparPorDia(previstasTodas.filter(noFiltro));

  // as listas e a busca não dependem do mês aberto no calendário
  const em30 = somarDias(hoje, 30);
  const repeticoesEm30 = usePrevistas(isoHoje, isoDia(em30), isoHoje);
  const previstasEm30 = repeticoesEm30.previstas.filter(foraDaAgenda);
  const tarefasBase = agenda.tarefas.filter(noFiltro);
  const porDia = agruparPorDia(tarefasBase);

  const acharPrevista = (id: number) =>
    previstasTodas.find((t) => t.id === id) ?? previstasEm30.find((t) => t.id === id);

  // lê da lista atual para o card refletir "concluir" e "reagendar" sem precisar reabrir
  const achar = (alvo: Tarefa | null) =>
    alvo &&
    (agenda.tarefas.find((t) => t.id === alvo.id) ??
      agenda.tarefas.find((t) => mesmaOcorrencia(t, alvo)) ??
      acharPrevista(alvo.id) ??
      null);
  const detalheAtual = achar(detalhe);

  const abrirNovo = (dia = diaSel) => setForm({ aberto: true, tarefa: null, dia: isoDia(dia) });
  const editar = (t: Tarefa) => setForm({ aberto: true, tarefa: t, dia: t.data_tarefa.slice(0, 10) });
  const fecharForm = () => setForm((f) => ({ ...f, aberto: false, tarefa: null }));

  const selecionar = (d: Date) => {
    setDiaEscolhido(mesmoDia(d, hoje) ? null : d);
    setMesEscolhido(null);
  };

  const criarNoDia = (d: Date) => {
    selecionar(d);
    abrirNovo(d);
  };

  const irParaHoje = () => selecionar(hoje);

  const navegar = (delta: number) => {
    if (visao === "mes") setMesEscolhido(new Date(mesVisivel.getFullYear(), mesVisivel.getMonth() + delta, 1));
    else selecionar(somarDias(diaSel, 7 * delta));
  };

  const mudarVisao = (v: VisaoAgenda) => {
    setVisao(v);
    if (v === "mes") setMesEscolhido(null);
  };

  const soltarNoDia = (id: number, dia: string) => {
    const t = agenda.tarefas.find((x) => x.id === id) ?? acharPrevista(id);
    if (t) agenda.mover(t, dia);
  };

  // Dia selecionado
  const tarefasDoDia = porDia.get(isoDia(diaSel)) ?? [];
  const feitasDoDia = tarefasDoDia.filter((t) => t.concluida).length;

  const previstasDoDia = previstas.get(isoDia(diaSel)) ?? [];
  const itensDoDia = [...tarefasDoDia, ...previstasDoDia].sort(naOrdemDoDia);

  const nomeFiltro = filtroCatValido === null ? null : (catPorId.get(filtroCatValido)?.nome ?? null);
  const deOutras =
    [...agenda.tarefas, ...previstasTodas].filter((t) => t.data_tarefa.slice(0, 10) === isoDia(diaSel)).length -
    itensDoDia.length;
  const textoDiaVazio =
    deOutras === 0
      ? "Nada marcado para este dia."
      : deOutras === 1
        ? "Há 1 compromisso fora desse filtro."
        : `Há ${deOutras} compromissos fora desse filtro.`;

  const semRepeticoes = !!(repeticoes.erro || repeticoesEm30.erro);
  const semCategorias = !!categorias.erro;
  const faltando =
    semRepeticoes && semCategorias
      ? "as repetições nem as categorias"
      : semRepeticoes
        ? "as repetições"
        : semCategorias
          ? "as categorias"
          : null;
  const tentarDeNovo = () => {
    if (agenda.erro) agenda.recarregar();
    if (repeticoes.erro) repeticoes.recarregar();
    if (repeticoesEm30.erro) repeticoesEm30.recarregar();
    if (semCategorias) categorias.recarregar();
  };

  // Atrasadas e próximas
  const pendentes = tarefasBase.filter((t) => !t.concluida);
  const atrasadas = pendentes
    .filter((t) => lerData(t.data_tarefa) < hoje)
    .sort(porDataEHorario);
  const prontasProximas = agenda.pronto && (repeticoesEm30.pronto || !!repeticoesEm30.erro);
  const proximas = [...pendentes, ...previstasEm30.filter(noFiltro)]
    .filter((t) => {
      const d = lerData(t.data_tarefa);
      return d > hoje && d <= em30;
    })
    .sort(porDataEHorario);

  const diasAtraso = filtroAtraso === "tudo" ? null : Number(filtroAtraso);
  const atrasadasFiltradas =
    diasAtraso === null
      ? atrasadas
      : atrasadas.filter((t) => lerData(t.data_tarefa) >= somarDias(hoje, -diasAtraso));
  const pagA = fatiar(atrasadasFiltradas, pagAtrasadas, POR_PAGINA);
  const pagP = fatiar(emLinhas(proximas), pagProximas, POR_PAGINA);

  // Busca (ignora maiúsculas e acentos, procura no título e nos detalhes): de hoje em diante, depois o que passou
  const termo = normalizarBusca(busca.trim());
  const resultados = termo
    ? [...agenda.tarefas, ...previstasEm30]
        .filter((t) => normalizarBusca(`${t.titulo} ${t.descricao ?? ""}`).includes(termo))
        .sort((a, b) => {
          const passou = [a, b].map((t) => t.data_tarefa.slice(0, 10) < isoHoje);
          if (passou[0] !== passou[1]) return passou[0] ? 1 : -1;
          return passou[0] ? porDataEHorario(b, a) : porDataEHorario(a, b);
        })
    : [];
  const pagB = fatiar(emLinhas(resultados), pagBusca, POR_PAGINA_BUSCA);

  // Atalhos de teclado. Sem lista de dependências: o efeito sempre enxerga o estado atual.
  useEffect(() => {
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const alvo = e.target as HTMLElement | null;
      if (alvo?.closest("input, textarea, select, [contenteditable='true']")) return;
      if (form.aberto || detalheAtual || paraApagar || confirmarMover || gerenciarCats) return;
      const k = e.key.toLowerCase();
      if (k === "n") {
        e.preventDefault();
        abrirNovo();
      } else if (k === "t") irParaHoje();
      else if (k === "m") mudarVisao("mes");
      else if (k === "s") mudarVisao("semana");
      else if (e.key === "ArrowLeft") navegar(-1);
      else if (e.key === "ArrowRight") navegar(1);
      else if (e.key === "/") {
        e.preventDefault();
        buscaRef.current?.focus();
      }
    };
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  });

  const itemProps = {
    aoAlternar: agenda.alternar,
    aoEditar: editar,
    aoApagar: setParaApagar,
    aoVerDetalhes: setDetalhe,
    arrastavel: true,
  };

  const linhaComData = ({ tarefa: t, mais, ate }: LinhaDaLista) =>
    ehPrevista(t) ? (
      <PrevistaComData key={t.id} tarefa={t} aoAbrir={setDetalhe} mais={mais} ate={ate} categoria={catDe(t)} />
    ) : (
      <TarefaItem key={`${isoHoje}-${t.id}`} tarefa={t} mostrarData {...itemProps} categoria={catDe(t)} />
    );

  return (
    <>
      <CabecalhoPagina
        titulo="Agenda"
        subtitulo="Seus compromissos, dia a dia."
        acoes={
          <>
            <div className="relative min-w-0 flex-1 sm:w-60 sm:flex-none">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-3" />
              <input
                ref={buscaRef}
                className="field !py-2 !pl-9 !pr-9 text-sm min-h-11 md:min-h-0"
                placeholder="Buscar"
                aria-label="Buscar compromissos"
                value={busca}
                onChange={(e) => {
                  setBusca(e.target.value);
                  setPagBusca(1);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    setBusca("");
                    e.currentTarget.blur();
                  }
                }}
              />
              {busca && (
                <button
                  type="button"
                  onClick={() => setBusca("")}
                  aria-label="Limpar busca"
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-ink-3 hover:text-ink"
                >
                  <X size={14} />
                </button>
              )}
            </div>
            <Link
              to="/habitos"
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-[10px] border border-line bg-surface px-4 py-2.5 font-semibold text-ink transition-colors hover:bg-surface-2 max-sm:w-11 max-sm:px-0 mouse:min-h-0"
            >
              <CheckCheck size={18} />
              <span className="max-sm:sr-only">Hábitos</span>
            </Link>
            <Botao onClick={() => abrirNovo()}>
              <Plus size={18} />
              <span>
                Novo<span className="max-sm:sr-only"> compromisso</span>
              </span>
            </Botao>
          </>
        }
      />

      {(agenda.erro || faltando) && (
        <div className="mb-6">
          <AvisoErro
            texto={agenda.erro ?? `Não consegui carregar ${faltando}. A Agenda pode estar incompleta.`}
            aoTentar={tentarDeNovo}
          />
        </div>
      )}

      {termo && (
        <Painel className="mb-6 p-5 sm:p-6">
          <h2 className="section-title">
            Resultados para "{busca.trim()}"{" "}
            <span className="ml-1 rounded-full bg-surface-2 px-2 py-0.5 text-xs font-semibold tabular align-middle text-ink-3">
              {resultados.length}
            </span>
          </h2>
          {resultados.length === 0 ? (
            <p className="text-sm text-ink-3 mt-3">Nenhum compromisso com esse texto.</p>
          ) : (
            <ul className="divide-y divide-line mt-2">{pagB.itens.map(linhaComData)}</ul>
          )}
          <Paginacao pagina={pagB.atual} total={pagB.total} aoMudar={setPagBusca} />
        </Painel>
      )}

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
        <Painel className="@container p-4 sm:p-5 min-w-0">
          <div className="mb-4 flex flex-wrap items-center gap-x-2 gap-y-3">
            <h2 className="mr-auto min-w-0 flex-1 font-display text-xl font-bold tracking-tight sm:text-2xl @min-[540px]:flex-none">
              {visao === "mes"
                ? `${capitalizar(MESES[mesVisivel.getMonth()])} ${mesVisivel.getFullYear()}`
                : tituloSemana(diaSel, hoje, comecoSemana)}
            </h2>
            <div className="flex items-center gap-1 @min-[540px]:order-last">
              <BotaoIcone rotulo={visao === "mes" ? "Mês anterior" : "Semana anterior"} onClick={() => navegar(-1)}>
                <ChevronLeft size={20} />
              </BotaoIcone>
              <BotaoIcone rotulo={visao === "mes" ? "Próximo mês" : "Próxima semana"} onClick={() => navegar(1)}>
                <ChevronRight size={20} />
              </BotaoIcone>
            </div>
            <div className="flex w-full items-center gap-2 @min-[540px]:w-auto">
              <Seletor
                rotulo="Visão do calendário"
                opcoes={VISOES_AGENDA}
                atual={visao}
                aoMudar={mudarVisao}
                cheia
                className="flex-1"
              />
              <Botao variante="fantasma" tamanho="sm" onClick={irParaHoje} className="min-h-11 md:min-h-0">
                Hoje
              </Botao>
            </div>
          </div>

          <div className="sem-barra -mx-4 mb-4 flex items-center gap-1.5 overflow-x-auto px-4 sm:-mx-5 sm:px-5 @min-[540px]:flex-wrap">
            {categorias.lista.length > 0 && (
              <div
                role="radiogroup"
                aria-label="Filtrar por categoria"
                className="flex shrink-0 items-center gap-1.5 @min-[540px]:shrink @min-[540px]:flex-wrap"
              >
                <button
                  type="button"
                  role="radio"
                  aria-checked={filtroCatValido === null}
                  onClick={() => filtrarCat(null)}
                  className={pilulaFiltro(filtroCatValido === null)}
                >
                  Todas
                </button>
                {categorias.lista.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    role="radio"
                    aria-checked={filtroCatValido === c.id}
                    onClick={() => filtrarCat(filtroCatValido === c.id ? null : c.id)}
                    className={pilulaFiltro(filtroCatValido === c.id)}
                  >
                    <span className="h-2 w-2 rounded-full" style={{ backgroundColor: CORES_CATEGORIA[c.cor].hex }} />
                    {c.nome}
                  </button>
                ))}
              </div>
            )}
            <button type="button" onClick={() => setGerenciarCats(true)} className={pilulaFiltro(false)}>
              <Tag size={13} /> {categorias.lista.length > 0 ? "Editar categorias" : "Criar categorias"}
            </button>
          </div>

          {visao === "mes" ? (
            <CalendarioMes
              mesVisivel={mesVisivel}
              diaSel={diaSel}
              hoje={hoje}
              porDia={porDia}
              aoSelecionar={selecionar}
              aoCriarNoDia={criarNoDia}
              aoAbrir={setDetalhe}
              aoSoltar={soltarNoDia}
              previstas={previstas}
              catPorId={catPorId}
              comecoSemana={comecoSemana}
            />
          ) : (
            <CalendarioSemana
              diaSel={diaSel}
              hoje={hoje}
              porDia={porDia}
              aoSelecionar={selecionar}
              aoCriarNoDia={criarNoDia}
              aoAbrir={setDetalhe}
              aoSoltar={soltarNoDia}
              previstas={previstas}
              catPorId={catPorId}
              comecoSemana={comecoSemana}
            />
          )}

          <p className="hidden lg:block text-xs leading-relaxed text-ink-3 mt-4">
            Arraste um compromisso para outro dia para reagendar. Dois cliques num dia criam um compromisso nele.
            <br />
            Atalhos: <Tecla>N</Tecla> novo · <Tecla>T</Tecla> hoje · <Tecla>M</Tecla>
            <Tecla>S</Tecla> mês ou semana · <Tecla>←</Tecla>
            <Tecla>→</Tecla> navegar · <Tecla>/</Tecla> buscar
          </p>
        </Painel>

        {/* Dia selecionado */}
        <Painel className="flex flex-col p-4 sm:p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-2xl font-bold tracking-tight">
                {diaSel.getDate()} de {MESES[diaSel.getMonth()]}
              </h2>
              <p className="text-sm text-ink-3">{capitalizar(DIA_SEMANA_LONGO.format(diaSel))}</p>
            </div>
            <BotaoIcone
              rotulo="Adicionar neste dia"
              onClick={() => abrirNovo()}
              className="bg-accent-soft !text-accent-text hover:!bg-accent hover:!text-accent-ink"
            >
              <Plus size={19} />
            </BotaoIcone>
          </div>

          {tarefasDoDia.length > 0 && (
            <div className="mt-4">
              <div className="mb-1.5 flex justify-between text-xs text-ink-3">
                <span>
                  {textoProgresso(feitasDoDia, tarefasDoDia.length)}
                </span>
                <span className="tabular">{Math.round((feitasDoDia / tarefasDoDia.length) * 100)}%</span>
              </div>
              <Progresso valor={(feitasDoDia / tarefasDoDia.length) * 100} cor="bg-good" />
            </div>
          )}

          <AdicaoRapida
            dataPadrao={diaSel}
            categoria={filtroCatValido === null ? null : catPorId.get(filtroCatValido)}
            aoAdicionar={(d) => agenda.salvar(d)}
          />

          {!agenda.pronto ? (
            <div className="mt-3">
              <MoldeLinhas quantas={3} parado={!!agenda.erro} />
            </div>
          ) : itensDoDia.length === 0 ? (
            <Vazio
              icone={<CalendarCheck2 size={28} />}
              titulo={nomeFiltro ? `Nada em ${nomeFiltro}` : "Dia livre"}
              texto={textoDiaVazio}
            />
          ) : (
            <ul className="divide-y divide-line mt-3">
              {itensDoDia.map((t) =>
                ehPrevista(t) ? (
                  <PrevistaItem key={t.id} tarefa={t} aoAbrir={setDetalhe} />
                ) : (
                  <TarefaItem key={`${isoHoje}-${t.id}`} tarefa={t} {...itemProps} categoria={catDe(t)} />
                ),
              )}
            </ul>
          )}

          {previstasDoDia.length > 0 && (
            <p className="mt-2 text-xs text-ink-3">
              Os tracejados são repetições previstas. Abra um deles para concluir, mover ou apagar só aquele dia.
            </p>
          )}
        </Painel>
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_320px] mt-5">
        <Painel id="atrasadas" className="p-5 sm:p-6 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="section-title">
              Atrasados{" "}
              <span
                className={`ml-1 rounded-full px-2 py-0.5 text-xs font-semibold tabular align-middle ${
                  atrasadas.length ? "bg-bad-soft text-bad" : "bg-surface-2 text-ink-3"
                }`}
              >
                {agenda.pronto ? atrasadasFiltradas.length : "–"}
              </span>
            </h2>
            {atrasadasFiltradas.length > 0 && (
              <Botao variante="secundario" tamanho="sm" onClick={() => setConfirmarMover(true)}>
                <CalendarClock size={15} /> Mover para hoje
              </Botao>
            )}
          </div>
          {atrasadas.length > 0 && (
            <div className="mt-3">
              <p className="text-xs font-medium text-ink-3 mb-1.5">Filtrar por atraso</p>
              <Seletor
                rotulo="Filtrar por atraso"
                opcoes={FILTROS_ATRASO}
                atual={filtroAtraso}
                aoMudar={(f) => {
                  setFiltroAtraso(f);
                  setPagAtrasadas(1);
                }}
              />
            </div>
          )}
          {!agenda.pronto ? (
            <MoldeLinhas quantas={3} parado={!!agenda.erro} />
          ) : atrasadas.length === 0 ? (
            <p className="text-sm text-ink-3 mt-3">
              {nomeFiltro ? `Nada atrasado em ${nomeFiltro}.` : "Nada atrasado. Bom trabalho."}
            </p>
          ) : atrasadasFiltradas.length === 0 ? (
            <p className="text-sm text-ink-3 mt-3">Nenhum compromisso atrasado nesse período.</p>
          ) : (
            <ul className="divide-y divide-line mt-2">
              {pagA.itens.map((t) => (
                <TarefaItem key={`${isoHoje}-${t.id}`} tarefa={t} mostrarData {...itemProps} categoria={catDe(t)} />
              ))}
            </ul>
          )}
          <Paginacao pagina={pagA.atual} total={pagA.total} aoMudar={setPagAtrasadas} />
        </Painel>

        <Painel className="p-5 sm:p-6">
          <h2 className="section-title">
            Próximos 30 dias{" "}
            <span className="ml-1 rounded-full bg-surface-2 px-2 py-0.5 text-xs font-semibold tabular align-middle text-ink-3">
              {prontasProximas ? proximas.length : "–"}
            </span>
          </h2>
          {!prontasProximas ? (
            <MoldeLinhas quantas={3} parado={!!agenda.erro} />
          ) : proximas.length === 0 ? (
            <p className="text-sm text-ink-3 mt-3">
              {nomeFiltro
                ? `Nada em ${nomeFiltro} nos próximos 30 dias.`
                : "Nada marcado nos próximos 30 dias."}
            </p>
          ) : (
            <ul className="divide-y divide-line mt-2">{pagP.itens.map(linhaComData)}</ul>
          )}
          <Paginacao pagina={pagP.atual} total={pagP.total} aoMudar={setPagProximas} />
        </Painel>
      </div>

      <TarefaForm
        aberto={form.aberto}
        tarefa={form.tarefa}
        dataPadrao={form.dia}
        categoriaPadrao={filtroCatValido}
        aoFechar={fecharForm}
        categorias={categorias.lista}
        aoCriarCategoria={categorias.criar}
        alterados={alteradosDepois(agenda.tarefas, form.tarefa)}
        aoSalvar={async (d, alcance) => {
          if (await agenda.salvar(d, form.tarefa, alcance)) fecharForm();
        }}
      />
      <TarefaDetalhes
        tarefa={detalheAtual}
        aoFechar={() => setDetalhe(null)}
        aoAlternar={agenda.alternar}
        aoEditar={(t) => {
          setDetalhe(null);
          editar(t);
        }}
        aoApagar={(t) => {
          setDetalhe(null);
          setParaApagar(t);
        }}
        aoMover={agenda.mover}
        categoria={detalheAtual ? catDe(detalheAtual) : null}
        aoDuplicar={(t) => {
          setDetalhe(null);
          agenda.duplicar(t);
        }}
      />
      <Modal
        aberto={confirmarMover}
        aoFechar={() => setConfirmarMover(false)}
        titulo="Mover para hoje?"
        largura="max-w-sm"
      >
        <p className="text-ink-2 mb-5">
          {atrasadasFiltradas.length === 1
            ? "1 compromisso atrasado vai para hoje."
            : `${atrasadasFiltradas.length} compromissos atrasados vão para hoje.`}
        </p>
        <div className="flex gap-2 justify-end">
          <Botao variante="secundario" onClick={() => setConfirmarMover(false)}>
            Cancelar
          </Botao>
          <Botao
            onClick={() => {
              agenda.moverVarias(atrasadasFiltradas, isoHoje);
              setConfirmarMover(false);
              setPagAtrasadas(1);
            }}
          >
            Mover
          </Botao>
        </div>
      </Modal>
      <GerenciarCategorias
        aberto={gerenciarCats}
        aoFechar={() => setGerenciarCats(false)}
        categorias={categorias.lista}
        aoCriar={categorias.criar}
        aoAtualizar={categorias.atualizar}
        aoApagar={async (c) => {
          const ok = await categorias.apagar(c);
          // o banco tirou a categoria dos compromissos; busca a lista de novo para refletir
          if (ok) await agenda.recarregar();
          return ok;
        }}
      />
      <ApagarCompromisso
        tarefa={paraApagar}
        alterados={alteradosDepois(agenda.tarefas, paraApagar)}
        aoCancelar={() => setParaApagar(null)}
        aoApagar={(t, alcance) => {
          agenda.apagar(t, alcance);
          setParaApagar(null);
        }}
      />
    </>
  );
}
