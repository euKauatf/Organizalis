import { useState } from "react";
import { Archive, Check, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { MenuAcoes } from "../anotacoes/MenuAcoes";
import type { PontoMenu } from "../anotacoes/acoesItem";
import { BotaoIcone } from "../ui";
import { CORES_CATEGORIA } from "../../lib/agenda";
import { DIAS_SEMANA_CURTO, dataLonga, lerData } from "../../lib/format";
import { contarDias, situacaoDoDia, textoDosDias } from "../../lib/habitos";
import type { Habito } from "../../lib/types";

const COLUNAS =
  "grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-1.5 @min-[600px]:grid-cols-[minmax(0,1fr)_repeat(7,2.5rem)_4rem_2.75rem]";

function rotuloDoDia(dia: string, hoje: string): string {
  return dia === hoje ? "Hoje" : DIAS_SEMANA_CURTO[lerData(dia).getDay()];
}

export function ListaHabitos({
  habitos,
  dias,
  aoMarcar,
  aoEditar,
  aoArquivar,
  aoApagar,
}: {
  habitos: Habito[];
  dias: string[];
  aoMarcar: (h: Habito, dia: string, feito: boolean) => void;
  aoEditar: (h: Habito) => void;
  aoArquivar: (h: Habito) => void;
  aoApagar: (h: Habito) => void;
}) {
  const [menu, setMenu] = useState<{ id: number; ponto: PontoMenu; origem: HTMLElement } | null>(null);
  const hoje = dias[dias.length - 1];
  const doMenu = menu && habitos.find((h) => h.id === menu.id);

  return (
    <div className="@container">
      <div aria-hidden="true" className={`${COLUNAS} pb-1 @max-[600px]:hidden`}>
        <span />
        {dias.map((dia) => (
          <span
            key={dia}
            className={`text-center text-xs ${dia === hoje ? "font-semibold text-ink" : "text-ink-3"}`}
          >
            {rotuloDoDia(dia, hoje)}
          </span>
        ))}
      </div>
      <ul className="divide-y divide-line">
        {habitos.map((h) => {
          const { feitos, total } = contarDias(h, dias);
          return (
            <li key={h.id} className={`${COLUNAS} gap-y-2 py-3`}>
              <div className="flex min-w-0 items-center gap-3">
                <span
                  aria-hidden="true"
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: CORES_CATEGORIA[h.cor].hex }}
                />
                <div className="min-w-0">
                  <p className="font-medium text-ink [overflow-wrap:anywhere]">{h.nome}</p>
                  <p className="text-xs text-ink-3">{textoDosDias(h.dias_semana)}</p>
                </div>
              </div>
              <div
                role="group"
                aria-label={`Últimos 7 dias de ${h.nome}`}
                className="order-last col-span-full grid grid-cols-7 gap-1.5 @min-[600px]:order-none @min-[600px]:contents"
              >
                {dias.map((dia) => (
                  <div key={dia} className="flex flex-col items-center gap-1">
                    <span
                      aria-hidden="true"
                      className={`text-micro @min-[600px]:hidden ${dia === hoje ? "font-semibold text-ink" : "text-ink-3"}`}
                    >
                      {rotuloDoDia(dia, hoje)}
                    </span>
                    <DiaDoHabito habito={h} dia={dia} hoje={hoje} aoMarcar={aoMarcar} />
                  </div>
                ))}
              </div>
              <span className="text-right text-sm text-ink-2 tabular whitespace-nowrap">
                {total > 0 && `${feitos} de ${total}`}
              </span>
              <BotaoIcone
                className="justify-self-end"
                rotulo={`Ações de ${h.nome}`}
                aria-haspopup="menu"
                aria-expanded={menu?.id === h.id}
                onClick={(e) => {
                  const origem = e.currentTarget;
                  const r = origem.getBoundingClientRect();
                  setMenu(
                    menu?.id === h.id
                      ? null
                      : { id: h.id, ponto: { x: r.right, y: r.bottom + 6, alinharFim: true }, origem },
                  );
                }}
              >
                <MoreHorizontal size={17} />
              </BotaoIcone>
            </li>
          );
        })}
      </ul>

      {menu && doMenu && (
        <MenuAcoes
          rotulo={`Ações de ${doMenu.nome}`}
          ponto={menu.ponto}
          origem={menu.origem}
          acoes={[
            { rotulo: "Editar", icone: <Pencil size={16} />, aoClicar: () => aoEditar(doMenu) },
            { rotulo: "Arquivar", icone: <Archive size={16} />, aoClicar: () => aoArquivar(doMenu) },
            { rotulo: "Apagar", icone: <Trash2 size={16} />, aoClicar: () => aoApagar(doMenu), perigo: true },
          ]}
          aoFechar={() => setMenu(null)}
        />
      )}
    </div>
  );
}

function DiaDoHabito({
  habito,
  dia,
  hoje,
  aoMarcar,
}: {
  habito: Habito;
  dia: string;
  hoje: string;
  aoMarcar: (h: Habito, dia: string, feito: boolean) => void;
}) {
  const situacao = situacaoDoDia(habito, dia);
  if (situacao === "fora") {
    return (
      <span aria-hidden="true" className="grid h-11 w-full place-items-center text-ink-3 @min-[600px]:h-10">
        –
      </span>
    );
  }
  const feito = situacao === "feito";
  const hex = CORES_CATEGORIA[habito.cor].hex;
  return (
    <button
      type="button"
      aria-pressed={feito}
      aria-label={`${habito.nome}, ${dia === hoje ? "hoje" : dataLonga(lerData(dia))}`}
      onClick={() => aoMarcar(habito, dia, !feito)}
      style={feito ? { borderColor: hex, backgroundColor: `${hex}33` } : undefined}
      className={`grid h-11 w-full place-items-center rounded-lg border text-ink transition-colors @min-[600px]:h-10 ${
        feito ? "" : dia === hoje ? "border-ink-3 hover:bg-surface-2" : "border-ink-3/40 hover:bg-surface-2"
      }`}
    >
      {feito && <Check size={17} strokeWidth={2.5} />}
    </button>
  );
}
