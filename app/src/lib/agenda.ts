import { useEffect, useState, type DragEvent } from "react";
import { api, ApiError, mensagemDeErro } from "./api";
import { useCarregar } from "./hooks";
import type { Categoria, CorCategoria, Frequencia, RepeticaoPedida, SeriePrevista, Tarefa } from "./types";
import type { DadosTarefa } from "../components/TarefaForm";
import { useToast } from "../components/ui/Toast";
import { dataCurta, inicioDoDia, isoDia, lerData, relativo, somarDias } from "./format";
import { DIAS_UTEIS, levaOsProximos, mudancaDaRepeticao, primeiroDia, quaseTodoDia, repetir } from "./repeticao";

const EVENTO_AGENDA = "organizalis:agenda";
const EVENTO_SERIES = "organizalis:series";

interface Avanco {
  proxima: string | null;
  perdidas: number;
  terminou: boolean;
}

function textoDoAvanco({ proxima, perdidas, terminou }: Avanco): string | null {
  if (!proxima && !terminou) return null;
  const puladas = perdidas === 0 ? "" : perdidas === 1 ? " 1 atrasada foi pulada." : ` ${perdidas} atrasadas foram puladas.`;
  return `${proxima ? `Próxima repetição: ${relativo(proxima)}` : "Era a última repetição"}.${puladas}`;
}

/** "hoje", "sexta-feira" ou, mais longe, "14 jan". */
function destino(data: string): string {
  const texto = relativo(data);
  return /^(em|há) /.test(texto) ? dataCurta(data) : texto;
}

function quando(data: string, hora?: string | null): string {
  const ano = lerData(data).getFullYear();
  const dia = destino(data);
  const outroAno = dia === dataCurta(data) && ano !== new Date().getFullYear();
  const texto = outroAno ? `${dia} ${ano}` : dia;
  return hora ? `${texto}, às ${hora.slice(0, 5)}` : texto;
}

/** Só este compromisso, ou ele e os próximos da série. */
export type Alcance = "este" | "proximos";

/** Previsões não existem no banco: o id é negativo e fixo para cada série e data. */
export function ehPrevista(t: Pick<Tarefa, "id">): boolean {
  return t.id < 0;
}

export function mesmaOcorrencia(a: Tarefa, b: Tarefa): boolean {
  return a.id === b.id || (a.serie_id !== null && a.serie_id === b.serie_id && a.serie_data === b.serie_data);
}

/** Quantos compromissos futuros da mesma série foram mudados à parte. */
export function alteradosDepois(tarefas: Tarefa[], t: Tarefa | null): number {
  if (!t?.serie_id || !t.serie_data) return 0;
  const depois = t.serie_data;
  return tarefas.filter((x) => x.serie_id === t.serie_id && x.alterada && (x.serie_data ?? "") > depois).length;
}

function deSeriePrevista(s: SeriePrevista): Tarefa[] {
  return s.datas.map((data) => ({
    id: -(s.serie_id * 1_000_000 + Math.round(lerData(data).getTime() / 86_400_000)),
    titulo: s.titulo,
    descricao: s.descricao,
    data_tarefa: data,
    concluida: false,
    hora_inicio: s.hora_inicio,
    hora_fim: s.hora_fim,
    categoria_id: s.categoria_id,
    serie_id: s.serie_id,
    serie_data: data,
    alterada: false,
    repeticao: s.repeticao,
  }));
}

/** Repetições entre `de` e `ate` que ainda não entraram na agenda. */
export function usePrevistas(de: string, ate: string, hoje: string) {
  const { dados, pronto, erro, recarregar } = useCarregar<SeriePrevista[]>(
    () => api<SeriePrevista[]>(`/api/agenda/previstas?de=${de}&ate=${ate}`),
    [de, ate, hoje],
    [],
    { aoVoltar: true },
  );
  useEffect(() => {
    window.addEventListener(EVENTO_SERIES, recarregar);
    return () => window.removeEventListener(EVENTO_SERIES, recarregar);
  }, [recarregar]);
  return { previstas: dados.flatMap(deSeriePrevista), pronto, erro, recarregar };
}

export interface LinhaDaLista {
  tarefa: Tarefa;
  /** Quantas repetições seguintes a linha representa, e a data da última. */
  mais: number;
  ate?: string;
}

/** O que se repete quase todo dia vira uma linha só, para não tomar a lista inteira. */
export function emLinhas(tarefas: Tarefa[]): LinhaDaLista[] {
  const juntas = new Map<number, LinhaDaLista>();
  const linhas: LinhaDaLista[] = [];
  for (const tarefa of tarefas) {
    const serie = ehPrevista(tarefa) && tarefa.repeticao && quaseTodoDia(tarefa.repeticao) ? tarefa.serie_id : null;
    const junta = serie === null ? undefined : juntas.get(serie);
    if (junta) {
      junta.mais++;
      junta.ate = tarefa.data_tarefa;
      continue;
    }
    const linha = { tarefa, mais: 0 };
    if (serie !== null) juntas.set(serie, linha);
    linhas.push(linha);
  }
  return linhas;
}

/** Só o que mudou no formulário, para "este e os próximos" não levar o que era só deste. */
function mudancas(d: DadosTarefa, t: Tarefa): Partial<DadosTarefa> {
  const hora = (h?: string | null) => h?.slice(0, 5) ?? null;
  const mudouHora = hora(d.hora_inicio) !== hora(t.hora_inicio) || hora(d.hora_fim) !== hora(t.hora_fim);
  const nova = d.repeticao ?? null;
  const mudanca = mudancaDaRepeticao(t, d.data_tarefa, nova);
  return {
    ...(d.titulo !== t.titulo && { titulo: d.titulo }),
    ...(d.descricao !== (t.descricao ?? "") && { descricao: d.descricao }),
    ...((mudanca === "outra" || d.data_tarefa !== t.data_tarefa.slice(0, 10)) && { data_tarefa: d.data_tarefa }),
    ...(mudouHora && { hora_inicio: d.hora_inicio, hora_fim: d.hora_fim }),
    ...(d.categoria_id !== undefined && d.categoria_id !== t.categoria_id && { categoria_id: d.categoria_id }),
    ...(mudanca === "outra" && { repeticao: nova }),
    ...(mudanca === "fim" && t.repeticao && { repeticao: { ...t.repeticao, fim: nova?.fim ?? null } }),
  };
}

export function useAgenda() {
  const toast = useToast();
  const { dados: tarefas, setDados, pronto, erro, recarregar } = useCarregar<Tarefa[]>(
    () => api<Tarefa[]>("/api/agenda"),
    [],
    [],
    { aoVoltar: true },
  );

  useEffect(() => {
    window.addEventListener(EVENTO_AGENDA, recarregar);
    return () => window.removeEventListener(EVENTO_AGENDA, recarregar);
  }, [recarregar]);

  const recarregarTudo = async () => {
    window.dispatchEvent(new Event(EVENTO_SERIES));
    await recarregar();
  };

  const falhou = (e: unknown) => {
    toast(mensagemDeErro(e), "erro");
    if (e instanceof ApiError && e.status === 404) recarregarTudo();
  };

  /** Uma previsão só pode ser mudada depois de entrar na agenda. */
  const firmar = async (t: Tarefa): Promise<Tarefa> =>
    ehPrevista(t)
      ? api<Tarefa>(`/api/agenda/series/${t.serie_id}/ocorrencias`, { method: "POST", body: { data: t.serie_data } })
      : t;

  const alternar = async (t: Tarefa) => {
    setDados((l) => l.map((x) => (x.id === t.id ? { ...x, concluida: !x.concluida } : x)));
    try {
      const { id } = await firmar(t);
      const r = await api<Avanco>(`/api/agenda/${id}`, { method: "PUT", body: { concluida: !t.concluida } });
      if (!t.serie_id) return;
      const aviso = textoDoAvanco(r);
      if (aviso) toast(aviso);
      await recarregarTudo();
    } catch (e) {
      setDados((l) => l.map((x) => (x.id === t.id ? { ...x, concluida: t.concluida } : x)));
      falhou(e);
    }
  };

  const salvar = async (dados: DadosTarefa, existente?: Tarefa | null, alcance: Alcance = "este") => {
    try {
      if (existente) {
        const { repeticao, ...resto } = dados;
        const corpo =
          alcance === "proximos"
            ? { ...mudancas(dados, existente), alcance }
            : existente.serie_id || !repeticao
              ? resto
              : dados;
        const { id } = await firmar(existente);
        await api(`/api/agenda/${id}`, { method: "PUT", body: corpo });
        toast(alcance === "proximos" ? "Este e os próximos foram atualizados." : "Compromisso atualizado.");
      } else {
        const { data_tarefa } = await api<{ data_tarefa: string }>("/api/agenda", { method: "POST", body: dados });
        toast(`Compromisso adicionado para ${quando(data_tarefa, dados.hora_inicio)}.`);
      }
      await recarregarTudo();
      return true;
    } catch (e) {
      falhou(e);
      return false;
    }
  };

  const apagar = async (t: Tarefa, alcance: Alcance = "este") => {
    try {
      const { id } = await firmar(t);
      const r = await api<Avanco>(`/api/agenda/${id}?alcance=${alcance}`, { method: "DELETE" });
      setDados((l) => l.filter((x) => x.id !== id));
      const aviso = textoDoAvanco(r);
      if (alcance === "proximos") toast("Este e os próximos foram apagados.");
      else toast(aviso ? `Compromisso apagado. ${aviso}` : "Compromisso apagado.");
      if (t.serie_id) await recarregarTudo();
    } catch (e) {
      falhou(e);
    }
  };

  const moverProximos = async (id: number, data: string) => {
    try {
      await api(`/api/agenda/${id}`, { method: "PUT", body: { data_tarefa: data, alcance: "proximos" } });
      toast("Os próximos também foram movidos.");
    } catch (e) {
      toast(mensagemDeErro(e), "erro");
    }
    window.dispatchEvent(new Event(EVENTO_SERIES));
    window.dispatchEvent(new Event(EVENTO_AGENDA));
  };

  /** Muda só a data deste (arrastar no calendário, "mover para amanhã"). Otimista. */
  const mover = async (t: Tarefa, data: string) => {
    if (t.data_tarefa.slice(0, 10) === data) return;
    setDados((l) => l.map((x) => (x.id === t.id ? { ...x, data_tarefa: data } : x)));
    try {
      const { id } = await firmar(t);
      await api(`/api/agenda/${id}`, { method: "PUT", body: { data_tarefa: data } });
      toast(
        `Movido para ${destino(data)}.`,
        "sucesso",
        levaOsProximos(t, data) ? { rotulo: "Mover os próximos também", aoClicar: () => moverProximos(id, data) } : undefined,
      );
      if (t.serie_id) await recarregarTudo();
    } catch (e) {
      setDados((l) => l.map((x) => (x.id === t.id ? { ...x, data_tarefa: t.data_tarefa } : x)));
      falhou(e);
    }
  };

  /** Move várias de uma vez (ex.: todas as atrasadas para hoje). */
  const moverVarias = async (lista: Tarefa[], data: string) => {
    const gravar = async (itens: Tarefa[], diaDe: (t: Tarefa) => string) => {
      const respostas = await Promise.allSettled(
        itens.map((t) => api(`/api/agenda/${t.id}`, { method: "PUT", body: { data_tarefa: diaDe(t) } })),
      );
      const falha = respostas.find((r) => r.status === "rejected");
      if (falha) toast(mensagemDeErro(falha.reason), "erro");
      return itens.filter((_, i) => respostas[i].status === "fulfilled");
    };

    const ids = new Set(lista.map((t) => t.id));
    setDados((l) => l.map((x) => (ids.has(x.id) ? { ...x, data_tarefa: data } : x)));
    const movidas = await gravar(lista, () => data);
    if (movidas.length < lista.length) await recarregar();
    if (movidas.length === 0) return;

    const desfazer = async () => {
      const antes = new Map(movidas.map((t) => [t.id, t.data_tarefa.slice(0, 10)]));
      try {
        const atuais = await api<Tarefa[]>("/api/agenda");
        await gravar(
          atuais.filter((t) => antes.has(t.id) && t.data_tarefa.slice(0, 10) === data),
          (t) => antes.get(t.id) ?? data,
        );
        window.dispatchEvent(new Event(EVENTO_AGENDA));
      } catch (e) {
        toast(mensagemDeErro(e), "erro");
      }
    };
    const texto = movidas.length === 1 ? "1 compromisso movido" : `${movidas.length} compromissos movidos`;
    toast(`${texto} para ${destino(data)}.`, "sucesso", { rotulo: "Desfazer", aoClicar: desfazer });
  };

  const duplicar = async (t: Tarefa) => {
    try {
      await api("/api/agenda", {
        method: "POST",
        body: {
          titulo: t.titulo,
          descricao: t.descricao ?? "",
          data_tarefa: t.data_tarefa.slice(0, 10),
          hora_inicio: t.hora_inicio,
          hora_fim: t.hora_fim,
          categoria_id: t.categoria_id,
        },
      });
      toast("Compromisso duplicado.");
      await recarregar();
    } catch (e) {
      toast(mensagemDeErro(e), "erro");
    }
  };

  return { tarefas, pronto, erro, recarregar, alternar, salvar, apagar, mover, moverVarias, duplicar };
}

/* ---------------- Categorias ---------------- */

/** Cores das categorias. Hex para funcionar igual no tema claro e no escuro. */
export const CORES_CATEGORIA: Record<CorCategoria, { rotulo: string; hex: string }> = {
  azul: { rotulo: "Azul", hex: "#3b82f6" },
  verde: { rotulo: "Verde", hex: "#22a06b" },
  roxo: { rotulo: "Roxo", hex: "#8b5cf6" },
  rosa: { rotulo: "Rosa", hex: "#ec4899" },
  laranja: { rotulo: "Laranja", hex: "#f97316" },
  amarelo: { rotulo: "Amarelo", hex: "#d4a106" },
  vermelho: { rotulo: "Vermelho", hex: "#ef4444" },
  cinza: { rotulo: "Cinza", hex: "#6b7280" },
};

export function useCategorias() {
  const toast = useToast();
  const { dados: lista, setDados, erro, recarregar } = useCarregar<Categoria[]>(
    () => api<Categoria[]>("/api/agenda/categorias"),
    [],
    [],
    { aoVoltar: true },
  );

  const criar = async (nome: string, cor: CorCategoria): Promise<Categoria | null> => {
    try {
      const nova = await api<Categoria>("/api/agenda/categorias", { method: "POST", body: { nome, cor } });
      setDados((l) => [...l, nova].sort((a, b) => a.nome.localeCompare(b.nome)));
      return nova;
    } catch (e) {
      toast(mensagemDeErro(e), "erro");
      return null;
    }
  };

  const atualizar = async (c: Categoria, mudancas: Partial<Pick<Categoria, "nome" | "cor">>) => {
    try {
      const nova = await api<Categoria>(`/api/agenda/categorias/${c.id}`, { method: "PUT", body: mudancas });
      setDados((l) => l.map((x) => (x.id === c.id ? nova : x)));
    } catch (e) {
      toast(mensagemDeErro(e), "erro");
    }
  };

  /** Os compromissos da categoria ficam sem categoria (o banco cuida disso). */
  const apagar = async (c: Categoria) => {
    try {
      await api(`/api/agenda/categorias/${c.id}`, { method: "DELETE" });
      setDados((l) => l.filter((x) => x.id !== c.id));
      toast(`Categoria "${c.nome}" apagada.`);
      return true;
    } catch (e) {
      toast(mensagemDeErro(e), "erro");
      return false;
    }
  };

  return { lista, erro, recarregar, criar, atualizar, apagar };
}

/* ---------------- Horário ---------------- */

/** "14:30" ou "14:30–15:30"; null quando é dia inteiro. */
export function textoHorario(t: Pick<Tarefa, "hora_inicio" | "hora_fim">): string | null {
  if (!t.hora_inicio) return null;
  const ini = t.hora_inicio.slice(0, 5);
  return t.hora_fim ? `${ini}–${t.hora_fim.slice(0, 5)}` : ini;
}

export function porHorario(a: Tarefa, b: Tarefa): number {
  return (a.hora_inicio ?? "").localeCompare(b.hora_inicio ?? "") || a.id - b.id;
}

export function porDataEHorario(a: Tarefa, b: Tarefa): number {
  return a.data_tarefa.localeCompare(b.data_tarefa) || porHorario(a, b);
}

/** Os concluídos por último, e o resto por horário, com as repetições previstas no meio. */
export function naOrdemDoDia(a: Tarefa, b: Tarefa): number {
  return (
    Number(a.concluida) - Number(b.concluida) ||
    (a.hora_inicio ?? "").localeCompare(b.hora_inicio ?? "") ||
    Number(ehPrevista(a)) - Number(ehPrevista(b)) ||
    a.id - b.id
  );
}

/* ---------------- Arrastar compromisso para outro dia ---------------- */

const TIPO_ARRASTE = "application/x-brain-tarefa";

export function iniciarArraste(e: DragEvent, t: Tarefa) {
  e.dataTransfer.setData(TIPO_ARRASTE, String(t.id));
  e.dataTransfer.effectAllowed = "move";
}

/** true se o que está sendo arrastado é um compromisso (e não um arquivo, texto etc.) */
export function temArraste(e: DragEvent): boolean {
  return Array.from(e.dataTransfer.types).includes(TIPO_ARRASTE);
}

export function idArrastado(e: DragEvent): number | null {
  const v = e.dataTransfer.getData(TIPO_ARRASTE);
  return v ? Number(v) : null;
}

/**
 * Faz um dia do calendário aceitar compromissos soltos nele.
 * `props(dia)` vai no elemento do dia; `alvo` é o dia que está com algo em cima (para destacar).
 */
export function useSoltarEmDia(aoSoltar: (id: number, dia: string) => void) {
  const [alvo, setAlvo] = useState<string | null>(null);
  const props = (dia: string) => ({
    onDragOver: (e: DragEvent) => {
      if (!temArraste(e)) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = "move";
      setAlvo(dia);
    },
    onDragLeave: (e: DragEvent) => {
      // sair para um filho do próprio dia não conta como sair
      if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
      setAlvo((a) => (a === dia ? null : a));
    },
    onDrop: (e: DragEvent) => {
      e.preventDefault();
      setAlvo(null);
      const id = idArrastado(e);
      if (id !== null) aoSoltar(id, dia);
    },
  });
  return { alvo, props };
}

/** Minúsculas e sem acento, para a busca achar "reuniao" em "Reunião". */
export function normalizarBusca(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

/* ---------------- Adição rápida: datas escritas em português ---------------- */

const DIAS_SEMANA_RE = ["domingo", "segunda", "ter[cç]a", "quarta", "quinta", "sexta", "s[aá]bado"];

const FIM = "(?=$|[\\s.,;!?])";

// "segunda via" e "quinta parcela" são ordem, não dia da semana
const NAO_ORDINAL = `(?!\\s+(?:via|parte|parcela|fase|etapa|chamada|dose|vez|edi[cç][aã]o|temporada|vers[aã]o|tentativa|rodada|op[cç][aã]o|gera[cç][aã]o|m[aã]o)${FIM})`;
const NAO_MEDIDA = "(?!\\s*(?:kg|g|l|ml|litros?|x[ií]caras?|colher(?:es)?|copos?|d[uú]zias?|pacotes?|horas?)(?![a-z]))";

const DIA_SEMANA = `(${DIAS_SEMANA_RE.join("|")})(?:-feira)?${NAO_ORDINAL}`;
const DIA_SEMANA_PLURAL = `(${DIAS_SEMANA_RE.join("|")})s?(?:-feiras?)?${NAO_ORDINAL}`;
const TODA = "tod[oa]s?\\s+(?:[oa]s\\s+)?";

const HORA = "(\\d{1,2})(?::(\\d{2})|h(\\d{2})?)";
const ATE = "\\s*(?:-|–|at[eé]\\s+[àa]s|at[eé]|[àa]s|a)\\s*";
const ATE_AS = "\\s*(?:at[eé]\\s+)?[àa]s\\s+";
const E_MEIA = "(\\s+e\\s+meia)?";
const HORAS = "(?:\\s+horas?)?";
const DA_TARDE = "\\s+da\\s+(manh[aã]|tarde|noite|madrugada)";
const PERIODO = `(?:${DA_TARDE})?`;

const MESES_RE = [
  "jan(?:eiro)?",
  "fev(?:ereiro)?",
  "mar(?:[cç]o)?",
  "abr(?:il)?",
  "maio?",
  "jun(?:ho)?",
  "jul(?:ho)?",
  "ago(?:sto)?",
  "set(?:embro)?",
  "out(?:ubro)?",
  "nov(?:embro)?",
  "dez(?:embro)?",
];
const DE_MES = `\\s+de\\s+(${MESES_RE.join("|")})`;
const DIA_DO_MES = "(\\d{1,2}|1[ºo°])";
const SEMANA_QUE_VEM = "(?:semana\\s+que\\s+vem|pr[oó]xima\\s+semana)";
const MES_QUE_VEM = "(?:m[eê]s\\s+que\\s+vem|pr[oó]ximo\\s+m[eê]s)";

// Preposição opcional antes da data: "Dentista NA sexta", "Prova EM 15/01"
const PREP = "(?:(?:em|no|na|nesta|neste|para|pra|at[eé])\\s+)?";

function achar(texto: string, padrao: string): RegExpMatchArray | null {
  // \b do JS não entende acentos ("amanhã"), então o limite é espaço, pontuação ou fim
  return texto.match(new RegExp(`(?:^|\\s)(${PREP}${padrao})${FIM}`, "i"));
}

function antesDe(texto: string, m: RegExpMatchArray): string {
  return texto.slice(0, (m.index ?? 0) + m[0].length - m[1].length).trimEnd();
}

function qual(padroes: string[], texto: string): number {
  return padroes.findIndex((re) => new RegExp(`^${re}$`, "i").test(texto));
}

function trocar(texto: string, m: RegExpMatchArray, por: string): string {
  const fim = (m.index ?? 0) + m[0].length;
  return `${texto.slice(0, fim - m[1].length)} ${por} ${texto.slice(fim)}`;
}

function dataValida(a: number, m: number, d: number): Date | null {
  const dt = new Date(a, m, d);
  return dt.getFullYear() === a && dt.getMonth() === m && dt.getDate() === d ? dt : null;
}

function horaValida(h: string, min = "0"): string | null {
  if (!h || Number(h) > 23 || Number(min) > 59) return null;
  return `${h.padStart(2, "0")}:${min.padStart(2, "0")}`;
}

/** O dia e mês pedidos, no ano escrito ou na próxima vez que eles caem. */
function proximaData(hoje: Date, dia: number, mes: number, ano?: string): Date | null {
  if (ano) return dataValida(Number(ano) < 100 ? 2000 + Number(ano) : Number(ano), mes, dia);
  const neste = dataValida(hoje.getFullYear(), mes, dia);
  return neste && neste >= hoje ? neste : dataValida(hoje.getFullYear() + 1, mes, dia);
}

/** "3 da tarde" é 15. "12 da noite" fica de fora, porque pode ser de hoje ou de amanhã. */
function horaDoPeriodo(h: string, periodo?: string): string {
  if (!periodo || !/^(tarde|noite)$/i.test(periodo)) return h;
  if (Number(h) === 12) return /noite/i.test(periodo) ? "" : h;
  return Number(h) < 12 ? String(Number(h) + 12) : h;
}

const NUMEROS = ["um", "dois", "tr[eê]s", "quatro", "cinco", "seis"];
const QUANTOS = `(\\d{1,2}|uma|duas|${NUMEROS.join("|")})`;

const DIA_DA_LISTA = `(?:${DIAS_SEMANA_RE.join("|")})s?(?:-feiras?)?${NAO_ORDINAL}`;
const LISTA_DE_DIAS = `${DIA_DA_LISTA}(?:(?:\\s*,\\s*(?:e\\s+)?|\\s+e\\s+)(?:${TODA})?${DIA_DA_LISTA})+`;

function lerDias(texto: string): number[] {
  return DIAS_SEMANA_RE.flatMap((re, dia) => (new RegExp(`(?:^|[\\s,])${re}`, "i").test(texto) ? [dia] : []));
}

function lerQuantos(texto: string | undefined): number {
  if (!texto || /^uma$/i.test(texto)) return 1;
  if (/^duas$/i.test(texto)) return 2;
  return Number(texto) || qual(NUMEROS, texto) + 1;
}

const aCada = (unidade: string) => `a\\s+cada\\s+(?:${QUANTOS}\\s+)?${unidade}`;

const REPETICOES: {
  padrao: string;
  repeticao: (m: RegExpMatchArray) => RepeticaoPedida;
  resto?: (m: RegExpMatchArray) => string;
}[] = [
  {
    padrao: `${aCada("semanas?")}(?:\\s*,?\\s+(?:(?:n[ao]s?|[àa]s)\\s+)?(${LISTA_DE_DIAS}))?`,
    repeticao: (m) => repetir("semanal", lerDias(m[3] ?? ""), lerQuantos(m[2])),
  },
  ...(
    [
      ["dias?", "diaria"],
      ["m[eê]s(?:es)?", "mensal"],
      ["anos?", "anual"],
    ] satisfies [string, Frequencia][]
  ).map(([unidade, frequencia]) => ({
    padrao: aCada(unidade),
    repeticao: (m: RegExpMatchArray) => repetir(frequencia, [], lerQuantos(m[2])),
  })),
  { padrao: "(?:todo\\s+dia\\s+[uú]til|todos\\s+os\\s+dias\\s+[uú]teis)", repeticao: () => repetir("semanal", DIAS_UTEIS) },
  { padrao: `${TODA}(${LISTA_DE_DIAS})`, repeticao: (m) => repetir("semanal", lerDias(m[2])) },
  { padrao: `${TODA}${DIA_SEMANA_PLURAL}`, repeticao: () => repetir("semanal"), resto: (m) => m[2] },
  { padrao: `todo\\s+((?:dia\\s+)?${DIA_DO_MES}${DE_MES})`, repeticao: () => repetir("anual"), resto: (m) => m[2] },
  {
    padrao: "todo\\s+(dia\\s+\\d{1,2})(?:\\s+do\\s+m[eê]s)?",
    repeticao: () => repetir("mensal"),
    resto: (m) => m[2],
  },
  { padrao: "(?:todo\\s+dia|todos\\s+os\\s+dias)(?!\\s+\\d{1,2}/)", repeticao: () => repetir("diaria") },
  { padrao: "(?:toda\\s+semana|todas\\s+as\\s+semanas)", repeticao: () => repetir("semanal") },
  { padrao: "(?:todo\\s+m[eê]s|todos\\s+os\\s+meses)", repeticao: () => repetir("mensal") },
  { padrao: "(?:todo\\s+ano|todos\\s+os\\s+anos)", repeticao: () => repetir("anual") },
];

const INTERVALOS = [
  `(?:(?:das|de|[àa]s)\\s+)?${HORA}${ATE}${HORA}${PERIODO}`,
  `das\\s+(\\d{1,2})()()${ATE}${HORA}${PERIODO}`,
  `(?:(?:das|de|[àa]s)\\s+)?${HORA}${ATE_AS}(\\d{1,2})()()${HORAS}${PERIODO}`,
  `(?:das|de)\\s+(\\d{1,2})()()${ATE_AS}(\\d{1,2})()()${HORAS}${PERIODO}`,
];

function lerIntervalo(m: RegExpMatchArray): { inicio: string; fim: string } | null {
  const fim = horaValida(horaDoPeriodo(m[5], m[8]), m[6] || m[7] || undefined);
  const escrito = horaValida(m[2], m[3] || m[4] || undefined);
  if (!fim || !escrito) return null;
  // "das 2 às 4 da tarde" é das 14 às 16, mas "das 10 às 3 da tarde" começa às 10
  const noPeriodo = horaValida(horaDoPeriodo(m[2], m[8]), m[3] || m[4] || undefined);
  return { inicio: noPeriodo && noPeriodo < fim ? noPeriodo : escrito, fim };
}

const HORARIOS: { padrao: string; hora: (m: RegExpMatchArray, antes: string) => string | null }[] = [
  {
    padrao: `(?:(?:[àa]s|a\\s+partir\\s+das)\\s+)?${HORA}${E_MEIA}${PERIODO}`,
    hora: (m) => horaValida(horaDoPeriodo(m[2], m[6]), m[3] ?? m[4] ?? (m[5] && "30")),
  },
  { padrao: `(?:ao\\s+meio[-\\s]dia|meio-dia)${E_MEIA}`, hora: (m) => (m[2] ? "12:30" : "12:00") },
  {
    padrao: `(?:[àa]s\\s+)?(\\d{1,2})${HORAS}${E_MEIA}${DA_TARDE}`,
    hora: (m) => horaValida(horaDoPeriodo(m[2], m[4]), m[3] && "30"),
  },
  { padrao: `às\\s+(\\d{1,2})${HORAS}${E_MEIA}`, hora: (m) => horaValida(m[2], m[3] && "30") },
  // sem o acento, "as 14 pessoas" não é horário
  { padrao: `as\\s+(\\d{1,2})(?:\\s+horas|(?=(?:\\s+e\\s+meia)?\\s*$))${E_MEIA}`, hora: (m) => horaValida(m[2], m[3] && "30") },
  // "estudar 2 horas" e "voo de 14 horas" são duração
  {
    padrao: "(1[3-9]|2[0-3])\\s+horas",
    hora: (m, antes) => (/^em\s/i.test(m[1]) || /(?:^|\s)(?:de|por|durante|cada)$/i.test(antes) ? null : horaValida(m[2])),
  },
];

const ENDERECO = /(?:^|\s)(?:rua|r\.|avenida|av\.?|pra[cç]a)$/i;

export interface TextoInterpretado {
  titulo: string;
  data: Date | null;
  hora: string | null;
  horaFim: string | null;
  repeticao: RepeticaoPedida | null;
}

/**
 * Lê data, horário e repetição escritos no texto e devolve o título sem eles.
 * Datas: hoje, amanhã, depois de amanhã, dias da semana (sexta, próxima segunda, sexta que vem),
 * semana que vem (segunda), mês que vem (dia 1), em 3 dias, dia 25, 15/01, 15/01/2027 e 15 de março.
 * Horários ("HH:MM"): 14h, 14h30, 14:30, às 9, 14 horas, 3 da tarde, meio-dia, 14h às 15h, das 14 às 16.
 * Repetições: todo dia, todo dia útil, toda segunda e quarta, todo dia 10, toda semana,
 * todo mês, todo ano, a cada 2 semanas. Com repetição, "até 30/06" é onde ela termina.
 */
export function interpretarRapido(texto: string, hoje = inicioDoDia()): TextoInterpretado {
  const proximaSegunda = somarDias(hoje, ((1 - hoje.getDay() + 7) % 7) || 7);
  const mesQueVem = new Date(hoje.getFullYear(), hoje.getMonth() + 1, 1);

  const regras: { padrao: string; data: (m: RegExpMatchArray) => Date | null }[] = [
    { padrao: "depois\\s+de\\s+amanh[aã]", data: () => somarDias(hoje, 2) },
    { padrao: "amanh[aã]", data: () => somarDias(hoje, 1) },
    { padrao: "hoje", data: () => hoje },
    {
      padrao: `(?:dia\\s+)?(\\d{1,2})/(\\d{1,2})(?:/(\\d{2,4}))?${NAO_MEDIDA}`,
      data: (m) => proximaData(hoje, Number(m[2]), Number(m[3]) - 1, m[4]),
    },
    {
      padrao: `(?:dia\\s+)?${DIA_DO_MES}${DE_MES}(?:\\s+(?:de\\s+)?(20\\d{2}))?`,
      data: (m) => proximaData(hoje, parseInt(m[2]), qual(MESES_RE, m[3]), m[4]),
    },
    {
      padrao: "(?:daqui\\s+a\\s+|em\\s+)(\\d{1,3})\\s+dias?(?!\\s+[uú]teis)",
      data: (m) => somarDias(hoje, Number(m[2])),
    },
    {
      padrao: `dia\\s+(\\d{1,2})\\s+(?:d[eo]\\s+)?${MES_QUE_VEM}`,
      data: (m) => {
        const ultimo = new Date(mesQueVem.getFullYear(), mesQueVem.getMonth() + 1, 0).getDate();
        return dataValida(mesQueVem.getFullYear(), mesQueVem.getMonth(), Math.min(Number(m[2]), ultimo));
      },
    },
    { padrao: MES_QUE_VEM, data: () => mesQueVem },
    {
      padrao: `${DIA_SEMANA}\\s+(?:[dn]?a\\s+)?${SEMANA_QUE_VEM}`,
      data: (m) => somarDias(proximaSegunda, (qual(DIAS_SEMANA_RE, m[2]) + 6) % 7),
    },
    { padrao: SEMANA_QUE_VEM, data: () => proximaSegunda },
    {
      padrao: `dia\\s+(\\d{1,2})(?!${DE_MES}${FIM})`,
      data: (m) => {
        const d = Number(m[2]);
        for (let i = 0; i < 12; i++) {
          const mes = new Date(hoje.getFullYear(), hoje.getMonth() + i, 1);
          const dia = dataValida(mes.getFullYear(), mes.getMonth(), d);
          if (dia && dia >= hoje) return dia;
        }
        return null;
      },
    },
    {
      padrao: `(pr[oó]xim[ao]\\s+)?${DIA_SEMANA}(\\s+que\\s+vem)?`,
      data: (m) => {
        const diff = (qual(DIAS_SEMANA_RE, m[3]) - hoje.getDay() + 7) % 7;
        return somarDias(hoje, diff === 0 && (m[2] || m[4]) ? 7 : diff);
      },
    },
  ];

  let titulo = texto;
  let repeticao: RepeticaoPedida | null = null;

  for (const r of REPETICOES) {
    const m = achar(titulo, r.padrao);
    const lida = m && r.repeticao(m);
    if (!m || !lida?.intervalo) continue;
    repeticao = lida;
    titulo = trocar(titulo, m, r.resto?.(m) ?? "");
    break;
  }

  const tirarData = (antes = ""): Date | null => {
    for (const r of regras) {
      const m = achar(titulo, antes + r.padrao);
      const lida = m && r.data(m);
      if (!m || !lida || ENDERECO.test(antesDe(titulo, m))) continue;
      titulo = trocar(titulo, m, "");
      return lida;
    }
    return null;
  };

  if (repeticao) {
    const fim = tirarData("at[eé]\\s+(?:o\\s+)?");
    if (fim) repeticao = { ...repeticao, fim: isoDia(fim) };
  }
  let data = tirarData();
  // "toda segunda e quarta" começa no primeiro desses dias; os dias úteis, a partir do dia aberto
  if (repeticao && (data || (repeticao.dias_semana.length > 0 && repeticao.dias_semana !== DIAS_UTEIS))) {
    data = primeiroDia(repeticao, data ?? hoje);
  }

  let hora: string | null = null;
  let horaFim: string | null = null;
  for (const padrao of INTERVALOS) {
    const m = achar(titulo, padrao);
    const lido = m && lerIntervalo(m);
    if (!m || !lido) continue;
    hora = lido.inicio;
    // "das 22h às 2h" passa da meia-noite: o término continua escrito no título
    if (lido.fim > lido.inicio) {
      horaFim = lido.fim;
      titulo = trocar(titulo, m, "");
    }
    break;
  }
  for (const h of hora ? [] : HORARIOS) {
    const m = achar(titulo, h.padrao);
    hora = m && h.hora(m, antesDe(titulo, m));
    if (!m || !hora) continue;
    titulo = trocar(titulo, m, "");
    break;
  }

  return { titulo: titulo.replace(/\s+/g, " ").trim(), data, hora, horaFim, repeticao };
}
