import { useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { Modal, Campo, Botao, Confirmar, RodapeModal } from "./ui";
import type { Categoria, CorCategoria, RepeticaoPedida, Tarefa } from "../lib/types";
import { CORES_CATEGORIA, type Alcance } from "../lib/agenda";
import { dataLonga, isoDia, lerData } from "../lib/format";
import {
  DIAS_UTEIS,
  modoDe,
  MODOS_REPETICAO,
  mudancaDaRepeticao,
  primeiroDia,
  repetir,
  trocarDia,
  type ModoRepeticao,
} from "../lib/repeticao";
import { PersonalizarRepeticao } from "./agenda/PersonalizarRepeticao";

export interface DadosTarefa {
  titulo: string;
  descricao: string;
  data_tarefa: string;
  /** "HH:MM"; null = dia inteiro. Fora do objeto = não mexe (na edição). */
  hora_inicio?: string | null;
  hora_fim?: string | null;
  repeticao?: RepeticaoPedida | null;
  categoria_id?: number | null;
}

type Props = {
  aberto: boolean;
  tarefa?: Tarefa | null;
  dataPadrao: string;
  categoriaPadrao?: number | null;
  aoFechar: () => void;
  aoSalvar: (dados: DadosTarefa, alcance: Alcance) => Promise<void>;
  /** Futuros da mesma série que foram mudados à parte. */
  alterados?: number;
  /** Sem a lista, o campo de categoria não aparece. */
  categorias?: Categoria[];
  aoCriarCategoria?: (nome: string, cor: CorCategoria) => Promise<Categoria | null>;
};

/** Modal para criar ou editar um compromisso. */
export function TarefaForm(props: Props) {
  const [mudou, setMudou] = useState(false);
  const [descartando, setDescartando] = useState(false);

  return (
    <>
      <Modal
        aberto={props.aberto}
        aoFechar={() => (mudou ? setDescartando(true) : props.aoFechar())}
        titulo={props.tarefa ? "Editar compromisso" : "Novo compromisso"}
        largura="max-w-lg"
      >
        {/* key: o formulário começa do zero a cada abertura, sem efeito para "resetar" o estado */}
        {props.aberto && (
          <Formulario key={props.tarefa?.id ?? `novo-${props.dataPadrao}`} {...props} aoMudar={setMudou} />
        )}
      </Modal>
      <Confirmar
        aberto={props.aberto && descartando}
        titulo={props.tarefa ? "Descartar as mudanças?" : "Descartar o compromisso?"}
        texto="O que você escreveu ainda não foi salvo."
        acao="Descartar"
        aoCancelar={() => setDescartando(false)}
        aoConfirmar={() => {
          setDescartando(false);
          props.aoFechar();
        }}
      />
    </>
  );
}

function Formulario({
  tarefa,
  dataPadrao,
  categoriaPadrao = null,
  aoFechar,
  aoSalvar,
  alterados = 0,
  categorias,
  aoCriarCategoria,
  aoMudar,
}: Props & { aoMudar: (mudou: boolean) => void }) {
  const [titulo, setTitulo] = useState(tarefa?.titulo ?? "");
  const [descricao, setDescricao] = useState(tarefa?.descricao ?? "");
  const [data, setData] = useState(tarefa ? tarefa.data_tarefa.slice(0, 10) : dataPadrao);
  const [diaInteiro, setDiaInteiro] = useState(!tarefa?.hora_inicio);
  const [inicio, setInicio] = useState(tarefa?.hora_inicio?.slice(0, 5) ?? "09:00");
  const [fim, setFim] = useState(tarefa?.hora_fim?.slice(0, 5) ?? "");
  const [modo, setModo] = useState<ModoRepeticao | "">(tarefa?.repeticao ? modoDe(tarefa.repeticao) : "");
  const [escolhida, setEscolhida] = useState<RepeticaoPedida | null>(tarefa?.repeticao ?? null);
  // o dia da semana que a data tinha quando a repetição foi escolhida
  const [diaBase, setDiaBase] = useState(() => lerData(tarefa?.serie_data ?? data).getDay());
  const [categoriaId, setCategoriaId] = useState<number | null>(tarefa ? tarefa.categoria_id : categoriaPadrao);
  const [salvando, setSalvando] = useState(false);
  const [perguntando, setPerguntando] = useState(false);

  const naSerie = !!tarefa?.repeticao && !tarefa.concluida;
  const diaDaData = data ? lerData(data).getDay() : diaBase;
  const repeticao = escolhida && {
    ...escolhida,
    dias_semana: trocarDia(escolhida.dias_semana, diaBase, diaDaData),
  };
  const mudanca = tarefa && data ? mudancaDaRepeticao(tarefa, data, repeticao) : "nada";
  const mudouRepeticao = naSerie && mudanca !== "nada";
  const primeira =
    repeticao && data && (!tarefa || mudanca === "outra") ? isoDia(primeiroDia(repeticao, lerData(data))) : data;
  const semDias = repeticao?.frequencia === "semanal" && repeticao.dias_semana.length === 0;
  const erroFim =
    repeticao?.fim && primeira && repeticao.fim < primeira ? "A repetição termina antes da primeira data." : null;

  const escolher = (r: RepeticaoPedida | null) => {
    setEscolhida(r);
    setDiaBase(diaDaData);
  };

  const mudarModo = (novo: ModoRepeticao | "") => {
    setModo(novo);
    if (novo === "") escolher(null);
    else if (novo === "personalizar") escolher(repeticao ?? repetir("semanal", [diaDaData]));
    else if (novo === "uteis") escolher(repetir("semanal", DIAS_UTEIS));
    else escolher(repetir(novo, novo === "semanal" ? [diaDaData] : []));
  };

  const horaAntes = tarefa?.hora_inicio?.slice(0, 5) ?? null;
  const mudou = tarefa
    ? titulo !== tarefa.titulo ||
      descricao !== (tarefa.descricao ?? "") ||
      data !== tarefa.data_tarefa.slice(0, 10) ||
      (diaInteiro ? null : inicio) !== horaAntes ||
      (!diaInteiro && fim !== (tarefa.hora_fim?.slice(0, 5) ?? "")) ||
      mudanca !== "nada" ||
      categoriaId !== tarefa.categoria_id
    : !!(titulo.trim() || descricao.trim());

  useEffect(() => {
    aoMudar(mudou);
    return () => aoMudar(false);
  }, [aoMudar, mudou]);

  const erroHorario = !diaInteiro && fim && inicio && fim <= inicio ? "O término precisa ser depois do início." : null;

  const gravar = async (alcance: Alcance) => {
    setSalvando(true);
    try {
      await aoSalvar(
        {
          titulo: titulo.trim(),
          descricao,
          data_tarefa: data,
          hora_inicio: diaInteiro ? null : inicio || null,
          hora_fim: diaInteiro || !inicio ? null : fim || null,
          repeticao,
          ...(categorias ? { categoria_id: categoriaId } : {}),
        },
        alcance,
      );
    } finally {
      setSalvando(false);
    }
  };

  const enviar = (e: React.FormEvent) => {
    e.preventDefault();
    if (!titulo.trim() || erroHorario || erroFim || semDias || salvando) return;
    if (naSerie && !mudouRepeticao) setPerguntando(true);
    else gravar(mudouRepeticao ? "proximos" : "este");
  };

  if (perguntando) {
    return (
      <div>
        <p className="text-ink-2">Este compromisso se repete. Onde a mudança vale?</p>
        {alterados > 0 && (
          <p className="mt-2 text-sm text-ink-3">
            {alterados === 1
              ? "1 dos próximos foi mudado à parte e continua como está."
              : `${alterados} dos próximos foram mudados à parte e continuam como estão.`}
          </p>
        )}
        <RodapeModal>
          <Botao type="button" variante="fantasma" disabled={salvando} onClick={() => setPerguntando(false)}>
            Voltar
          </Botao>
          <Botao type="button" variante="secundario" disabled={salvando} onClick={() => gravar("proximos")}>
            Este e os próximos
          </Botao>
          <Botao type="button" autoFocus disabled={salvando} onClick={() => gravar("este")}>
            Só este
          </Botao>
        </RodapeModal>
      </div>
    );
  }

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

      <div className={`grid gap-4 ${tarefa?.concluida ? "" : "sm:grid-cols-2"}`}>
        <Campo rotulo="Quando">
          <input required type="date" className="field" value={data} onChange={(e) => setData(e.target.value)} />
        </Campo>
        {!tarefa?.concluida && (
          <Campo rotulo="Repetir">
            <select
              className="field"
              value={modo}
              onChange={(e) => mudarModo(e.target.value as ModoRepeticao | "")}
            >
              <option value="">Não repete</option>
              {MODOS_REPETICAO.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.rotulo}
                </option>
              ))}
            </select>
          </Campo>
        )}
      </div>

      {!tarefa?.concluida && (repeticao || mudouRepeticao) && (
        <div className="space-y-2">
          {modo === "personalizar" && repeticao && (
            <PersonalizarRepeticao valor={repeticao} diaDaData={diaDaData} aoMudar={escolher} />
          )}
          {erroFim && <p className="text-sm text-bad">{erroFim}</p>}
          <p className="text-xs text-ink-3">
            {primeira !== data &&
              `${tarefa ? "Este passa para" : "O primeiro fica em"} ${dataLonga(lerData(primeira))}. `}
            {mudouRepeticao
              ? "A mudança vale para este e os próximos. Os já concluídos não mudam."
              : "Ao concluir, o próximo entra na agenda sozinho."}
          </p>
        </div>
      )}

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

      <RodapeModal>
        <Botao type="button" variante="secundario" onClick={aoFechar}>
          Cancelar
        </Botao>
        <Botao type="submit" carregando={salvando} disabled={!!erroHorario || !!erroFim || semDias}>
          {tarefa ? "Salvar alterações" : "Adicionar"}
        </Botao>
      </RodapeModal>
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
    `inline-flex items-center gap-1.5 rounded-full border px-3 py-1 max-md:min-h-10 text-sm font-medium transition-colors ${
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
