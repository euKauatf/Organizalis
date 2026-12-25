import { useState } from "react";
import { CalendarDays, Plus } from "lucide-react";
import { Botao } from "../ui";
import type { DadosTarefa } from "../TarefaForm";
import { interpretarRapido } from "../../lib/agenda";
import { capitalizar, isoDia, MESES, relativo } from "../../lib/format";
import { primeiroDia, textoRepeticao } from "../../lib/repeticao";
import type { Categoria } from "../../lib/types";

/**
 * Campo de uma linha: "Dentista sexta", "Prova 15/01 14h às 16h", "Academia toda segunda e quarta".
 * Data, horário e repetição escritos no texto são reconhecidos; sem data, vai para o dia selecionado.
 */
export function AdicaoRapida({
  dataPadrao,
  categoria,
  aoAdicionar,
  placeholder = 'Ex.: "Dentista sexta 14h"',
  ajuda,
}: {
  dataPadrao: Date;
  /** O compromisso já nasce nela (filtro ligado na Agenda). */
  categoria?: Categoria | null;
  aoAdicionar: (dados: DadosTarefa) => Promise<boolean>;
  placeholder?: string;
  ajuda?: string;
}) {
  const [texto, setTexto] = useState("");
  const [salvando, setSalvando] = useState(false);

  const { titulo, data, hora, horaFim, repeticao } = interpretarRapido(texto);
  const destino = data ?? (repeticao ? primeiroDia(repeticao, dataPadrao) : dataPadrao);

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!titulo || salvando) return;
    setSalvando(true);
    try {
      const ok = await aoAdicionar({
        titulo,
        descricao: "",
        data_tarefa: isoDia(destino),
        hora_inicio: hora,
        hora_fim: horaFim,
        repeticao,
        categoria_id: categoria?.id ?? null,
      });
      if (ok) setTexto("");
    } finally {
      setSalvando(false);
    }
  };

  return (
    <form onSubmit={enviar} className="mt-4">
      <div className="flex gap-2">
        <input
          className="field min-h-11 !py-2 text-sm mouse:min-h-0"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          placeholder={placeholder}
          aria-label="Adicionar compromisso rápido"
          disabled={salvando}
        />
        <Botao type="submit" tamanho="sm" carregando={salvando} disabled={!titulo} aria-label="Adicionar" className="min-w-11 mouse:min-w-0">
          {!salvando && <Plus size={16} />}
        </Botao>
      </div>
      {ajuda && !texto.trim() && <p className="mt-1.5 text-xs text-ink-3">{ajuda}</p>}
      {texto.trim() && (
        <p className="mt-1.5 flex items-center gap-1.5 text-xs text-ink-3">
          <CalendarDays size={13} className="shrink-0" />
          <span>
            {data || hora || repeticao ? "Entendi: " : "Vai para "}
            <strong className="font-semibold text-ink-2">
              {capitalizar(relativo(isoDia(destino)))}, {destino.getDate()} de {MESES[destino.getMonth()]}
              {hora ? (horaFim ? `, das ${hora} às ${horaFim}` : ` às ${hora}`) : ""}
              {repeticao ? `, ${textoRepeticao(repeticao).toLowerCase()}` : ""}
            </strong>
            {categoria ? ` em ${categoria.nome}` : ""}
          </span>
        </p>
      )}
    </form>
  );
}
