import { api, mensagemDeErro } from "./api";
import { useCarregar } from "./hooks";
import type { Tarefa } from "./types";
import type { DadosTarefa } from "../components/TarefaForm";
import { useToast } from "../components/ui/Toast";

export function useAgenda() {
  const toast = useToast();
  const { dados: tarefas, setDados, carregando, erro, recarregar } = useCarregar<Tarefa[]>(
    () => api<Tarefa[]>("/api/agenda"),
    [],
    [],
  );

  const alternar = async (t: Tarefa) => {
    setDados((l) => l.map((x) => (x.id === t.id ? { ...x, concluida: !x.concluida } : x)));
    try {
      await api(`/api/agenda/${t.id}`, { method: "PUT", body: { concluida: !t.concluida } });
    } catch (e) {
      setDados((l) => l.map((x) => (x.id === t.id ? { ...x, concluida: t.concluida } : x)));
      toast(mensagemDeErro(e), "erro");
    }
  };

  const salvar = async (dados: DadosTarefa, existente?: Tarefa | null) => {
    try {
      if (existente) {
        await api(`/api/agenda/${existente.id}`, { method: "PUT", body: { ...dados, concluida: existente.concluida } });
        toast("Compromisso atualizado.");
      } else {
        await api("/api/agenda", { method: "POST", body: dados });
        toast("Compromisso adicionado.");
      }
      await recarregar();
      return true;
    } catch (e) {
      toast(mensagemDeErro(e), "erro");
      return false;
    }
  };

  const apagar = async (t: Tarefa) => {
    try {
      await api(`/api/agenda/${t.id}`, { method: "DELETE" });
      setDados((l) => l.filter((x) => x.id !== t.id));
      toast("Compromisso apagado.");
    } catch (e) {
      toast(mensagemDeErro(e), "erro");
    }
  };

  return { tarefas, carregando, erro, recarregar, alternar, salvar, apagar };
}
