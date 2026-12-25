import { api, ApiError, mensagemDeErro } from "./api";
import { DIAS_SEMANA_CURTO, isoDia, lerData, somarDias } from "./format";
import { useCarregar } from "./hooks";
import type { CorCategoria, Habito } from "./types";
import { useToast } from "../components/ui/Toast";

export const DIAS_VISTOS = 7;
export const MAX_NOME_HABITO = 80;

export interface DadosHabito {
  nome: string;
  cor: CorCategoria;
  dias_semana: number[];
}

/** "fora" é o dia em que o hábito não estava marcado, ou antes de ele começar. */
export type SituacaoDia = "feito" | "aberto" | "fora";

export function diasVistos(hoje: Date): string[] {
  return Array.from({ length: DIAS_VISTOS }, (_, i) => isoDia(somarDias(hoje, i - DIAS_VISTOS + 1)));
}

export function situacaoDoDia(h: Habito, dia: string): SituacaoDia {
  if (h.feitos.includes(dia)) return "feito";
  return dia >= h.inicio && h.dias_semana.includes(lerData(dia).getDay()) ? "aberto" : "fora";
}

export function contarDias(h: Habito, dias: string[]): { feitos: number; total: number } {
  const contam = dias.map((d) => situacaoDoDia(h, d)).filter((s) => s !== "fora");
  return { feitos: contam.filter((s) => s === "feito").length, total: contam.length };
}

export function textoDosDias(dias: number[]): string {
  const chave = [...dias].sort().join("");
  if (chave === "0123456") return "Todos os dias";
  if (chave === "12345") return "Dias úteis";
  if (chave === "06") return "Fins de semana";
  return dias.map((d) => DIAS_SEMANA_CURTO[d]).join(", ");
}

const filas = new Map<string, Promise<unknown>>();

/** Marcar e desmarcar rápido: o segundo pedido espera o primeiro, para o último sempre valer. */
function naVez<T>(chave: string, pedir: () => Promise<T>): Promise<T> {
  const pedido = (filas.get(chave) ?? Promise.resolve()).then(pedir, pedir);
  filas.set(chave, pedido);
  const sair = () => {
    if (filas.get(chave) === pedido) filas.delete(chave);
  };
  pedido.then(sair, sair);
  return pedido;
}

export function useHabitos(hoje: Date) {
  const toast = useToast();
  const dias = diasVistos(hoje);
  const de = dias[0];
  const ate = dias[dias.length - 1];
  const { dados: habitos, setDados, pronto, erro, recarregar } = useCarregar<Habito[]>(
    () => api<Habito[]>(`/api/habitos?de=${de}&ate=${ate}`),
    [de, ate],
    [],
    { aoVoltar: true },
  );

  const falhou = (e: unknown) => {
    toast(mensagemDeErro(e), "erro");
    if (e instanceof ApiError && e.status === 404) recarregar();
  };

  const trocar = (id: number, mudar: (h: Habito) => Habito) =>
    setDados((l) => l.map((h) => (h.id === id ? mudar(h) : h)));

  const marcar = async (h: Habito, dia: string, feito: boolean) => {
    const pintar = (sim: boolean) =>
      trocar(h.id, (x) => ({ ...x, feitos: [...x.feitos.filter((d) => d !== dia), ...(sim ? [dia] : [])] }));
    pintar(feito);
    try {
      await naVez(`${h.id} ${dia}`, () =>
        api(`/api/habitos/${h.id}/dias/${dia}`, { method: "PUT", body: { feito } }),
      );
    } catch (e) {
      pintar(!feito);
      falhou(e);
    }
  };

  const salvar = async (dados: DadosHabito, existente: Habito | null): Promise<boolean> => {
    try {
      if (existente) {
        await api(`/api/habitos/${existente.id}`, { method: "PUT", body: dados });
        trocar(existente.id, (h) => ({ ...h, ...dados }));
        toast("Hábito atualizado.");
      } else {
        const novo = await api<Habito>("/api/habitos", { method: "POST", body: { ...dados, inicio: ate } });
        setDados((l) => [...l.filter((h) => h.id !== novo.id), novo]);
        toast("Hábito criado.");
      }
      return true;
    } catch (e) {
      falhou(e);
      return false;
    }
  };

  const arquivar = async (h: Habito, arquivado: boolean) => {
    try {
      await api(`/api/habitos/${h.id}`, { method: "PUT", body: { arquivado } });
      trocar(h.id, (x) => ({ ...x, arquivado }));
      if (arquivado) toast("Hábito arquivado.", "sucesso", { rotulo: "Desfazer", aoClicar: () => arquivar(h, false) });
      else toast("Hábito de volta à lista.");
    } catch (e) {
      falhou(e);
    }
  };

  const apagar = async (h: Habito) => {
    try {
      await api(`/api/habitos/${h.id}`, { method: "DELETE" });
      setDados((l) => l.filter((x) => x.id !== h.id));
      toast("Hábito apagado.");
    } catch (e) {
      falhou(e);
    }
  };

  return { habitos, dias, pronto, erro, recarregar, marcar, salvar, arquivar, apagar };
}
