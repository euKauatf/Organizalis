import { Link } from "react-router-dom";
import { Languages } from "lucide-react";
import { api } from "../../lib/api";
import { inicioDoDia, lerData } from "../../lib/format";
import { useCarregar } from "../../lib/hooks";
import type { Palavra } from "../../lib/types";

export function BlocoAlemao() {
  const vocab = useCarregar(() => api<Palavra[]>("/api/vocabulario"), [], [] as Palavra[]);
  const hoje = inicioDoDia();
  const paraRevisar = vocab.dados.filter((p) => !p.proxima_revisao || lerData(p.proxima_revisao) <= hoje).length;

  return (
    <Link to="/estudos/alemao" className="flex flex-1 items-center gap-3 rounded-xl p-1 transition-colors hover:bg-surface-2">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gold-soft text-gold">
        <Languages size={20} />
      </span>
      <div className="min-w-0">
        <p className="font-semibold">Alemão</p>
        <p className="text-sm text-ink-3">
          {vocab.carregando
            ? "…"
            : vocab.dados.length === 0
              ? "Comece seu banco de palavras"
              : paraRevisar > 0
                ? `${paraRevisar} ${paraRevisar === 1 ? "palavra pede" : "palavras pedem"} revisão`
                : `${vocab.dados.length} palavras, nada atrasado`}
        </p>
      </div>
    </Link>
  );
}
