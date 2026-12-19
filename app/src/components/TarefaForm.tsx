import { useState } from "react";
import { Plus } from "lucide-react";
import { Modal, Campo, Botao } from "./ui";
import type { Categoria, CorCategoria, Recorrencia, Tarefa } from "../lib/types";
import { CORES_CATEGORIA, ROTULOS_RECORRENCIA } from "../lib/agenda";

export interface DadosTarefa {
  titulo: string;
  descricao: string;
  data_tarefa: string;
  /** "HH:MM"; null = dia inteiro. Fora do objeto = não mexe (na edição). */
  hora_inicio?: string | null;
  hora_fim?: string | null;
  recorrencia?: Recorrencia | null;
  categoria_id?: number | null;
}

type Props = {
  aberto: boolean;
  tarefa?: Tarefa | null;
  dataPadrao: string;
  aoFechar: () => void;
  aoSalvar: (dados: DadosTarefa) => Promise<void>;
  /** Sem a lista, o campo de categoria não aparece (ex.: na Home). */
  categorias?: Categoria[];
  aoCriarCategoria?: (nome: string, cor: CorCategoria) => Promise<Categoria | null>;
};

/** Modal para criar ou editar um compromisso. */
export function TarefaForm(props: Props) {
  return (
    <Modal
      aberto={props.aberto}
      aoFechar={props.aoFechar}
      titulo={props.tarefa ? "Editar compromisso" : "Novo compromisso"}
      largura="max-w-lg"
    >
      {/* key: o formulário começa do zero a cada abertura, sem efeito para "resetar" o estado */}
      {props.aberto && <Formulario key={props.tarefa?.id ?? `novo-${props.dataPadrao}`} {...props} />}
    </Modal>
  );
}

function Formulario({ tarefa, dataPadrao, aoFechar, aoSalvar, categorias, aoCriarCategoria }: Props) {
  const [titulo, setTitulo] = useState(tarefa?.titulo ?? "");
  const [descricao, setDescricao] = useState(tarefa?.descricao ?? "");
  const [data, setData] = useState(tarefa ? tarefa.data_tarefa.slice(0, 10) : dataPadrao);
  const [diaInteiro, setDiaInteiro] = useState(!tarefa?.hora_inicio);
  const [inicio, setInicio] = useState(tarefa?.hora_inicio?.slice(0, 5) ?? "09:00");
  const [fim, setFim] = useState(tarefa?.hora_fim?.slice(0, 5) ?? "");
  const [recorrencia, setRecorrencia] = useState<Recorrencia | "">(tarefa?.recorrencia ?? "");
  const [categoriaId, setCategoriaId] = useState<number | null>(tarefa?.categoria_id ?? null);
  const [salvando, setSalvando] = useState(false);

  const erroHorario = !diaInteiro && fim && inicio && fim <= inicio ? "O término precisa ser depois do início." : null;

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!titulo.trim() || erroHorario) return;
    setSalvando(true);
    try {
      await aoSalvar({
        titulo: titulo.trim(),
        descricao,
        data_tarefa: data,
        hora_inicio: diaInteiro ? null : inicio || null,
        hora_fim: diaInteiro || !inicio ? null : fim || null,
        recorrencia: recorrencia || null,
        ...(categorias ? { categoria_id: categoriaId } : {}),
      });
    } finally {
      setSalvando(false);
    }
  };

  return (
    <form onSubmit={enviar} className="space-y-4">
      <Campo rotulo="O que é">
        <input
          autoFocus
          required
          className="field"
          value={titulo}
          onChange={(e) => setTitulo(e.target.value)}
          placeholder="Entregar o trabalho de cálculo"
        />
      </Campo>

      <div className="grid gap-4 sm:grid-cols-2">
        <Campo rotulo="Quando">
          <input required type="date" className="field" value={data} onChange={(e) => setData(e.target.value)} />
        </Campo>
        <Campo rotulo="Repetir">
          <select
            className="field"
            value={recorrencia}
            onChange={(e) => setRecorrencia(e.target.value as Recorrencia | "")}
          >
            <option value="">Não repete</option>
            {(Object.keys(ROTULOS_RECORRENCIA) as Recorrencia[]).map((r) => (
              <option key={r} value={r}>
                {ROTULOS_RECORRENCIA[r]}
              </option>
            ))}
          </select>
        </Campo>
      </div>

      <div>
        <label className="inline-flex items-center gap-2 text-sm font-semibold text-ink-2 cursor-pointer">
          <input
            type="checkbox"
            className="h-4 w-4 accent-[var(--accent)]"
            checked={diaInteiro}
            onChange={(e) => setDiaInteiro(e.target.checked)}
          />
          Dia inteiro
        </label>
        {!diaInteiro && (
          <div className="mt-3 grid gap-4 grid-cols-2">
            <Campo rotulo="Início">
              <input type="time" required className="field" value={inicio} onChange={(e) => setInicio(e.target.value)} />
            </Campo>
            <Campo rotulo="Término (opcional)">
              <input type="time" className="field" value={fim} onChange={(e) => setFim(e.target.value)} />
            </Campo>
            {erroHorario && <p className="col-span-2 -mt-2 text-sm text-bad">{erroHorario}</p>}
          </div>
        )}
        {recorrencia && (
          <p className="mt-2 text-xs text-ink-3">
            Ao concluir, o próximo ({ROTULOS_RECORRENCIA[recorrencia].toLowerCase()}) é criado sozinho.
          </p>
        )}
      </div>

      {categorias && (
        <EscolherCategoria
          categorias={categorias}
          valor={categoriaId}
          aoMudar={setCategoriaId}
          aoCriar={aoCriarCategoria}
        />
      )}

      <Campo rotulo="Detalhes (opcional)">
        <textarea
          rows={3}
          className="field resize-y"
          value={descricao}
          onChange={(e) => setDescricao(e.target.value)}
          placeholder="Sala, o que levar…"
        />
      </Campo>

      <div className="flex justify-end gap-2 pt-2">
        <Botao type="button" variante="secundario" onClick={aoFechar}>
          Cancelar
        </Botao>
        <Botao type="submit" carregando={salvando} disabled={!!erroHorario}>
          {tarefa ? "Salvar alterações" : "Adicionar"}
        </Botao>
      </div>
    </form>
  );
}

function EscolherCategoria({
  categorias,
  valor,
  aoMudar,
  aoCriar,
}: {
  categorias: Categoria[];
  valor: number | null;
  aoMudar: (id: number | null) => void;
  aoCriar?: (nome: string, cor: CorCategoria) => Promise<Categoria | null>;
}) {
  const [criando, setCriando] = useState(false);
  const [nome, setNome] = useState("");
  const [cor, setCor] = useState<CorCategoria>("azul");

  const criar = async () => {
    if (!aoCriar || !nome.trim()) return;
    const nova = await aoCriar(nome.trim(), cor);
    if (nova) {
      aoMudar(nova.id);
      setCriando(false);
      setNome("");
    }
  };

  const pilula = (ativo: boolean) =>
    `inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm font-medium transition-colors ${
      ativo ? "border-accent bg-accent-soft text-ink" : "border-line text-ink-2 hover:bg-surface-2"
    }`;

  return (
    <div>
      <span className="block text-sm font-semibold text-ink-2 mb-1.5">Categoria</span>
      <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Categoria">
        <button type="button" role="radio" aria-checked={valor === null} className={pilula(valor === null)} onClick={() => aoMudar(null)}>
          Nenhuma
        </button>
        {categorias.map((c) => (
          <button
            key={c.id}
            type="button"
            role="radio"
            aria-checked={valor === c.id}
            className={pilula(valor === c.id)}
            onClick={() => aoMudar(c.id)}
          >
            <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: CORES_CATEGORIA[c.cor].hex }} />
            {c.nome}
          </button>
        ))}
        {aoCriar && !criando && (
          <button type="button" className={pilula(false)} onClick={() => setCriando(true)}>
            <Plus size={14} /> Nova
          </button>
        )}
      </div>

      {criando && (
        <div className="mt-2 rounded-xl border border-line p-3">
          <input
            autoFocus
            className="field !py-2 text-sm"
            placeholder="Nome (ex.: Trabalho, Faculdade)"
            maxLength={40}
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            onKeyDown={(e) => {
              // Enter aqui cria a categoria em vez de enviar o compromisso
              if (e.key === "Enter") {
                e.preventDefault();
                criar();
              }
            }}
          />
          <SeletorCor valor={cor} aoMudar={setCor} />
          <div className="mt-3 flex justify-end gap-2">
            <Botao type="button" variante="fantasma" tamanho="sm" onClick={() => setCriando(false)}>
              Cancelar
            </Botao>
            <Botao type="button" tamanho="sm" onClick={criar} disabled={!nome.trim()}>
              Criar categoria
            </Botao>
          </div>
        </div>
      )}
    </div>
  );
}

export function SeletorCor({ valor, aoMudar }: { valor: CorCategoria; aoMudar: (c: CorCategoria) => void }) {
  return (
    <div className="mt-2 flex flex-wrap gap-1.5" role="radiogroup" aria-label="Cor">
      {(Object.keys(CORES_CATEGORIA) as CorCategoria[]).map((c) => (
        <button
          key={c}
          type="button"
          role="radio"
          aria-checked={valor === c}
          aria-label={CORES_CATEGORIA[c].rotulo}
          title={CORES_CATEGORIA[c].rotulo}
          onClick={() => aoMudar(c)}
          className={`h-7 w-7 rounded-full border-2 transition-transform ${
            valor === c ? "border-ink scale-110" : "border-transparent hover:scale-105"
          }`}
          style={{ backgroundColor: CORES_CATEGORIA[c].hex }}
        />
      ))}
    </div>
  );
}
