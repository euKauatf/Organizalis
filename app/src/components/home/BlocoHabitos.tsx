import { Link } from "react-router-dom";
import { Check } from "lucide-react";
import { MoldeLinhas } from "../layout/Moldes";
import { CORES_CATEGORIA } from "../../lib/agenda";
import { isoDia } from "../../lib/format";
import { situacaoDoDia, useHabitos } from "../../lib/habitos";
import type { Habito } from "../../lib/types";
import { FalhaAoCarregar } from "./FalhaAoCarregar";

const LIGACAO =
  "inline-flex min-h-11 shrink-0 items-center text-sm font-semibold text-accent-text underline-offset-2 hover:underline mouse:min-h-0";

export function BlocoHabitos({ hoje }: { hoje: Date }) {
  const { habitos, pronto, erro, recarregar, marcar } = useHabitos(hoje);
  const dia = isoDia(hoje);
  const emUso = habitos.filter((h) => !h.arquivado);
  const deHoje = emUso.filter((h) => situacaoDoDia(h, dia) !== "fora");
  const feitos = deHoje.filter((h) => h.feitos.includes(dia)).length;

  return (
    <div className="@container flex min-h-0 flex-1 flex-col">
      <div className="mb-1 flex items-center justify-between gap-3">
        <h2 className="section-title">
          Hábitos{" "}
          {pronto && deHoje.length > 0 && (
            <span className="ml-2.5 font-sans text-sm font-normal tracking-normal text-ink-3 tabular">
              {feitos} de {deHoje.length} {deHoje.length === 1 ? "feito" : "feitos"}
            </span>
          )}
        </h2>
        {pronto && emUso.length > 0 && (
          <Link to="/habitos" className={LIGACAO}>
            Ver todos
          </Link>
        )}
      </div>

      {!pronto && erro ? (
        <FalhaAoCarregar texto="Não consegui carregar os hábitos agora." aoTentar={recarregar} />
      ) : !pronto ? (
        <MoldeLinhas quantas={3} />
      ) : deHoje.length > 0 ? (
        <ul className="anim-fade grid grid-cols-[minmax(0,1fr)] gap-x-6 @xl:grid-cols-2">
          {deHoje.map((h) => (
            <Linha key={h.id} habito={h} feito={h.feitos.includes(dia)} aoMarcar={(feito) => marcar(h, dia, feito)} />
          ))}
        </ul>
      ) : emUso.length > 0 ? (
        <p className="py-2 text-sm text-ink-3">Nenhum hábito para hoje.</p>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-x-3">
          <p className="py-2 text-sm text-ink-3">O que você quiser manter, como ler ou caminhar, aparece aqui.</p>
          <Link to="/habitos" className={LIGACAO}>
            Criar hábito
          </Link>
        </div>
      )}
    </div>
  );
}

function Linha({ habito, feito, aoMarcar }: { habito: Habito; feito: boolean; aoMarcar: (feito: boolean) => void }) {
  const hex = CORES_CATEGORIA[habito.cor].hex;
  return (
    <li className="min-w-0">
      <button
        type="button"
        role="checkbox"
        aria-checked={feito}
        onClick={() => aoMarcar(!feito)}
        className="-mx-2 flex min-h-11 w-[calc(100%+1rem)] items-center gap-3 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-surface-2"
      >
        <span
          aria-hidden="true"
          style={{ borderColor: hex, backgroundColor: feito ? `${hex}33` : undefined }}
          className="grid h-[22px] w-[22px] shrink-0 place-items-center rounded-full border-2 text-ink transition-colors"
        >
          <Check
            size={13}
            strokeWidth={3}
            className={`transition-[opacity,scale] duration-150 ${feito ? "" : "scale-50 opacity-0"}`}
          />
        </span>
        <span className={`min-w-0 font-medium [overflow-wrap:anywhere] ${feito ? "text-ink-3" : "text-ink"}`}>
          {habito.nome}
        </span>
      </button>
    </li>
  );
}
