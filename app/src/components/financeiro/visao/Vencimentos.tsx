import { useState } from "react";
import { Repeat } from "lucide-react";
import { Painel, Botao } from "../../ui";
import { dataCurta, dinheiro, inicioDoDia, lerData, MESES, relativo } from "../../../lib/format";
import { agendado, detalheLancamento, ligadoAOutraArea, type Cartao, type CategoriaFin, type Conta, type Fatura, type Lancamento, type ResumoCartao, type ResumoFinancas } from "../../../lib/financas";

const VISIVEIS = 6;

interface Item {
  chave: string;
  data: string;
  nome: string;
  detalhe: string;
  valor: number;
  tipo: "sai" | "entra" | "neutro";
  repete: boolean;
  atrasado: boolean;
  acao: string;
  aoAgir: () => void;
}

export function Vencimentos({
  resumo,
  contas,
  categorias,
  cartoes,
  nomeMes,
  aoEditar,
  aoPagar,
  aoPagarFatura,
  aoVerFatura,
}: {
  resumo: ResumoFinancas;
  contas: Conta[];
  categorias: CategoriaFin[];
  cartoes: Cartao[];
  nomeMes: string;
  aoEditar: (l: Lancamento) => void;
  aoPagar: (l: Lancamento) => void;
  aoPagarFatura: (c: ResumoCartao, f: Fatura) => void;
  aoVerFatura: (c: ResumoCartao, f: Fatura) => void;
}) {
  const [todos, setTodos] = useState(false);
  const hoje = inicioDoDia();

  const itens: Item[] = [
    ...resumo.cartoes.flatMap((c) =>
      c.em_aberto.map((f): Item => {
        const aberta = f.status === "aberta";
        const soVer = aberta && cartoes.some((x) => x.id === c.id && !x.arquivado);
        return {
          chave: `fatura-${c.id}-${f.mes}`,
          data: f.vencimento,
          nome: `Fatura ${c.nome}`,
          detalhe: [
            aberta ? `Ainda aberta, fecha ${dataCurta(f.fechamento)}` : "Fatura fechada",
            f.previsto > 0.004 ? `inclui ${dinheiro(f.previsto)} previstos` : null,
          ]
            .filter(Boolean)
            .join(", "),
          valor: Math.max(0, f.restante) + f.previsto,
          tipo: "sai",
          repete: false,
          atrasado: f.status === "vencida",
          acao: soVer ? "Ver" : "Pagar",
          aoAgir: () => (soVer ? aoVerFatura(c, f) : aoPagarFatura(c, f)),
        };
      }),
    ),
    ...resumo.pendentes.map((l): Item => ({
      chave: `lancamento-${l.id}`,
      data: l.data.slice(0, 10),
      nome: l.descricao,
      detalhe: (agendado(l) ? "Agendado · " : "") + detalheLancamento(l, contas, categorias, cartoes),
      valor: l.valor,
      tipo: l.tipo === "entrada" ? "entra" : l.tipo === "saida" || l.tipo === "pagamento_fatura" ? "sai" : "neutro",
      repete: !!l.recorrente_id,
      atrasado: lerData(l.data) < hoje,
      acao: ligadoAOutraArea(l) ? "Ver" : l.tipo === "entrada" ? "Recebi" : l.tipo === "saida" ? "Paguei" : "Feito",
      aoAgir: () => (ligadoAOutraArea(l) ? aoEditar(l) : aoPagar(l)),
    })),
  ].sort((a, b) => a.data.localeCompare(b.data));

  const somar = (tipo: Item["tipo"]) => itens.filter((i) => i.tipo === tipo).reduce((s, i) => s + i.valor, 0);
  const aPagar = somar("sai");
  const aReceber = somar("entra");
  const visiveis = todos ? itens : itens.slice(0, VISIVEIS);

  return (
    <Painel className="p-4 sm:p-6 min-w-0 order-1 xl:order-none">
      <h2 className="section-title">Próximos vencimentos</h2>
      {itens.length === 0 ? (
        <p className="text-sm text-ink-3 mt-1">Nada a pagar nem a receber até o fim de {nomeMes}.</p>
      ) : (
        <>
          <p className="text-sm text-ink-2 mt-0.5 mb-2 tabular">
            {aPagar > 0.004 && (
              <>
                <span className="font-semibold text-ink">{dinheiro(aPagar)}</span> a pagar
              </>
            )}
            {aPagar > 0.004 && aReceber > 0.004 && " e "}
            {aReceber > 0.004 && (
              <>
                <span className="font-semibold text-good">{dinheiro(aReceber)}</span> a receber
              </>
            )}
          </p>
          <ul className="divide-y divide-line">
            {visiveis.map((i) => {
              const d = lerData(i.data);
              return (
                <li key={i.chave} className="flex items-center gap-3 py-3">
                  <p className={`w-9 shrink-0 text-center leading-tight ${i.atrasado ? "text-bad" : "text-ink"}`}>
                    <span className="block text-lg font-bold tabular">{d.getDate()}</span>
                    <span className="block text-xs">{MESES[d.getMonth()].slice(0, 3)}</span>
                  </p>
                  <div className="flex-1 min-w-0">
                    <p className="flex items-center gap-1.5 min-w-0">
                      <span className="font-medium truncate">{i.nome}</span>
                      {i.repete && <Repeat size={13} role="img" aria-label="Repete todo mês" className="shrink-0 text-ink-3" />}
                    </p>
                    <p className="text-xs text-ink-3 line-clamp-2">
                      <span className={i.atrasado ? "text-bad font-semibold" : "text-ink-2"}>
                        {i.atrasado ? `Atrasado, ${relativo(i.data)}` : relativo(i.data)}
                      </span>
                      {i.detalhe && ` · ${i.detalhe}`}
                    </p>
                  </div>
                  <div className="shrink-0 flex flex-col items-end gap-1.5 sm:flex-row sm:items-center sm:gap-3">
                    <span className={`tabular font-semibold whitespace-nowrap ${i.tipo === "entra" ? "text-good" : i.tipo === "neutro" ? "text-ink-2" : ""}`}>
                      {i.tipo === "entra" ? "+ " : i.tipo === "sai" ? "− " : ""}
                      {dinheiro(i.valor)}
                    </span>
                    <Botao
                      variante="secundario"
                      tamanho="sm"
                      className="sm:w-[76px]"
                      aria-label={`${i.acao}: ${i.nome}`}
                      onClick={i.aoAgir}
                    >
                      {i.acao}
                    </Botao>
                  </div>
                </li>
              );
            })}
          </ul>
          {itens.length > VISIVEIS && (
            <Botao variante="fantasma" tamanho="sm" className="mt-2 -ml-3" aria-expanded={todos} onClick={() => setTodos((t) => !t)}>
              {todos ? "Mostrar menos" : `Ver os outros ${itens.length - VISIVEIS}`}
            </Botao>
          )}
        </>
      )}
    </Painel>
  );
}
