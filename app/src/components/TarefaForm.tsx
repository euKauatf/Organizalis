import { useEffect, useState } from "react";
import { Modal, Campo, Botao } from "./ui";
import type { Tarefa } from "../lib/types";

export interface DadosTarefa {
  titulo: string;
  descricao: string;
  data_tarefa: string;
}

export function TarefaForm({
  aberto,
  tarefa,
  dataPadrao,
  aoFechar,
  aoSalvar,
}: {
  aberto: boolean;
  tarefa?: Tarefa | null;
  dataPadrao: string;
  aoFechar: () => void;
  aoSalvar: (dados: DadosTarefa) => Promise<void>;
}) {
  const [dados, setDados] = useState<DadosTarefa>({ titulo: "", descricao: "", data_tarefa: dataPadrao });
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    if (!aberto) return;
    setDados(
      tarefa
        ? {
            titulo: tarefa.titulo,
            descricao: tarefa.descricao ?? "",
            data_tarefa: tarefa.data_tarefa.slice(0, 10),
          }
        : { titulo: "", descricao: "", data_tarefa: dataPadrao },
    );
  }, [aberto, tarefa, dataPadrao]);

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dados.titulo.trim()) return;
    setSalvando(true);
    try {
      await aoSalvar({ ...dados, titulo: dados.titulo.trim() });
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Modal aberto={aberto} aoFechar={aoFechar} titulo={tarefa ? "Editar compromisso" : "Novo compromisso"}>
      <form onSubmit={enviar} className="space-y-4">
        <Campo rotulo="O que é">
          <input
            autoFocus
            required
            className="field"
            value={dados.titulo}
            onChange={(e) => setDados({ ...dados, titulo: e.target.value })}
            placeholder="Entregar o trabalho de cálculo"
          />
        </Campo>
        <Campo rotulo="Quando">
          <input
            required
            type="date"
            className="field"
            value={dados.data_tarefa}
            onChange={(e) => setDados({ ...dados, data_tarefa: e.target.value })}
          />
        </Campo>
        <Campo rotulo="Detalhes (opcional)">
          <textarea
            rows={3}
            className="field resize-y"
            value={dados.descricao}
            onChange={(e) => setDados({ ...dados, descricao: e.target.value })}
            placeholder="Sala, horário, o que levar…"
          />
        </Campo>
        <div className="flex justify-end gap-2 pt-2">
          <Botao type="button" variante="secundario" onClick={aoFechar}>
            Cancelar
          </Botao>
          <Botao type="submit" carregando={salvando}>
            {tarefa ? "Salvar alterações" : "Adicionar"}
          </Botao>
        </div>
      </form>
    </Modal>
  );
}
