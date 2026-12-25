import { useState } from "react";
import { ArrowDown, ArrowUp, Download, ListFilter, Repeat, Search, X } from "lucide-react";
import { Painel, Botao, Vazio, Confirmar } from "../../ui";
import { useToast } from "../../ui/Toast";
import { api, mensagemDeErro } from "../../../lib/api";
import { dinheiro, hojeISO } from "../../../lib/format";
import {
  agendado,
  baixarArquivo,
  detalheLancamento,
  lancamentosEmCsv,
  lerValor,
  ligadoAOutraArea,
  origemLancamento,
  rotuloTipo,
  situacaoDe,
  valorParaCampo,
  type Cartao,
  type CategoriaFin,
  type Conta,
  type Lancamento,
  type LancamentoDados,
} from "../../../lib/financas";
import { ValorLancamento } from "../Pecas";

type Coluna = "data" | "descricao" | "categoria" | "origem" | "tipo" | "valor" | "situacao";
type Campo = "descricao" | "categoria" | "valor" | "data";
type FiltroTipo = "todos" | "entrada" | "saida" | "transferencia" | "cartao" | "previstos";

const COLUNAS: { id: Coluna; rotulo: string; classe?: string }[] = [
  { id: "data", rotulo: "Data", classe: "w-[104px]" },
  { id: "descricao", rotulo: "Descrição" },
  { id: "categoria", rotulo: "Categoria", classe: "w-[150px]" },
  { id: "origem", rotulo: "Conta ou cartão", classe: "w-[170px]" },
  { id: "tipo", rotulo: "Tipo", classe: "w-[110px]" },
  { id: "valor", rotulo: "Valor", classe: "w-[130px] text-right" },
  { id: "situacao", rotulo: "Situação", classe: "w-[100px]" },
];

const ORDENS: { coluna: Coluna; desc: boolean; rotulo: string }[] = [
  { coluna: "data", desc: true, rotulo: "Mais recentes" },
  { coluna: "data", desc: false, rotulo: "Mais antigos" },
  { coluna: "valor", desc: true, rotulo: "Maior valor" },
  { coluna: "valor", desc: false, rotulo: "Menor valor" },
  { coluna: "descricao", desc: false, rotulo: "Descrição" },
  { coluna: "categoria", desc: false, rotulo: "Categoria" },
];

const chaveOrdem = (o: { coluna: Coluna; desc: boolean }) => `${o.coluna}:${o.desc}`;

const diaMes = (data: string) => data.slice(8, 10) + "/" + data.slice(5, 7);

function editavel(l: Lancamento): boolean {
  return !l.cartao_id && !ligadoAOutraArea(l);
}

function valorComSinal(l: Lancamento): number {
  if (l.tipo === "entrada") return l.valor;
  if (l.tipo === "saida") return -l.valor;
  return 0;
}

function CaixaTodos({ marcados, total, aoMudar }: { marcados: number; total: number; aoMudar: () => void }) {
  const todos = marcados > 0 && marcados === total;
  return (
    <input
      type="checkbox"
      className="w-4 h-4 accent-[var(--accent)]"
      checked={todos}
      ref={(el) => {
        if (el) el.indeterminate = marcados > 0 && !todos;
      }}
      onChange={aoMudar}
      aria-label="Selecionar todos"
    />
  );
}

function Situacao({ l, aoAlternar }: { l: Lancamento; aoAlternar: (l: Lancamento) => void }) {
  if (l.cartao_id || (ligadoAOutraArea(l) && l.pago)) {
    return <span className="text-xs text-ink-3">{!ligadoAOutraArea(l) && l.pago ? "Na fatura" : situacaoDe(l)}</span>;
  }
  const feito = l.pago && !agendado(l);
  return (
    <button
      onClick={() => aoAlternar(l)}
      title={feito ? "Marcar como previsto" : "Marcar como pago"}
      aria-label={`${situacaoDe(l)}: marcar ${l.descricao} como ${feito ? "previsto" : "pago"}`}
      className="inline-flex min-h-10 min-w-10 items-center justify-end @3xl:min-h-0 @3xl:justify-start pointer-coarse:min-h-10"
    >
      <span
        className={`text-micro font-semibold uppercase tracking-wide rounded px-1.5 py-0.5 ${
          feito ? "text-good bg-good-soft" : "text-gold bg-gold-soft"
        }`}
      >
        {situacaoDe(l)}
      </span>
    </button>
  );
}

export function TabelaLancamentos({
  lancamentos,
  contas,
  categorias,
  cartoes,
  mes,
  aoNovo,
  aoEditar,
  aoMudar,
}: {
  lancamentos: Lancamento[];
  contas: Conta[];
  categorias: CategoriaFin[];
  cartoes: Cartao[];
  mes: string;
  aoNovo: () => void;
  aoEditar: (l: Lancamento) => void;
  aoMudar: () => void;
}) {
  const toast = useToast();
  const [busca, setBusca] = useState("");
  const [tipo, setTipo] = useState<FiltroTipo>("todos");
  const [origem, setOrigem] = useState("");
  const [categoria, setCategoria] = useState("");
  const [verFiltros, setVerFiltros] = useState(false);
  const filtrosUsados = [tipo !== "todos", origem, categoria].filter(Boolean).length;
  const [ordem, setOrdem] = useState<{ coluna: Coluna; desc: boolean }>({ coluna: "data", desc: true });
  const [selecionados, setSelecionados] = useState<Set<number>>(new Set());
  const [celula, setCelula] = useState<{ id: number; campo: Campo; inicial: string } | null>(null);
  const [rascunho, setRascunho] = useState("");
  const [apagarLote, setApagarLote] = useState(false);
  const [ocupado, setOcupado] = useState(false);

  const nomeCategoria = (id: number | null) => categorias.find((c) => c.id === id)?.nome ?? "";
  const q = busca.trim().toLowerCase();

  const visiveis = lancamentos.filter((l) => {
    if (tipo === "previstos" && l.pago && !agendado(l)) return false;
    if (tipo === "cartao" && !(l.cartao_id && l.tipo === "saida")) return false;
    if (tipo === "saida" && (l.tipo !== "saida" || l.cartao_id)) return false;
    if ((tipo === "entrada" || tipo === "transferencia") && l.tipo !== tipo) return false;
    if (origem) {
      const id = Number(origem.slice(2));
      if (origem.startsWith("c:") && l.conta_id !== id && l.conta_destino_id !== id) return false;
      if (origem.startsWith("k:") && l.cartao_id !== id) return false;
    }
    if (categoria === "sem" ? l.categoria_id !== null || l.tipo === "transferencia" : categoria && l.categoria_id !== Number(categoria)) return false;
    if (!q) return true;
    return [l.descricao, nomeCategoria(l.categoria_id), l.observacao ?? ""].some((t) => t.toLowerCase().includes(q));
  });

  const chave = (l: Lancamento): string | number => {
    switch (ordem.coluna) {
      case "data":
        return l.data + String(l.id).padStart(9, "0");
      case "descricao":
        return l.descricao.toLowerCase();
      case "categoria":
        return nomeCategoria(l.categoria_id).toLowerCase();
      case "origem":
        return origemLancamento(l, contas, cartoes).toLowerCase();
      case "tipo":
        return rotuloTipo(l);
      case "valor":
        return l.valor;
      case "situacao":
        return agendado(l) ? 1 : l.pago ? 2 : 0;
    }
  };
  const ordenados = [...visiveis].sort((a, b) => {
    const x = chave(a);
    const y = chave(b);
    const r = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), "pt-BR");
    return ordem.desc ? -r : r;
  });

  const idsVisiveis = ordenados.map((l) => l.id);
  const marcados = idsVisiveis.filter((id) => selecionados.has(id));
  const todosMarcados = marcados.length > 0 && marcados.length === idsVisiveis.length;
  const entradas = visiveis.filter((l) => l.tipo === "entrada").reduce((s, l) => s + l.valor, 0);
  const saidas = visiveis.filter((l) => l.tipo === "saida").reduce((s, l) => s + l.valor, 0);
  const filtrando = q || tipo !== "todos" || origem || categoria;

  const ordenar = (coluna: Coluna) =>
    setOrdem((o) => (o.coluna === coluna ? { coluna, desc: !o.desc } : { coluna, desc: coluna === "data" || coluna === "valor" }));

  const alternar = (id: number) =>
    setSelecionados((atual) => {
      const novo = new Set(atual);
      if (novo.has(id)) novo.delete(id);
      else novo.add(id);
      return novo;
    });

  const alternarTodos = () => setSelecionados(todosMarcados ? new Set() : new Set(idsVisiveis));

  const abrirCelula = (l: Lancamento, campo: Campo) => {
    if (!editavel(l)) return aoEditar(l);
    if (campo === "categoria" && l.tipo === "transferencia") return;
    const inicial =
      campo === "descricao"
        ? l.descricao
        : campo === "valor"
          ? valorParaCampo(l.valor)
          : campo === "data"
            ? l.data.slice(0, 10)
            : String(l.categoria_id ?? "");
    setCelula({ id: l.id, campo, inicial });
    setRascunho(inicial);
  };

  const salvarCelula = async (l: Lancamento, valorNovo = rascunho) => {
    if (!celula) return;
    const { campo, inicial } = celula;
    setCelula(null);
    if (valorNovo === inicial) return;
    const dados: LancamentoDados = {
      tipo: l.tipo as LancamentoDados["tipo"],
      descricao: l.descricao,
      valor: l.valor,
      data: l.data.slice(0, 10),
      categoria_id: l.categoria_id,
      conta_id: l.conta_id,
      conta_destino_id: l.conta_destino_id,
      pago: l.pago,
      observacao: l.observacao,
    };
    if (campo === "descricao") {
      if (!valorNovo.trim() || valorNovo.trim() === l.descricao) return;
      dados.descricao = valorNovo.trim();
    }
    if (campo === "valor") {
      const v = lerValor(valorNovo);
      if (!(v > 0)) return toast("Valor inválido.", "erro");
      if (Math.abs(v - l.valor) < 0.004) return;
      dados.valor = v;
    }
    if (campo === "data") {
      if (!valorNovo || valorNovo === l.data.slice(0, 10)) return;
      dados.data = valorNovo;
    }
    if (campo === "categoria") {
      const id = valorNovo ? Number(valorNovo) : null;
      if (id === l.categoria_id) return;
      dados.categoria_id = id;
    }
    try {
      await api(`/api/financas/lancamentos/${l.id}`, { method: "PUT", body: dados });
      if (campo === "data" && !dados.data.startsWith(mes)) toast("Data alterada. O lançamento foi para outro mês.");
      aoMudar();
    } catch (e) {
      toast(mensagemDeErro(e), "erro");
    }
  };

  const devolver = async (antes: Lancamento[]) => {
    try {
      for (const l of antes) {
        await api(`/api/financas/lancamentos/${l.id}/pagar`, { method: "PUT", body: { pago: l.pago, data: l.data } });
      }
    } catch (e) {
      toast(mensagemDeErro(e), "erro");
    }
    aoMudar();
  };

  const alternarPago = async (l: Lancamento) => {
    if (l.cartao_id || l.tipo === "pagamento_fatura") return;
    const pagar = !l.pago || agendado(l);
    try {
      await api(`/api/financas/lancamentos/${l.id}/pagar`, { method: "PUT", body: { pago: pagar } });
      if (pagar && l.data.slice(0, 10) > hojeISO()) {
        toast("Marcado como pago com a data de hoje.", "sucesso", { rotulo: "Desfazer", aoClicar: () => devolver([l]) });
      }
      aoMudar();
    } catch (e) {
      toast(mensagemDeErro(e), "erro");
    }
  };

  const emLote = async (acao: "apagar" | "categoria" | "pagar", categoriaId?: number | null) => {
    if (ocupado || marcados.length === 0) return;
    setOcupado(true);
    const aPagar = lancamentos.filter((l) => marcados.includes(l.id) && editavel(l) && (!l.pago || agendado(l)));
    const mudamDeData = acao === "pagar" && aPagar.some((l) => l.data.slice(0, 10) > hojeISO());
    try {
      const r = await api<{ alterados: number }>("/api/financas/lancamentos/lote", {
        method: "POST",
        body: { acao, ids: marcados, categoria_id: categoriaId ?? null },
      });
      const n = r.alterados;
      toast(
        acao === "apagar"
          ? `${n} ${n === 1 ? "lançamento apagado" : "lançamentos apagados"}.`
          : acao === "pagar"
            ? n === 0
              ? "Nenhum previsto entre os selecionados."
              : `${n} ${n === 1 ? "marcado como pago" : "marcados como pagos"}.${mudamDeData ? " O que ainda ia vencer ficou com a data de hoje." : ""}`
            : n === 0
              ? "Nenhum lançamento combina com o tipo dessa categoria."
              : `Categoria trocada em ${n} ${n === 1 ? "lançamento" : "lançamentos"}.`,
        "sucesso",
        mudamDeData && n > 0 ? { rotulo: "Desfazer", aoClicar: () => devolver(aPagar) } : undefined,
      );
      if (acao === "apagar") setSelecionados(new Set());
      aoMudar();
    } catch (e) {
      toast(mensagemDeErro(e), "erro");
    } finally {
      setOcupado(false);
    }
  };

  const exportar = () => {
    baixarArquivo(`lancamentos-${mes}.csv`, lancamentosEmCsv(ordenados, contas, categorias, cartoes));
    toast(`${ordenados.length} ${ordenados.length === 1 ? "lançamento exportado" : "lançamentos exportados"}.`);
  };

  const ativasCat = categorias.filter((c) => !c.arquivada);
  const marcadosComParcela = lancamentos.filter((l) => marcados.includes(l.id) && l.parcela_total).length;

  const campoEditando = (l: Lancamento, campo: Campo) => celula?.id === l.id && celula.campo === campo;
  const teclas = (l: Lancamento) => (e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      e.preventDefault();
      salvarCelula(l);
    }
    if (e.key === "Escape") {
      e.preventDefault();
      setCelula(null);
    }
  };

  return (
    <Painel className="p-4 sm:p-6">
      <div className="flex flex-wrap gap-2 mb-4">
        <div className="relative flex-1 min-w-0 md:max-xl:basis-full">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-3" />
          <input
            className="field !pl-9 !py-2 text-sm max-md:min-h-11"
            placeholder="Buscar"
            title="Procura na descrição, na categoria e na observação"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            aria-label="Buscar lançamentos"
          />
        </div>
        <Botao
          variante="secundario"
          aria-expanded={verFiltros}
          aria-controls="filtros-lancamentos"
          onClick={() => setVerFiltros((v) => !v)}
          className="md:hidden"
        >
          <ListFilter size={16} /> Filtros
          {filtrosUsados > 0 && (
            <span className="rounded-full bg-accent-soft px-2 py-0.5 text-xs text-accent-text tabular">
              {filtrosUsados}
              <span className="sr-only"> em uso</span>
            </span>
          )}
        </Botao>
        <div
          id="filtros-lancamentos"
          className={`${verFiltros ? "max-md:grid" : "max-md:hidden"} basis-full grid-cols-2 gap-2 md:grid md:grid-cols-[1fr_1fr_1fr_auto] xl:flex xl:basis-auto`}
        >
          <select className="field !py-2 text-sm xl:!w-auto" value={tipo} onChange={(e) => setTipo(e.target.value as FiltroTipo)} aria-label="Tipo">
            <option value="todos">Todos os tipos</option>
            <option value="saida">Saídas da conta</option>
            <option value="cartao">Compras no cartão</option>
            <option value="entrada">Entradas</option>
            <option value="transferencia">Transferências</option>
            <option value="previstos">Só previstos</option>
          </select>
          <select className="field !py-2 text-sm xl:!w-auto" value={origem} onChange={(e) => setOrigem(e.target.value)} aria-label="Conta ou cartão">
            <option value="">Contas e cartões</option>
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
          <select className="field !py-2 text-sm xl:!w-auto max-md:col-span-2" value={categoria} onChange={(e) => setCategoria(e.target.value)} aria-label="Categoria">
            <option value="">Todas as categorias</option>
            <option value="sem">Sem categoria</option>
            {categorias.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nome}
              </option>
            ))}
          </select>
          <Botao variante="secundario" onClick={exportar} disabled={ordenados.length === 0} className="max-md:col-span-2">
            <Download size={16} /> CSV
          </Botao>
        </div>
      </div>

      {marcados.length > 0 && (
        <div className="sticky top-[4.75rem] z-10 mb-3 md:top-[calc(var(--folga-topo,0px)+0.75rem)] flex flex-wrap items-center gap-2 rounded-xl bg-surface-2 px-3 py-2 shadow-[0_4px_16px_rgb(0_0_0/0.08)]">
          <span className="text-sm font-semibold mr-1">
            {marcados.length} {marcados.length === 1 ? "selecionado" : "selecionados"}
          </span>
          <button
            onClick={() => setSelecionados(new Set())}
            className="ml-auto inline-flex min-h-10 items-center gap-1 px-2 text-sm text-ink-2 hover:text-ink sm:order-last"
          >
            <X size={15} /> Limpar
          </button>
          <span aria-hidden className="-mt-2 basis-full sm:hidden" />
          <select
            className="field min-h-10 min-w-0 !w-auto !py-1.5 text-sm max-sm:flex-1"
            value=""
            disabled={ocupado}
            onChange={(e) => {
              if (!e.target.value) return;
              emLote("categoria", e.target.value === "sem" ? null : Number(e.target.value));
            }}
            aria-label="Mudar categoria dos selecionados"
          >
            <option value="">Categoria…</option>
            <option value="sem">Sem categoria</option>
            <optgroup label="Saída">
              {ativasCat
                .filter((c) => c.tipo === "saida")
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nome}
                  </option>
                ))}
            </optgroup>
            <optgroup label="Entrada">
              {ativasCat
                .filter((c) => c.tipo === "entrada")
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nome}
                  </option>
                ))}
            </optgroup>
          </select>
          <Botao variante="secundario" tamanho="sm" onClick={() => emLote("pagar")} disabled={ocupado} aria-label="Marcar como pago">
            <span className="sm:hidden">Pago</span>
            <span className="max-sm:hidden">Marcar como pago</span>
          </Botao>
          <Botao variante="secundario" tamanho="sm" className="!text-bad" onClick={() => setApagarLote(true)} disabled={ocupado}>
            Apagar
          </Botao>
        </div>
      )}

      {lancamentos.length === 0 ? (
        <Vazio titulo="Nenhum lançamento neste mês" acao={<Botao onClick={aoNovo}>Adicionar lançamento</Botao>} />
      ) : (
        <div className="@container">
          <div className="@3xl:hidden">
            <div className="flex items-center justify-between gap-3 border-b border-line pb-2">
              <label className="flex min-h-10 cursor-pointer items-center gap-3 text-sm text-ink-2">
                <CaixaTodos marcados={marcados.length} total={idsVisiveis.length} aoMudar={alternarTodos} />
                Todos
              </label>
              <select
                className="field min-h-10 !w-auto !py-1.5 text-sm"
                value={chaveOrdem(ordem)}
                onChange={(e) => {
                  const nova = ORDENS.find((o) => chaveOrdem(o) === e.target.value);
                  if (nova) setOrdem({ coluna: nova.coluna, desc: nova.desc });
                }}
                aria-label="Ordenar por"
              >
                {!ORDENS.some((o) => chaveOrdem(o) === chaveOrdem(ordem)) && (
                  <option value={chaveOrdem(ordem)}>{COLUNAS.find((c) => c.id === ordem.coluna)?.rotulo}</option>
                )}
                {ORDENS.map((o) => (
                  <option key={chaveOrdem(o)} value={chaveOrdem(o)}>
                    {o.rotulo}
                  </option>
                ))}
              </select>
            </div>
            <ul className="divide-y divide-line">
              {ordenados.map((l) => {
                const marcado = selecionados.has(l.id);
                const info = (
                  <>
                    <span className="flex items-center gap-1.5 font-medium">
                      <span className="line-clamp-2 wrap-anywhere">{l.descricao}</span>
                      {l.recorrente_id && <Repeat size={13} role="img" aria-label="Repete todo mês" className="shrink-0 text-ink-3" />}
                    </span>
                    <span className="mt-0.5 block text-xs text-ink-3">
                      <span className="tabular">{diaMes(l.data)}</span> · {detalheLancamento(l, contas, categorias, cartoes)}
                    </span>
                  </>
                );
                return (
                  <li key={l.id} className={`-mx-4 flex items-start gap-1 px-4 py-2 sm:-mx-6 sm:px-6 ${marcado ? "bg-accent-soft" : ""}`}>
                    <label className="-ml-3 grid h-10 w-10 shrink-0 cursor-pointer place-items-center">
                      <input
                        type="checkbox"
                        className="w-4 h-4 accent-[var(--accent)]"
                        checked={marcado}
                        onChange={() => alternar(l.id)}
                        aria-label={`Selecionar ${l.descricao}`}
                      />
                    </label>
                    <button
                      onClick={() => aoEditar(l)}
                      aria-label={`${ligadoAOutraArea(l) ? "Ver" : "Editar"} ${l.descricao}`}
                      className="min-h-14 min-w-0 flex-1 rounded-md pt-2 text-left"
                    >
                      {info}
                    </button>
                    <div className="flex shrink-0 flex-col items-end pt-2 pl-2">
                      <ValorLancamento l={l} />
                      <Situacao l={l} aoAlternar={alternarPago} />
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
          <div className="hidden overflow-x-auto @3xl:block">
            <table className="w-full min-w-[900px] text-sm border-separate border-spacing-0">
              <thead>
                <tr className="text-left text-xs text-ink-3">
                  <th className="w-10 pl-2 pb-2 border-b border-line">
                    <CaixaTodos marcados={marcados.length} total={idsVisiveis.length} aoMudar={alternarTodos} />
                  </th>
                  {COLUNAS.map((c) => (
                    <th
                      key={c.id}
                      className={`pb-2 px-2 font-semibold border-b border-line ${c.classe ?? ""}`}
                      aria-sort={ordem.coluna === c.id ? (ordem.desc ? "descending" : "ascending") : "none"}
                    >
                      <button
                        onClick={() => ordenar(c.id)}
                        className={`inline-flex items-center gap-1 hover:text-ink ${ordem.coluna === c.id ? "text-ink" : ""}`}
                      >
                        {c.rotulo}
                        {ordem.coluna === c.id && (ordem.desc ? <ArrowDown size={12} /> : <ArrowUp size={12} />)}
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {ordenados.map((l) => {
                  const marcado = selecionados.has(l.id);
                  const pode = editavel(l);
                  const sinal = valorComSinal(l);
                  const celulaClasse = `px-2 py-2 border-b border-line ${pode ? "cursor-text" : "cursor-pointer"} hover:bg-surface-2/70`;
                  const daVez = ativasCat.filter((c) => c.tipo === l.tipo || c.id === l.categoria_id);
                  return (
                    <tr key={l.id} className={marcado ? "bg-accent-soft" : ""}>
                      <td className="pl-2 py-2 border-b border-line">
                        <input
                          type="checkbox"
                          className="w-4 h-4 accent-[var(--accent)]"
                          checked={marcado}
                          onChange={() => alternar(l.id)}
                          aria-label={`Selecionar ${l.descricao}`}
                        />
                      </td>
                      <td className={`${celulaClasse} tabular whitespace-nowrap`} onClick={() => !campoEditando(l, "data") && abrirCelula(l, "data")}>
                        {campoEditando(l, "data") ? (
                          <input
                            autoFocus
                            type="date"
                            className="field !py-1 !px-1.5 text-sm"
                            value={rascunho}
                            onChange={(e) => setRascunho(e.target.value)}
                            onBlur={() => salvarCelula(l)}
                            onKeyDown={teclas(l)}
                          />
                        ) : (
                          diaMes(l.data)
                        )}
                      </td>
                      <td className={celulaClasse} onClick={() => !campoEditando(l, "descricao") && abrirCelula(l, "descricao")}>
                        {campoEditando(l, "descricao") ? (
                          <input
                            autoFocus
                            maxLength={120}
                            className="field !py-1 !px-1.5 text-sm"
                            value={rascunho}
                            onChange={(e) => setRascunho(e.target.value)}
                            onBlur={() => salvarCelula(l)}
                            onKeyDown={teclas(l)}
                          />
                        ) : (
                          <span className="flex max-w-[320px] items-center gap-1.5 font-medium" title={l.observacao ?? undefined}>
                            <span className="truncate">{l.descricao}</span>
                            {l.recorrente_id && <Repeat size={13} role="img" aria-label="Repete todo mês" className="shrink-0 text-ink-3" />}
                          </span>
                        )}
                      </td>
                      <td className={celulaClasse} onClick={() => !campoEditando(l, "categoria") && abrirCelula(l, "categoria")}>
                        {campoEditando(l, "categoria") ? (
                          <select
                            autoFocus
                            className="field !py-1 !px-1.5 text-sm"
                            value={rascunho}
                            onChange={(e) => salvarCelula(l, e.target.value)}
                            onBlur={() => setCelula(null)}
                            onKeyDown={teclas(l)}
                          >
                            <option value="">Sem categoria</option>
                            {daVez.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.nome}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className={`block truncate ${l.categoria_id ? "" : "text-ink-3"}`}>
                            {l.tipo === "transferencia" || l.tipo === "pagamento_fatura" ? "—" : nomeCategoria(l.categoria_id) || "Sem categoria"}
                          </span>
                        )}
                      </td>
                      <td className="px-2 py-2 border-b border-line text-ink-2">
                        <span className="block truncate max-w-[170px]">{origemLancamento(l, contas, cartoes)}</span>
                      </td>
                      <td className="px-2 py-2 border-b border-line text-ink-2 whitespace-nowrap">{rotuloTipo(l)}</td>
                      <td
                        className={`${celulaClasse} text-right tabular font-semibold whitespace-nowrap ${
                          sinal > 0 ? "text-good" : sinal < 0 ? "" : "text-ink-2"
                        }`}
                        onClick={() => !campoEditando(l, "valor") && abrirCelula(l, "valor")}
                      >
                        {campoEditando(l, "valor") ? (
                          <input
                            autoFocus
                            inputMode="decimal"
                            className="field !py-1 !px-1.5 text-sm text-right tabular"
                            value={rascunho}
                            onChange={(e) => setRascunho(e.target.value)}
                            onBlur={() => salvarCelula(l)}
                            onKeyDown={teclas(l)}
                          />
                        ) : (
                          <>
                            {sinal > 0 ? "+ " : sinal < 0 ? "− " : ""}
                            {dinheiro(l.valor)}
                          </>
                        )}
                      </td>
                      <td className="px-2 py-2 border-b border-line">
                        <Situacao l={l} aoAlternar={alternarPago} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm text-ink-2 tabular">
            <span>
              {ordenados.length} de {lancamentos.length} {lancamentos.length === 1 ? "lançamento" : "lançamentos"}
              {filtrando ? " (filtrados)" : ""}
            </span>
            <span className="flex flex-wrap gap-x-4">
              <span className="text-good font-semibold">+ {dinheiro(entradas)}</span>
              <span className="font-semibold">− {dinheiro(saidas)}</span>
              <span className={entradas - saidas >= 0 ? "text-good font-semibold" : "text-bad font-semibold"}>
                = {dinheiro(entradas - saidas)}
              </span>
            </span>
          </div>
          <p className="mt-2 hidden text-xs text-ink-3 @3xl:block">
            Clique numa célula para editar. Compras no cartão abrem o formulário, porque mudar uma parcela refaz a compra toda. Pagamentos de fatura e movimentos de metas só dá para ver ou apagar.
          </p>
          <p className="mt-2 text-xs text-ink-3 @3xl:hidden">
            Toque num lançamento para editar e em Pago ou Previsto para trocar a situação.
          </p>
        </div>
      )}

      <Confirmar
        aberto={apagarLote}
        titulo={`Apagar ${marcados.length} ${marcados.length === 1 ? "lançamento" : "lançamentos"}?`}
        texto={
          marcadosComParcela > 0
            ? "Compras parceladas selecionadas saem inteiras, com todas as parcelas. Os saldos são recalculados."
            : "Eles saem do histórico e os saldos são recalculados."
        }
        aoCancelar={() => setApagarLote(false)}
        aoConfirmar={() => {
          setApagarLote(false);
          emLote("apagar");
        }}
      />
    </Painel>
  );
}
