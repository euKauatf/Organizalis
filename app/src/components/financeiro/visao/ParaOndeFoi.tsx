import { useState } from "react";
import { Painel, Botao } from "../../ui";
import { dinheiro } from "../../../lib/format";
import { COR_NIVEL, hexDaCor, nivelOrcamento, type ResumoFinancas } from "../../../lib/financas";
import { SeloCategoria } from "../Pecas";

const VISIVEIS = 6;

export function ParaOndeFoi({ resumo, comOrcamento }: { resumo: ResumoFinancas; comOrcamento: boolean }) {
  const [todas, setTodas] = useState(false);
  const categorias = resumo.por_categoria;
  const maior = categorias[0]?.total ?? 0;
  const medeLimites = comOrcamento && categorias.some((g) => g.limite);
  const visiveis = todas || categorias.length <= VISIVEIS + 1 ? categorias : categorias.slice(0, VISIVEIS);
  const escondidas = categorias.length - VISIVEIS;

  return (
    <Painel className="p-4 sm:p-6 min-w-0 order-2 xl:order-none">
      <h2 className="section-title mb-4">Para onde foi</h2>
      {categorias.length === 0 ? (
        <p className="text-sm text-ink-3">Sem saídas neste mês.</p>
      ) : (
        <ul className="space-y-3.5">
          {visiveis.map((g) => {
            const limite = comOrcamento ? g.limite : null;
            const nivel = limite ? nivelOrcamento(g.total, limite) : null;
            const largura = limite ? Math.min(100, (g.total / limite) * 100) : maior ? (g.total / maior) * 100 : 0;
            const cor = nivel ? COR_NIVEL[nivel] : hexDaCor(g.cor);
            return (
              <li key={g.categoria_id ?? "sem"} className="flex items-center gap-3">
                <SeloCategoria cor={g.cor} icone={g.icone} tamanho={32} />
                <div className="flex-1 min-w-0">
                  <div className="flex justify-between text-sm gap-2">
                    <span className="font-medium truncate">{g.nome ?? "Sem categoria"}</span>
                    <span className={`tabular shrink-0 ${nivel === "estourou" ? "text-bad font-semibold" : "text-ink-2"}`}>
                      {dinheiro(g.total)}{" "}
                      <span className="text-ink-3 text-xs font-normal">
                        {limite ? `de ${dinheiro(limite)}` : `${resumo.saiu > 0 ? Math.round((g.total / resumo.saiu) * 100) : 0}%`}
                      </span>
                    </span>
                  </div>
                  {(limite || !medeLimites) && (
                    <div className="mt-1 h-1.5 rounded-full bg-surface-2 overflow-hidden">
                      <div className="h-full rounded-full" style={{ width: `${largura}%`, background: cor }} />
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {categorias.length > VISIVEIS + 1 && (
        <Botao variante="fantasma" tamanho="sm" className="mt-3 -ml-3" aria-expanded={todas} onClick={() => setTodas((t) => !t)}>
          {todas ? "Mostrar menos" : `Ver as outras ${escondidas}`}
        </Botao>
      )}
    </Painel>
  );
}
