import { useState } from "react";
import { CalendarClock, Plus } from "lucide-react";
import { AvisoErro, Botao, Painel, Vazio } from "../../ui";
import { MoldeLista } from "../../layout/Moldes";
import { api } from "../../../lib/api";
import { useCarregar } from "../../../lib/hooks";
import { dataCurta, dinheiro, hojeISO } from "../../../lib/format";
import { mesAPartirDe, rotuloMes, type Cartao, type CategoriaFin, type Conta, type Recorrente } from "../../../lib/financas";
import { SeloCategoria } from "../Pecas";
import { RecorrenteForm } from "./RecorrenteForm";

export function AbaRecorrentes({
  contas,
  categorias,
  cartoes,
  versao,
  editar,
  aoMudar,
}: {
  contas: Conta[];
  categorias: CategoriaFin[];
  cartoes: Cartao[];
  versao: number;
  editar: number | null;
  aoMudar: () => void;
}) {
  const lista = useCarregar(() => api<Recorrente[]>("/api/financas/recorrentes"), [versao], [] as Recorrente[], {
    aoVoltar: true,
  });
  const [novo, setNovo] = useState(false);
  const [aberto, setAberto] = useState<number | null>(editar);
  const emEdicao = lista.dados.find((r) => r.id === aberto) ?? null;

  if (!lista.pronto && lista.dados.length === 0) {
    return (
      <>
        {lista.erro && (
          <div className="mb-6">
            <AvisoErro texto={lista.erro} aoTentar={lista.recarregar} />
          </div>
        )}
        <MoldeLista parado={!!lista.erro} />
      </>
    );
  }

  const mesAtual = hojeISO().slice(0, 7);
  const proximoMes = mesAPartirDe(new Date(), 1);
  const arquivado = (r: Recorrente) =>
    r.cartao_id ? cartoes.some((c) => c.id === r.cartao_id && c.arquivado) : contas.some((c) => c.id === r.conta_id && c.arquivada);
  const encerrado = (r: Recorrente) => !!r.fim && r.fim.slice(0, 7) < mesAtual;
  const valendo = (r: Recorrente) => r.ativo && !encerrado(r) && !arquivado(r) && r.inicio.slice(0, 7) <= proximoMes;
  const somar = (tipo: Recorrente["tipo"]) => lista.dados.filter((r) => r.tipo === tipo && valendo(r)).reduce((s, r) => s + r.valor, 0);
  const entra = somar("entrada");
  const sai = somar("saida");
  const sobra = entra - sai;

  const situacao = (r: Recorrente): { texto: string; classe: string } | null => {
    if (!r.ativo) return { texto: "Pausado", classe: "text-ink-2 bg-surface-2" };
    if (encerrado(r)) return { texto: "Encerrado", classe: "text-ink-2 bg-surface-2" };
    if (arquivado(r)) return { texto: r.cartao_id ? "Cartão arquivado" : "Conta arquivada", classe: "text-gold bg-gold-soft" };
    if (r.atrasados > 0) return { texto: r.atrasados === 1 ? "1 atrasado" : `${r.atrasados} atrasados`, classe: "text-bad bg-bad-soft" };
    return null;
  };

  const grupo = (tipo: Recorrente["tipo"], titulo: string, vazio: string) => {
    const itens = lista.dados
      .filter((r) => r.tipo === tipo)
      .sort((a, b) => Number(!a.ativo || encerrado(a)) - Number(!b.ativo || encerrado(b)) || a.dia - b.dia);
    return (
      <Painel className="p-4 sm:p-6 min-w-0">
        <h2 className="section-title mb-2">{titulo}</h2>
        {itens.length === 0 ? (
          <p className="text-sm text-ink-3">{vazio}</p>
        ) : (
          <ul className="divide-y divide-line">
            {itens.map((r) => {
              const categoria = categorias.find((c) => c.id === r.categoria_id);
              const lugar = r.cartao_id ? cartoes.find((c) => c.id === r.cartao_id)?.nome : contas.find((c) => c.id === r.conta_id)?.nome;
              const s = situacao(r);
              const parado = !r.ativo || encerrado(r) || arquivado(r);
              return (
                <li key={r.id}>
                  <button
                    onClick={() => setAberto(r.id)}
                    className="w-full flex items-center gap-3 py-3 px-2 -mx-2 box-content rounded-lg text-left hover:bg-surface-2/60 transition-colors"
                    style={{ width: "100%" }}
                  >
                    <SeloCategoria cor={categoria?.cor ?? "cinza"} icone={categoria?.icone ?? "circulo"} tamanho={36} />
                    <span className="flex-1 min-w-0">
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className={`font-medium truncate max-w-full ${parado ? "text-ink-2" : ""}`}>
                          <span className="sr-only">Editar </span>
                          {r.descricao}
                        </span>
                        {s && <span className={`shrink-0 text-xs font-semibold rounded px-1.5 py-0.5 ${s.classe}`}>{s.texto}</span>}
                      </span>
                      <span className="block text-xs text-ink-3">
                        {[`Todo dia ${r.dia}`, categoria?.nome, lugar, r.fim ? `até ${rotuloMes(r.fim.slice(0, 7))}` : null].filter(Boolean).join(" · ")}
                      </span>
                    </span>
                    <span className="shrink-0 text-right">
                      <span className={`block tabular font-semibold whitespace-nowrap ${parado ? "text-ink-3" : tipo === "entrada" ? "text-good" : ""}`}>
                        {tipo === "entrada" ? "+ " : "− "}
                        {dinheiro(r.valor)}
                      </span>
                      {!parado && r.proxima && <span className="block text-xs text-ink-3 tabular">próximo {dataCurta(r.proxima)}</span>}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </Painel>
    );
  };

  return (
    <div className="space-y-6">
      {lista.erro && <AvisoErro texto={lista.erro} aoTentar={lista.recarregar} />}
      {lista.dados.length === 0 ? (
        <Painel>
          <Vazio
            icone={<CalendarClock size={30} />}
            titulo="Nada se repete ainda"
            texto="Cadastre salário, aluguel e assinaturas uma vez. Todo mês eles aparecem como previstos, e as saídas já descontam do Livre para gastar."
            acao={<Botao onClick={() => setNovo(true)}>Adicionar recorrente</Botao>}
          />
        </Painel>
      ) : (
        <>
          <Painel className="p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <dl className="flex flex-wrap gap-x-6 xl:gap-x-10 gap-y-4">
                {[
                  { rotulo: "Entra todo mês", valor: entra, classe: "" },
                  { rotulo: "Sai todo mês", valor: sai, classe: "" },
                  { rotulo: sobra < 0 ? "Falta" : "Sobra para o resto", valor: Math.abs(sobra), classe: sobra < 0 ? "text-bad" : "" },
                ].map((n) => (
                  <div key={n.rotulo}>
                    <dt className="text-sm text-ink-2">{n.rotulo}</dt>
                    <dd className={`font-display text-xl xl:text-2xl font-bold tracking-tight tabular whitespace-nowrap ${n.classe}`}>{dinheiro(n.valor)}</dd>
                  </div>
                ))}
              </dl>
              <Botao variante="secundario" onClick={() => setNovo(true)}>
                <Plus size={17} /> Recorrente
              </Botao>
            </div>
          </Painel>
          <div className="grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-2 xl:items-start">
            {grupo("saida", "Saídas", "Nenhuma conta fixa ou assinatura.")}
            {grupo("entrada", "Entradas", "Nenhum salário ou renda fixa.")}
          </div>
        </>
      )}
      {(novo || emEdicao) && (
        <RecorrenteForm
          key={emEdicao?.id ?? "novo"}
          recorrente={emEdicao}
          contas={contas}
          categorias={categorias}
          cartoes={cartoes}
          aoFechar={() => {
            setNovo(false);
            setAberto(null);
          }}
          aoMudar={() => {
            lista.recarregar();
            aoMudar();
          }}
        />
      )}
    </div>
  );
}
