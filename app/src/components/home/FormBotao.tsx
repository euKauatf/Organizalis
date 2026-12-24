import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { Botao } from "../ui";
import { DESTINOS, ICONES_ATALHO, TONS_ATALHO, type Atalho, type IconeAtalho, type TomAtalho } from "../../lib/layout";
import { BlocoAtalho } from "./Blocos";
import { ICONES, TONS } from "./iconesAtalho";

export function FormBotao({
  inicial,
  acao,
  aoConcluir,
}: {
  inicial?: Atalho;
  acao: string;
  aoConcluir: (atalho: Atalho) => void;
}) {
  const [para, setPara] = useState(inicial?.para ?? DESTINOS[0].para);
  const destino = DESTINOS.find((d) => d.para === para);
  const padrao = destino?.nome ?? inicial?.rotulo ?? "";
  const [texto, setTexto] = useState(inicial && inicial.rotulo !== destino?.nome ? inicial.rotulo : "");
  const [icone, setIcone] = useState<IconeAtalho>(inicial?.icone ?? destino?.icone ?? "casa");
  const [tom, setTom] = useState<TomAtalho>(inicial?.tom ?? "accent");
  const atalho = { rotulo: texto.trim() || padrao, para, icone, tom };

  return (
    <div className="space-y-3">
      <div>
        <p className="mb-2 text-xs font-semibold text-ink-3">Para onde o botão leva</p>
        <div role="radiogroup" aria-label="Destino do botão" className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
          {DESTINOS.map((d) => {
            const I = ICONES[d.icone];
            const marcado = para === d.para;
            return (
              <button
                key={d.para}
                type="button"
                role="radio"
                aria-checked={marcado}
                onClick={() => {
                  setPara(d.para);
                  if (!destino || icone === destino.icone) setIcone(d.icone);
                }}
                className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 text-left text-sm font-medium transition-colors ${
                  marcado ? "border-accent bg-accent-soft text-accent-text" : "border-line text-ink-2 hover:bg-surface-2"
                }`}
              >
                <I size={15} strokeWidth={1.75} className="shrink-0" />
                <span className="truncate">{d.nome}</span>
              </button>
            );
          })}
        </div>
      </div>

      <details open={inicial !== undefined} className="group rounded-xl border border-line">
        <summary className="flex cursor-pointer list-none items-center justify-between px-3 py-2 text-sm font-semibold text-ink-2 [&::-webkit-details-marker]:hidden">
          Mudar nome, ícone ou cor
          <ChevronDown size={15} className="transition-transform group-open:rotate-180" />
        </summary>
        <div className="space-y-3 border-t border-line p-3">
          <input
            className="field !py-2 text-sm"
            value={texto}
            maxLength={40}
            onChange={(e) => setTexto(e.target.value)}
            placeholder={`Nome (padrão: ${padrao})`}
            aria-label="Nome do botão"
          />
          <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
            <div role="radiogroup" aria-label="Ícone do botão" className="grid grid-cols-7 gap-1">
              {ICONES_ATALHO.map((k) => {
                const I = ICONES[k];
                const ativo = icone === k;
                return (
                  <button
                    key={k}
                    type="button"
                    role="radio"
                    aria-checked={ativo}
                    aria-label={k}
                    onClick={() => setIcone(k)}
                    className={`grid h-7 w-7 place-items-center rounded-md border transition-colors ${
                      ativo ? "border-accent bg-accent-soft text-accent-text" : "border-transparent text-ink-3 hover:bg-surface-2"
                    }`}
                  >
                    <I size={15} strokeWidth={1.75} />
                  </button>
                );
              })}
            </div>
            <div role="radiogroup" aria-label="Cor do ícone" className="flex gap-1.5">
              {TONS_ATALHO.map((t) => (
                <button
                  key={t}
                  type="button"
                  role="radio"
                  aria-checked={tom === t}
                  aria-label={TONS[t].nome}
                  title={TONS[t].nome}
                  onClick={() => setTom(t)}
                  className={`grid h-6 w-6 place-items-center rounded-full border-2 transition-colors ${
                    tom === t ? "border-ink" : "border-transparent"
                  }`}
                >
                  <span className={`h-3 w-3 rounded-full bg-current ${TONS[t].texto}`} />
                </button>
              ))}
            </div>
          </div>
        </div>
      </details>

      <div className="flex items-center gap-3 rounded-xl bg-surface-2 p-3">
        <div className="pointer-events-none flex h-12 min-w-0 flex-1" aria-hidden>
          <BlocoAtalho atalho={atalho} />
        </div>
        <Botao tamanho="sm" onClick={() => aoConcluir(atalho)}>
          {acao}
        </Botao>
      </div>
    </div>
  );
}
