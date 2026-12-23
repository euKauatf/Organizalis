import { useEffect, useState, type DragEvent } from "react";
import { api, ApiError, mensagemDeErro } from "./api";
import { useCarregar } from "./hooks";
import type { Categoria, CorCategoria, Recorrencia, Tarefa } from "./types";
import type { DadosTarefa } from "../components/TarefaForm";
import { useToast } from "../components/ui/Toast";
import { inicioDoDia, isoDia, lerData, relativo, somarDias } from "./format";

const EVENTO_AGENDA = "organizalis:agenda";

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

  const falhou = (e: unknown) => {
    toast(mensagemDeErro(e), "erro");
    if (e instanceof ApiError && e.status === 404) recarregar();
  };

  const alternar = async (t: Tarefa) => {
    setDados((l) => l.map((x) => (x.id === t.id ? { ...x, concluida: !x.concluida } : x)));
    try {
      const r = await api<{ proxima: string | null }>(`/api/agenda/${t.id}`, {
        method: "PUT",
        body: { concluida: !t.concluida },
      });
      // compromisso que se repete: o backend criou o próximo, então busca a lista de novo
      if (r?.proxima) {
        toast(`Próxima repetição: ${relativo(r.proxima)}.`);
        await recarregar();
      }
    } catch (e) {
      setDados((l) => l.map((x) => (x.id === t.id ? { ...x, concluida: t.concluida } : x)));
      falhou(e);
    }
  };

  const salvar = async (dados: DadosTarefa, existente?: Tarefa | null) => {
    try {
      if (existente) {
        await api(`/api/agenda/${existente.id}`, { method: "PUT", body: { ...dados, ...(existente.concluida && { concluida: true }) } });
        toast("Compromisso atualizado.");
      } else {
        await api("/api/agenda", { method: "POST", body: dados });
        toast("Compromisso adicionado.");
      }
      await recarregar();
      return true;
    } catch (e) {
      falhou(e);
      return false;
    }
  };

  const apagar = async (t: Tarefa) => {
    try {
      await api(`/api/agenda/${t.id}`, { method: "DELETE" });
      setDados((l) => l.filter((x) => x.id !== t.id));
      toast("Compromisso apagado.");
    } catch (e) {
      falhou(e);
    }
  };

  /** Muda só a data (arrastar no calendário, "mover para amanhã"). Otimista. */
  const mover = async (t: Tarefa, data: string) => {
    if (t.data_tarefa.slice(0, 10) === data) return;
    setDados((l) => l.map((x) => (x.id === t.id ? { ...x, data_tarefa: data } : x)));
    try {
      await api(`/api/agenda/${t.id}`, { method: "PUT", body: { data_tarefa: data } });
      toast(`Movido para ${relativo(data)}.`);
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
    toast(`${texto} para ${relativo(data)}.`, "sucesso", { rotulo: "Desfazer", aoClicar: desfazer });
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
          recorrencia: t.recorrencia,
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

/* ---------------- Horário e repetição ---------------- */

export const ROTULOS_RECORRENCIA: Record<Recorrencia, string> = {
  diaria: "Todo dia",
  semanal: "Toda semana",
  mensal: "Todo mês",
  anual: "Todo ano",
};

/** "14:30" ou "14:30–15:30"; null quando é dia inteiro. */
export function textoHorario(t: Pick<Tarefa, "hora_inicio" | "hora_fim">): string | null {
  if (!t.hora_inicio) return null;
  const ini = t.hora_inicio.slice(0, 5);
  return t.hora_fim ? `${ini}–${t.hora_fim.slice(0, 5)}` : ini;
}

export function porHorario(a: Tarefa, b: Tarefa): number {
  return (a.hora_inicio ?? "").localeCompare(b.hora_inicio ?? "") || a.id - b.id;
}

/** Mesma regra do backend (api/routers/agenda.py, _proxima_data). */
export function proximaData(d: Date, r: Recorrencia): Date {
  if (r === "diaria") return somarDias(d, 1);
  if (r === "semanal") return somarDias(d, 7);
  const ano = r === "anual" ? d.getFullYear() + 1 : d.getFullYear() + (d.getMonth() === 11 ? 1 : 0);
  const mes = r === "anual" ? d.getMonth() : (d.getMonth() + 1) % 12;
  const ultimo = new Date(ano, mes + 1, 0).getDate();
  return new Date(ano, mes, Math.min(d.getDate(), ultimo));
}

/**
 * Repetições que ainda não existem no banco, para mostrar "apagadas" no calendário.
 * Só o compromisso mais recente de cada série (recorrencia_gerada = false) é projetado.
 */
export function projetarRepeticoes(tarefas: Tarefa[], inicio: Date, fim: Date): Map<string, Tarefa[]> {
  const mapa = new Map<string, Tarefa[]>();
  for (const t of tarefas) {
    if (!t.recorrencia || t.recorrencia_gerada) continue;
    let d = lerData(t.data_tarefa);
    for (let i = 0; i < 400; i++) {
      d = proximaData(d, t.recorrencia);
      if (d > fim) break;
      if (d < inicio) continue;
      const k = isoDia(d);
      mapa.set(k, [...(mapa.get(k) ?? []), t]);
    }
  }
  return mapa;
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

const DIAS_SEMANA_RE = [
  "domingo",
  "segunda(?:-feira)?",
  "ter[cç]a(?:-feira)?",
  "quarta(?:-feira)?",
  "quinta(?:-feira)?",
  "sexta(?:-feira)?",
  "s[aá]bado",
];

// Preposição opcional antes da data: "Dentista NA sexta", "Prova EM 15/01"
const PREP = "(?:(?:em|no|na|nesta|neste|para|pra|at[eé])\\s+)?";

function achar(texto: string, padrao: string): RegExpMatchArray | null {
  // \b do JS não entende acentos ("amanhã"), então o limite é espaço, pontuação ou fim
  return texto.match(new RegExp(`(?:^|\\s)(${PREP}${padrao})(?=$|[\\s.,;!?])`, "i"));
}

function dataValida(a: number, m: number, d: number): Date | null {
  const dt = new Date(a, m, d);
  return dt.getFullYear() === a && dt.getMonth() === m && dt.getDate() === d ? dt : null;
}

/**
 * Lê uma data e um horário escritos no texto e devolve o título sem eles.
 * Datas: hoje, amanhã, depois de amanhã, dias da semana (sexta, próxima segunda),
 * próxima semana, em 3 dias, dia 25, 15/01 e 15/01/2027.
 * Horários: 14h, 14h30, 14:30, às 9h. `hora` vem como "HH:MM".
 */
export function interpretarRapido(
  texto: string,
  hoje = inicioDoDia(),
): { titulo: string; data: Date | null; hora: string | null } {
  const regras: { padrao: string; data: (m: RegExpMatchArray) => Date | null }[] = [
    { padrao: "depois\\s+de\\s+amanh[aã]", data: () => somarDias(hoje, 2) },
    { padrao: "amanh[aã]", data: () => somarDias(hoje, 1) },
    { padrao: "hoje", data: () => hoje },
    {
      padrao: "(?:dia\\s+)?(\\d{1,2})/(\\d{1,2})(?:/(\\d{2,4}))?",
      data: (m) => {
        const d = Number(m[2]);
        const mes = Number(m[3]) - 1;
        if (m[4]) {
          const a = Number(m[4]);
          return dataValida(a < 100 ? 2000 + a : a, mes, d);
        }
        const neste = dataValida(hoje.getFullYear(), mes, d);
        if (neste && neste >= hoje) return neste;
        return dataValida(hoje.getFullYear() + 1, mes, d);
      },
    },
    {
      padrao: "(?:daqui\\s+a\\s+|em\\s+)(\\d{1,3})\\s+dias?",
      data: (m) => somarDias(hoje, Number(m[2])),
    },
    {
      padrao: "pr[oó]xima\\s+semana",
      data: () => somarDias(hoje, ((1 - hoje.getDay() + 7) % 7) || 7),
    },
    {
      padrao: "dia\\s+(\\d{1,2})",
      data: (m) => {
        const d = Number(m[2]);
        const neste = dataValida(hoje.getFullYear(), hoje.getMonth(), d);
        if (neste && neste >= hoje) return neste;
        return dataValida(hoje.getFullYear(), hoje.getMonth() + 1, d);
      },
    },
    {
      padrao: `(pr[oó]xim[ao]\\s+)?(${DIAS_SEMANA_RE.join("|")})`,
      data: (m) => {
        const nome = (m[3] ?? "").toLowerCase();
        const alvo = DIAS_SEMANA_RE.findIndex((re) => new RegExp(`^${re}$`, "i").test(nome));
        if (alvo < 0) return null;
        let diff = (alvo - hoje.getDay() + 7) % 7;
        if (diff === 0 && m[2]) diff = 7;
        return somarDias(hoje, diff);
      },
    },
  ];

  let titulo = texto;
  let data: Date | null = null;
  for (const r of regras) {
    const m = achar(titulo, r.padrao);
    if (!m) continue;
    const d = r.data(m);
    if (!d) continue;
    data = d;
    titulo = titulo.replace(m[1], " ");
    break;
  }

  // Horário: "14h", "14h30", "14:30", "às 9h"
  let hora: string | null = null;
  const mh = achar(titulo, "(?:(?:[àa]s|a\\s+partir\\s+das)\\s+)?(\\d{1,2})(?::(\\d{2})|h(\\d{2})?)");
  if (mh) {
    const h = Number(mh[2]);
    const min = Number(mh[3] ?? mh[4] ?? 0);
    if (h < 24 && min < 60) {
      hora = `${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
      titulo = titulo.replace(mh[1], " ");
    }
  }

  return { titulo: titulo.replace(/\s+/g, " ").trim(), data, hora };
}
