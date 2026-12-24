import { ChevronDown } from "lucide-react";
import { Abas } from "../ui";
import { ComMaisAbas } from "./ComMaisAbas";

interface AbaFinancas<T> {
  id: T;
  rotulo: string;
  curto?: string;
}

const NA_FRENTE = 2;

export function AbasFinancas<T extends string>({ abas, atual, aoMudar }: { abas: AbaFinancas<T>[]; atual: T; aoMudar: (id: T) => void }) {
  const frente = abas.slice(0, NA_FRENTE);
  const resto = abas.slice(NA_FRENTE);
  const doResto = resto.find((a) => a.id === atual);

  return (
    <>
      <div className="flex gap-2 sm:hidden">
        <div className="min-w-0 flex-1">
          <Abas<T> rotulo="Áreas de Finanças" atual={atual} aoMudar={aoMudar} abas={frente.map((a) => ({ id: a.id, rotulo: a.curto ?? a.rotulo }))} />
        </div>
        <div className="relative max-w-[42vw] shrink-0 rounded-xl bg-surface-2 p-1 has-[select:focus-visible]:outline-2 has-[select:focus-visible]:outline-offset-2 has-[select:focus-visible]:outline-accent">
          <span
            aria-hidden
            className={`flex min-h-10 items-center justify-center gap-1 rounded-lg px-3 text-sm font-semibold ${
              doResto ? "bg-segmento text-ink shadow-[0_1px_2px_rgb(0_0_0/0.08)]" : "text-ink-2"
            }`}
          >
            <span className="truncate">{doResto ? (doResto.curto ?? doResto.rotulo) : "Mais"}</span>
            <ChevronDown size={15} className="shrink-0" />
          </span>
          <select
            aria-label="Outras áreas de Finanças"
            className="absolute inset-0 h-full w-full cursor-pointer appearance-none bg-surface text-base text-ink opacity-0"
            value={doResto?.id ?? ""}
            onChange={(e) => {
              const nova = resto.find((a) => a.id === e.target.value);
              if (nova) aoMudar(nova.id);
            }}
          >
            {!doResto && (
              <option value="" disabled>
                Escolha uma área
              </option>
            )}
            {resto.map((a) => (
              <option key={a.id} value={a.id}>
                {a.rotulo}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="min-w-0 max-sm:hidden">
        <ComMaisAbas atual={atual}>
          <Abas<T> rotulo="Áreas de Finanças" atual={atual} aoMudar={aoMudar} abas={abas} />
        </ComMaisAbas>
      </div>
    </>
  );
}
