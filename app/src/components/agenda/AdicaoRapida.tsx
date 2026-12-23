import { useState } from "react";
import { CalendarDays, Plus } from "lucide-react";
import { Botao } from "../ui";
import type { DadosTarefa } from "../TarefaForm";
import { interpretarRapido } from "../../lib/agenda";
import { capitalizar, isoDia, MESES, relativo } from "../../lib/format";

/**
 * Campo de uma linha: "Dentista sexta", "Prova 15/01", "Pagar luz amanhã".
 * A data escrita no texto é reconhecida; sem data, vai para o dia selecionado.
 */
export function AdicaoRapida({
  dataPadrao,
  aoAdicionar,
  placeholder = 'Ex.: "Dentista sexta 14h"',
  ajuda,
}: {
  dataPadrao: Date;
  aoAdicionar: (dados: DadosTarefa) => Promise<boolean>;
  placeholder?: string;
  ajuda?: string;
}) {
  const [texto, setTexto] = useState("");
  const [salvando, setSalvando] = useState(false);

  const { titulo, data, hora } = interpretarRapido(texto);
  const destino = data ?? dataPadrao;

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!titulo || salvando) return;
    setSalvando(true);
    try {
      const ok = await aoAdicionar({ titulo, descricao: "", data_tarefa: isoDia(destino), hora_inicio: hora });
      if (ok) setTexto("");
    } finally {
      setSalvando(false);
    }
  };

  return (
    <form onSubmit={enviar} className="mt-4">
      <div className="flex gap-2">
        <input
          className="field min-h-11 !py-2 text-sm md:min-h-0"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          placeholder={placeholder}
          aria-label="Adicionar compromisso rápido"
          disabled={salvando}
        />
        <Botao type="submit" tamanho="sm" carregando={salvando} disabled={!titulo} aria-label="Adicionar" className="min-w-11 md:min-w-0">
          {!salvando && <Plus size={16} />}
        </Botao>
      </div>
      {ajuda && !texto.trim() && <p className="mt-1.5 text-xs text-ink-3">{ajuda}</p>}
      {texto.trim() && (
        <p className="mt-1.5 flex items-center gap-1.5 text-xs text-ink-3">
          <CalendarDays size={13} className="shrink-0" />
          <span>
            {data || hora ? "Entendi: " : "Vai para "}
            <strong className="font-semibold text-ink-2">
              {capitalizar(relativo(isoDia(destino)))}, {destino.getDate()} de {MESES[destino.getMonth()]}
              {hora ? ` às ${hora}` : ""}
            </strong>
          </span>
        </p>
      )}
    </form>
  );
}
