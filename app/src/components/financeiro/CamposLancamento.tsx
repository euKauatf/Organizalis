import type { Cartao, CategoriaFin, Conta } from "../../lib/financas";
import { SeloCategoria } from "./Pecas";

export function SeletorConta({
  contas,
  valor,
  aoMudar,
}: {
  contas: Conta[];
  valor: number | null;
  aoMudar: (id: number | null) => void;
}) {
  return (
    <select className="field" value={valor ?? ""} onChange={(e) => aoMudar(e.target.value ? Number(e.target.value) : null)}>
      {valor === null && <option value="">Escolha</option>}
      {contas.map((c) => (
        <option key={c.id} value={c.id}>
          {c.nome}
        </option>
      ))}
    </select>
  );
}

export function SeletorOrigem({
  contas,
  cartoes,
  contaId,
  cartaoId,
  aoMudar,
}: {
  contas: Conta[];
  cartoes: Cartao[];
  contaId: number | null;
  cartaoId: number | null;
  aoMudar: (origem: { conta: number | null; cartao: number | null }) => void;
}) {
  const valor = cartaoId !== null ? `k:${cartaoId}` : contaId ? `c:${contaId}` : "";
  return (
    <select
      className="field"
      value={valor}
      onChange={(e) => {
        const v = e.target.value;
        const id = v ? Number(v.slice(2)) : null;
        aoMudar(v.startsWith("k:") ? { conta: contaId, cartao: id } : { conta: id, cartao: null });
      }}
    >
      {!valor && <option value="">Escolha</option>}
      <optgroup label="Contas">
        {contas.map((c) => (
          <option key={c.id} value={`c:${c.id}`}>
            {c.nome}
          </option>
        ))}
      </optgroup>
      <optgroup label="Cartões de crédito">
        {cartoes.map((c) => (
          <option key={c.id} value={`k:${c.id}`}>
            {c.nome}
          </option>
        ))}
      </optgroup>
    </select>
  );
}

export function SeletorCategoria({
  categorias,
  valor,
  aoMudar,
  vazio,
}: {
  categorias: CategoriaFin[];
  valor: number | null;
  aoMudar: (id: number | null) => void;
  vazio: string;
}) {
  return (
    <fieldset>
      <legend className="block text-sm font-semibold text-ink-2 mb-1.5">Categoria</legend>
      <div className="flex flex-wrap gap-1.5">
        {categorias.map((c) => {
          const marcada = c.id === valor;
          return (
            <button
              key={c.id}
              type="button"
              aria-pressed={marcada}
              onClick={() => aoMudar(marcada ? null : c.id)}
              className={`inline-flex items-center gap-1.5 min-h-10 mouse:min-h-9 pl-1 pr-3 rounded-full border text-sm font-medium transition-colors ${
                marcada ? "border-ink bg-surface-2 text-ink" : "border-line text-ink-2 hover:border-ink-3 hover:text-ink"
              }`}
            >
              <SeloCategoria cor={c.cor} icone={c.icone} tamanho={26} />
              {c.nome}
            </button>
          );
        })}
        {categorias.length === 0 && <p className="text-sm text-ink-3">{vazio}</p>}
      </div>
    </fieldset>
  );
}
