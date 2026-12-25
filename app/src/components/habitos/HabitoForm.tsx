import { useState } from "react";
import { DiasDaSemana } from "../DiasDaSemana";
import { SeletorCor } from "../TarefaForm";
import { Botao, Campo, Modal, RodapeModal } from "../ui";
import { MAX_NOME_HABITO, type DadosHabito } from "../../lib/habitos";
import type { CorCategoria, Habito } from "../../lib/types";

type Props = {
  habito: Habito | null;
  aoFechar: () => void;
  aoSalvar: (dados: DadosHabito) => Promise<boolean>;
};

export function HabitoForm({ aberto, ...props }: Props & { aberto: boolean }) {
  return (
    <Modal aberto={aberto} aoFechar={props.aoFechar} titulo={props.habito ? "Editar hábito" : "Novo hábito"}>
      <Formulario {...props} />
    </Modal>
  );
}

function Formulario({ habito, aoFechar, aoSalvar }: Props) {
  const [nome, setNome] = useState(habito?.nome ?? "");
  const [cor, setCor] = useState<CorCategoria>(habito?.cor ?? "verde");
  const [dias, setDias] = useState<number[]>(habito?.dias_semana ?? [0, 1, 2, 3, 4, 5, 6]);
  const [salvando, setSalvando] = useState(false);

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nome.trim() || dias.length === 0 || salvando) return;
    setSalvando(true);
    const salvou = await aoSalvar({ nome: nome.trim(), cor, dias_semana: dias });
    setSalvando(false);
    if (salvou) aoFechar();
  };

  return (
    <form onSubmit={enviar} className="space-y-4">
      <Campo rotulo="Nome">
        <input
          required
          className="field"
          maxLength={MAX_NOME_HABITO}
          value={nome}
          onChange={(e) => setNome(e.target.value)}
          placeholder="Ler antes de dormir"
        />
      </Campo>
      <DiasDaSemana valor={dias} aoMudar={setDias} />
      <div>
        <span className="block text-sm font-semibold text-ink-2">Cor</span>
        <SeletorCor valor={cor} aoMudar={setCor} />
      </div>
      <RodapeModal>
        <Botao type="button" variante="secundario" onClick={aoFechar}>
          Cancelar
        </Botao>
        <Botao type="submit" carregando={salvando} disabled={!nome.trim() || dias.length === 0}>
          {habito ? "Salvar alterações" : "Criar hábito"}
        </Botao>
      </RodapeModal>
    </form>
  );
}
