import { useState } from "react";
import { Search } from "lucide-react";
import { Painel, Vazio, Botao } from "../ui";
import { dinheiro } from "../../lib/format";
import { agendado, type Cartao, type CategoriaFin, type Conta, type Lancamento } from "../../lib/financas";
import { ListaPorDia } from "./ListaLancamentos";

type FiltroTipo = "todos" | "entrada" | "saida" | "transferencia" | "previstos";

export function AbaLancamentos({
  lancamentos,
  contas,
  categorias,
  cartoes,
  aoNovo,
  aoEditar,
  aoApagar,
  aoPagar,
}: {
  lancamentos: Lancamento[];
  contas: Conta[];
  categorias: CategoriaFin[];
  cartoes: Cartao[];
  aoNovo: () => void;
  aoEditar: (l: Lancamento) => void;
  aoApagar: (l: Lancamento) => void;
  aoPagar: (l: Lancamento) => void;
}) {
  const [busca, setBusca] = useState("");
  const [tipo, setTipo] = useState<FiltroTipo>("todos");
  const [conta, setConta] = useState("");
  const [categoria, setCategoria] = useState("");

  const q = busca.trim().toLowerCase();
  const visiveis = lancamentos.filter((l) => {
    if (tipo === "previstos" ? l.pago && !agendado(l) : tipo !== "todos" && l.tipo !== tipo) return false;
    if (conta) {
      const [qual, id] = [conta[0], Number(conta.slice(2))];
      if (qual === "c" && l.conta_id !== id && l.conta_destino_id !== id) return false;
      if (qual === "k" && l.cartao_id !== id) return false;
    }
    if (categoria && l.categoria_id !== Number(categoria)) return false;
    if (!q) return true;
    const nomeCategoria = categorias.find((c) => c.id === l.categoria_id)?.nome ?? "";
    return l.descricao.toLowerCase().includes(q) || nomeCategoria.toLowerCase().includes(q) || (l.observacao ?? "").toLowerCase().includes(q);
  });
  const filtrando = q || tipo !== "todos" || conta || categoria;
  const entradas = visiveis.filter((l) => l.tipo === "entrada").reduce((s, l) => s + l.valor, 0);
  const saidas = visiveis.filter((l) => l.tipo === "saida").reduce((s, l) => s + l.valor, 0);

  return (
    <Painel className="p-4 sm:p-6">
      <div className="flex flex-col gap-3 mb-5 xl:flex-row xl:items-center">
        <div className="relative flex-1 min-w-0">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-3" />
          <input
            className="field !py-2 !pl-9 text-sm placeholder-shown:text-ellipsis"
            placeholder="Buscar por descrição, categoria ou observação"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            aria-label="Buscar lançamentos"
          />
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 xl:flex">
          <select className="field !py-2 text-sm max-sm:!px-2 xl:!w-auto" value={tipo} onChange={(e) => setTipo(e.target.value as FiltroTipo)} aria-label="Tipo">
            <option value="todos">Todos os tipos</option>
            <option value="saida">Saídas</option>
            <option value="entrada">Entradas</option>
            <option value="transferencia">Transferências</option>
            <option value="previstos">Só previstos</option>
          </select>
          <select className="field !py-2 text-sm max-sm:!px-2 xl:!w-auto" value={conta} onChange={(e) => setConta(e.target.value)} aria-label="Conta">
            <option value="">Todas as contas</option>
            {contas.map((c) => (
              <option key={c.id} value={`c:${c.id}`}>
                {c.nome}
              </option>
            ))}
            {cartoes.length > 0 && (
              <optgroup label="Cartões">
                {cartoes.map((c) => (
                  <option key={c.id} value={`k:${c.id}`}>
                    {c.nome}
                  </option>
                ))}
              </optgroup>
            )}
          </select>
          <select className="field !py-2 text-sm max-sm:col-span-2 max-sm:!px-2 xl:!w-auto" value={categoria} onChange={(e) => setCategoria(e.target.value)} aria-label="Categoria">
            <option value="">Todas as categorias</option>
            {categorias.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nome}
              </option>
            ))}
          </select>
        </div>
      </div>

      {lancamentos.length === 0 ? (
        <Vazio
          titulo="Nenhum lançamento neste mês"
          texto="Registre o que entra e o que sai para o mês tomar forma."
          acao={<Botao onClick={aoNovo}>Adicionar lançamento</Botao>}
        />
      ) : visiveis.length === 0 ? (
        <p className="text-sm text-ink-3 py-8 text-center">Nada encontrado com esses filtros.</p>
      ) : (
        <>
          {filtrando && (
            <p className="text-sm text-ink-2 mb-4 tabular">
              {visiveis.length} {visiveis.length === 1 ? "lançamento" : "lançamentos"}
              {entradas > 0 && <>, <span className="text-good font-semibold">+ {dinheiro(entradas)}</span></>}
              {saidas > 0 && <>, <span className="font-semibold">− {dinheiro(saidas)}</span></>}
            </p>
          )}
          <ListaPorDia
            lancamentos={visiveis}
            contas={contas}
            categorias={categorias}
            cartoes={cartoes}
            aoEditar={aoEditar}
            aoApagar={aoApagar}
            aoPagar={aoPagar}
          />
        </>
      )}
    </Painel>
  );
}
