import { useState } from "react";
import { Pencil, Trash2, Search, ArrowDownLeft, ArrowUpRight, Check } from "lucide-react";
import { Painel, Vazio, Botao } from "../ui";
import type { ResumoMensal, Transacao } from "../../lib/types";
import { dinheiro, lerData, MESES, relativo } from "../../lib/format";

const CORES_CATEGORIA = ["bg-accent", "bg-gold", "bg-good", "bg-[#3e7c86]", "bg-bad", "bg-ink-3"];

function Variacao({ atual, anterior, inverso }: { atual: number; anterior: number; inverso?: boolean }) {
  if (!anterior) return <span className="text-ink-3">sem dados do mês anterior</span>;
  const pct = ((atual - anterior) / anterior) * 100;
  const subiu = pct >= 0;
  const bom = inverso ? !subiu : subiu;
  return (
    <span className={bom ? "text-good" : "text-bad"}>
      {subiu ? "+" : ""}
      {pct.toFixed(0)}% <span className="text-ink-3">vs. {dinheiro(anterior)}</span>
    </span>
  );
}

export function AbaMes({
  transacoes,
  anterior,
  resumo,
  aoNova,
  aoEditar,
  aoApagar,
  aoSalvarResumo,
}: {
  transacoes: Transacao[];
  anterior: { entradas: number; saidas: number };
  resumo: ResumoMensal;
  aoNova: () => void;
  aoEditar: (t: Transacao) => void;
  aoApagar: (t: Transacao) => void;
  aoSalvarResumo: (r: ResumoMensal) => Promise<void>;
}) {
  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState<"todas" | "entrada" | "saida">("todas");

  const entradas = transacoes.filter((t) => t.tipo === "entrada").reduce((s, t) => s + Number(t.valor), 0);
  const saidas = transacoes.filter((t) => t.tipo === "saida").reduce((s, t) => s + Number(t.valor), 0);
  const saldo = entradas - saidas;

  const porCategoria = new Map<string, number>();
  transacoes
    .filter((t) => t.tipo === "saida")
    .forEach((t) => porCategoria.set(t.categoria, (porCategoria.get(t.categoria) ?? 0) + Number(t.valor)));
  const categorias = [...porCategoria.entries()].sort((a, b) => b[1] - a[1]);
  const maior = categorias[0]?.[1] ?? 0;

  const visiveis = transacoes.filter((t) => {
    const q = busca.toLowerCase();
    return (
      (filtro === "todas" || t.tipo === filtro) &&
      (!q || t.descricao.toLowerCase().includes(q) || t.categoria.toLowerCase().includes(q))
    );
  });
  const grupos = new Map<string, Transacao[]>();
  visiveis.forEach((t) => {
    const k = t.data.slice(0, 10);
    grupos.set(k, [...(grupos.get(k) ?? []), t]);
  });

  return (
    <div className="space-y-6">
      <Painel className="grid sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-line">
        <div className="p-5 sm:p-6">
          <p className="text-sm text-ink-2 flex items-center gap-1.5">
            <ArrowDownLeft size={16} className="text-good" /> Entrou
          </p>
          <p className="font-display text-3xl font-bold tracking-tight tabular mt-1">{dinheiro(entradas)}</p>
          <p className="text-xs mt-1.5 tabular">
            <Variacao atual={entradas} anterior={anterior.entradas} />
          </p>
        </div>
        <div className="p-5 sm:p-6">
          <p className="text-sm text-ink-2 flex items-center gap-1.5">
            <ArrowUpRight size={16} className="text-bad" /> Saiu
          </p>
          <p className="font-display text-3xl font-bold tracking-tight tabular mt-1">{dinheiro(saidas)}</p>
          <p className="text-xs mt-1.5 tabular">
            <Variacao atual={saidas} anterior={anterior.saidas} inverso />
          </p>
        </div>
        <div className="p-5 sm:p-6 bg-leaf text-leaf-ink sm:rounded-r-2xl rounded-b-2xl sm:rounded-bl-none">
          <p className="text-sm opacity-80">Sobrou</p>
          <p className={`font-display text-3xl font-bold tracking-tight tabular mt-1 ${saldo < 0 ? "text-[#ee8b7f]" : "text-white"}`}>
            {dinheiro(saldo)}
          </p>
          <p className="text-xs mt-1.5 opacity-75">
            {entradas > 0 ? `${Math.round((saidas / entradas) * 100)}% do que entrou já foi gasto` : "Nenhuma entrada ainda neste mês"}
          </p>
        </div>
      </Painel>

      <div className="grid gap-6 lg:grid-cols-[1fr_320px] items-start">
        <Painel className="p-4 sm:p-6 min-w-0">
          <div className="flex flex-wrap items-center gap-3 justify-between mb-4">
            <h2 className="section-title">Lançamentos</h2>
            <div className="flex gap-2 flex-1 sm:flex-none min-w-0">
              <div className="relative flex-1 sm:w-52">
                <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-3" />
                <input
                  className="field !py-2 !pl-9 text-sm"
                  placeholder="Buscar"
                  value={busca}
                  onChange={(e) => setBusca(e.target.value)}
                  aria-label="Buscar lançamentos"
                />
              </div>
              <select
                className="field !py-2 !w-auto text-sm"
                value={filtro}
                onChange={(e) => setFiltro(e.target.value as typeof filtro)}
                aria-label="Filtrar por tipo"
              >
                <option value="todas">Todos</option>
                <option value="entrada">Entradas</option>
                <option value="saida">Saídas</option>
              </select>
            </div>
          </div>

          {transacoes.length === 0 ? (
            <Vazio
              titulo="Nenhum lançamento neste mês"
              texto="Registre o que entra e o que sai para ver o mês tomar forma."
              acao={<Botao onClick={aoNova}>Adicionar lançamento</Botao>}
            />
          ) : visiveis.length === 0 ? (
            <p className="text-sm text-ink-3 py-6 text-center">Nada encontrado com esse filtro.</p>
          ) : (
            <div className="space-y-5">
              {[...grupos.entries()].map(([dia, lista]) => (
                <div key={dia}>
                  <p className="text-xs font-semibold text-ink-3 mb-1">
                    {lerData(dia).getDate()} de {MESES[lerData(dia).getMonth()]}
                    <span className="font-normal">, {relativo(dia)}</span>
                  </p>
                  <ul className="divide-y divide-line">
                    {lista.map((t) => (
                      <li key={t.id} className="group flex items-center gap-3 py-2.5">
                        <span
                          className={`shrink-0 grid place-items-center w-9 h-9 rounded-full ${
                            t.tipo === "entrada" ? "bg-good-soft text-good" : "bg-surface-2 text-ink-2"
                          }`}
                        >
                          {t.tipo === "entrada" ? <ArrowDownLeft size={17} /> : <ArrowUpRight size={17} />}
                        </span>
                        <div className="flex-1 min-w-0">
                          <p className="font-medium truncate">{t.descricao}</p>
                          <p className="text-xs text-ink-3 truncate">
                            {t.categoria}, {t.metodo_pgto}
                          </p>
                        </div>
                        <span className={`tabular font-semibold shrink-0 ${t.tipo === "entrada" ? "text-good" : "text-ink"}`}>
                          {t.tipo === "entrada" ? "+" : "−"} {dinheiro(t.valor)}
                        </span>
                        <span className="flex md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100 transition-opacity">
                          <button onClick={() => aoEditar(t)} aria-label={`Editar ${t.descricao}`} className="p-1.5 rounded-md text-ink-3 hover:text-ink hover:bg-surface-2">
                            <Pencil size={15} />
                          </button>
                          <button onClick={() => aoApagar(t)} aria-label={`Apagar ${t.descricao}`} className="p-1.5 rounded-md text-ink-3 hover:text-bad hover:bg-bad-soft">
                            <Trash2 size={15} />
                          </button>
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </Painel>

        <div className="space-y-6">
          <Painel className="p-5">
            <h2 className="section-title mb-4">Para onde foi</h2>
            {categorias.length === 0 ? (
              <p className="text-sm text-ink-3">Sem saídas neste mês.</p>
            ) : (
              <ul className="space-y-3.5">
                {categorias.map(([nome, valor], i) => (
                  <li key={nome}>
                    <div className="flex justify-between text-sm mb-1 gap-2">
                      <span className="font-medium truncate">{nome}</span>
                      <span className="tabular text-ink-2 shrink-0">
                        {dinheiro(valor)}{" "}
                        <span className="text-ink-3 text-xs">{Math.round((valor / saidas) * 100)}%</span>
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-surface-2 overflow-hidden">
                      <div className={`h-full rounded-full ${CORES_CATEGORIA[i % CORES_CATEGORIA.length]}`} style={{ width: `${(valor / maior) * 100}%` }} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Painel>

          <Reservas resumo={resumo} aoSalvar={aoSalvarResumo} />
        </div>
      </div>
    </div>
  );
}

function Reservas({ resumo, aoSalvar }: { resumo: ResumoMensal; aoSalvar: (r: ResumoMensal) => Promise<void> }) {
  const [editando, setEditando] = useState(false);
  const [rascunho, setRascunho] = useState(resumo);
  const campos: { chave: keyof ResumoMensal; rotulo: string }[] = [
    { chave: "salario_investido", rotulo: "Investido" },
    { chave: "reserva_meta", rotulo: "Reserva para metas" },
    { chave: "reserva_emergencial", rotulo: "Reserva de emergência" },
  ];
  const total = campos.reduce((s, c) => s + Number(resumo[c.chave] || 0), 0);

  return (
    <Painel className="p-5">
      <div className="flex items-center justify-between mb-3">
        <h2 className="section-title">Guardado no mês</h2>
        {editando ? (
          <Botao
            tamanho="sm"
            onClick={async () => {
              await aoSalvar(rascunho);
              setEditando(false);
            }}
          >
            <Check size={15} /> Salvar
          </Botao>
        ) : (
          <Botao
            tamanho="sm"
            variante="fantasma"
            onClick={() => {
              setRascunho(resumo);
              setEditando(true);
            }}
          >
            <Pencil size={14} /> Editar
          </Botao>
        )}
      </div>
      <ul className="space-y-2.5">
        {campos.map((c) => (
          <li key={c.chave} className="flex items-center justify-between gap-3 text-sm">
            <span className="text-ink-2">{c.rotulo}</span>
            {editando ? (
              <input
                inputMode="decimal"
                className="field !w-28 !py-1.5 text-right tabular"
                value={rascunho[c.chave]}
                onChange={(e) => setRascunho({ ...rascunho, [c.chave]: Number(e.target.value.replace(",", ".")) || 0 })}
                aria-label={c.rotulo}
              />
            ) : (
              <span className="tabular font-semibold">{dinheiro(resumo[c.chave])}</span>
            )}
          </li>
        ))}
      </ul>
      {!editando && (
        <p className="flex justify-between text-sm border-t border-line mt-3 pt-3">
          <span className="font-semibold">Total</span>
          <span className="tabular font-bold">{dinheiro(total)}</span>
        </p>
      )}
    </Painel>
  );
}
