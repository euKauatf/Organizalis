import { useState } from "react";
import { Campo, Botao, RodapeModal, Seletor } from "../ui";
import { dataCurta, dinheiro, hojeISO } from "../../lib/format";
import { useSalvo } from "../../lib/armazenamento";
import {
  lerValor,
  mesDaFatura,
  rotuloMes,
  valorParaCampo,
  type Cartao,
  type CategoriaFin,
  type Compra,
  type Conta,
  type Lancamento,
  type LancamentoDados,
} from "../../lib/financas";
import { SeletorCategoria, SeletorConta, SeletorOrigem } from "./CamposLancamento";
import { JanelaForm } from "./JanelaForm";

type Tipo = LancamentoDados["tipo"];

const TIPOS: { id: Tipo; rotulo: string; corAtiva?: string }[] = [
  { id: "saida", rotulo: "Saída", corAtiva: "text-[color-mix(in_srgb,var(--bad)_60%,var(--ink))]" },
  { id: "entrada", rotulo: "Entrada", corAtiva: "text-good" },
  { id: "transferencia", rotulo: "Transferência" },
];

const ULTIMOS_PADRAO: { conta: number | null; cartao?: number | null; saida: number | null; entrada: number | null } = {
  conta: null,
  cartao: null,
  saida: null,
  entrada: null,
};

const OPCOES_PARCELAS = Array.from({ length: 48 }, (_, i) => i + 1);

export function LancamentoForm({
  lancamento,
  contas,
  categorias,
  cartoes,
  compra,
  aoFechar,
  aoSalvar,
  aoApagar,
  aoVerRecorrente,
}: {
  lancamento: Lancamento | null;
  contas: Conta[];
  categorias: CategoriaFin[];
  cartoes: Cartao[];
  compra?: Compra | null;
  aoFechar: () => void;
  aoSalvar: (d: LancamentoDados) => Promise<boolean>;
  aoApagar?: () => void;
  aoVerRecorrente: (id: number) => void;
}) {
  const [ultimos, setUltimos] = useSalvo("financas:ultimos", ULTIMOS_PADRAO);
  const ativas = contas.filter((c) => !c.arquivada || c.id === lancamento?.conta_id || c.id === lancamento?.conta_destino_id);
  const cartoesAtivos = cartoes.filter((c) => !c.arquivado || c.id === lancamento?.cartao_id);
  const primeiraConta = contas.find((c) => !c.arquivada)?.id ?? null;

  const inicial = () => {
    if (lancamento) {
      return {
        tipo: (lancamento.tipo === "pagamento_fatura" ? "saida" : lancamento.tipo) as Tipo,
        valor: valorParaCampo(compra?.valor ?? lancamento.valor),
        descricao: lancamento.descricao,
        data: (compra?.data ?? lancamento.data).slice(0, 10),
        conta: lancamento.conta_id ?? primeiraConta,
        cartao: lancamento.cartao_id,
        parcelas: compra?.parcelas ?? 1,
        destino: lancamento.conta_destino_id,
        categoria: lancamento.categoria_id,
        previsto: !lancamento.pago,
        observacao: lancamento.observacao ?? "",
      };
    }
    const conta = contas.some((c) => c.id === ultimos.conta && !c.arquivada) ? ultimos.conta : primeiraConta;
    const cartao = cartoes.some((c) => c.id === ultimos.cartao && !c.arquivado) ? (ultimos.cartao ?? null) : null;
    return {
      tipo: "saida" as Tipo,
      valor: "",
      descricao: "",
      data: hojeISO(),
      conta,
      cartao,
      parcelas: 1,
      destino: contas.find((c) => !c.arquivada && c.id !== conta)?.id ?? null,
      categoria: ultimos.saida,
      previsto: false,
      observacao: "",
    };
  };
  const [ini] = useState(inicial);
  const [tipo, setTipo] = useState<Tipo>(ini.tipo);
  const [valor, setValor] = useState(ini.valor);
  const [descricao, setDescricao] = useState(ini.descricao);
  const [data, setData] = useState(ini.data);
  const [contaId, setContaId] = useState<number | null>(ini.conta);
  const [cartaoId, setCartaoId] = useState<number | null>(ini.cartao);
  const [parcelas, setParcelas] = useState(ini.parcelas);
  const [destinoId, setDestinoId] = useState<number | null>(ini.destino);
  const [categoriaId, setCategoriaId] = useState<number | null>(ini.categoria);
  const [previsto, setPrevisto] = useState(ini.previsto);
  const [observacao, setObservacao] = useState(ini.observacao);
  const [previstoEscolhido, setPrevistoEscolhido] = useState(false);
  const [repetir, setRepetir] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  const noCartao = tipo === "saida" && cartaoId !== null;
  const cartao = noCartao ? cartoes.find((c) => c.id === cartaoId) : undefined;
  const recorrenteId = lancamento?.recorrente_id ?? null;
  const podeRepetir = !recorrenteId && !cartao?.arquivado && tipo !== "transferencia" && !(noCartao && parcelas > 1) && !lancamento?.parcela_total;
  const valorLido = lerValor(valor);
  const daVez = categorias.filter((c) => c.tipo === tipo && (!c.arquivada || c.id === categoriaId));

  const agendado = !noCartao && !previsto && data > hojeISO();
  const mesmaFatura = !!lancamento && cartaoId === lancamento.cartao_id && data === ini.data;
  const mesFatura = cartao && ((mesmaFatura && compra?.fatura_mes) || mesDaFatura(data, cartao.dia_fechamento, cartao.dia_vencimento));

  const mudarData = (nova: string) => {
    setData(nova);
    if (!previstoEscolhido) setPrevisto(ini.previsto || nova > hojeISO());
  };

  const mudarTipo = (t: Tipo) => {
    setTipo(t);
    setErro(null);
    if (t === "entrada") setCategoriaId(ultimos.entrada);
    if (t === "saida") setCategoriaId(ultimos.saida);
    if (t === "transferencia" && destinoId === contaId) {
      setDestinoId(ativas.find((c) => c.id !== contaId)?.id ?? null);
    }
  };

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (salvando) return;
    const v = lerValor(valor);
    if (!(v > 0)) return setErro("Informe um valor maior que zero.");
    if (!noCartao && !contaId) return setErro("Escolha a conta.");
    if (tipo === "transferencia" && (!destinoId || destinoId === contaId)) {
      return setErro("Escolha duas contas diferentes.");
    }
    if (tipo !== "transferencia" && !descricao.trim()) return setErro("Descreva o lançamento.");
    const categoriaValida = daVez.some((c) => c.id === categoriaId) ? categoriaId : null;

    setSalvando(true);
    const ok = await aoSalvar({
      tipo,
      valor: v,
      descricao: descricao.trim(),
      data,
      conta_id: noCartao ? null : contaId,
      conta_destino_id: tipo === "transferencia" ? destinoId : null,
      cartao_id: noCartao ? cartaoId : null,
      parcelas: noCartao ? parcelas : 1,
      categoria_id: tipo === "transferencia" ? null : categoriaValida,
      pago: noCartao || !previsto,
      observacao: observacao.trim() || null,
      repetir: podeRepetir && repetir,
    });
    setSalvando(false);
    if (ok && !lancamento) {
      setUltimos((u) => ({
        conta: noCartao ? u.conta : contaId,
        cartao: tipo === "saida" ? cartaoId : (u.cartao ?? null),
        saida: tipo === "saida" ? categoriaValida : u.saida,
        entrada: tipo === "entrada" ? categoriaValida : u.entrada,
      }));
    }
  };

  const rotuloPrevisto =
    tipo === "entrada" ? "Ainda vou receber" : tipo === "saida" ? "Ainda vou pagar" : "Ainda vai acontecer";

  return (
    <JanelaForm aberto aoFechar={aoFechar} titulo={lancamento ? (lancamento.parcela_total ? "Editar compra parcelada" : "Editar lançamento") : "Novo lançamento"} largura="max-w-lg">
      <form onSubmit={enviar} className="space-y-4" noValidate>
        <Seletor rotulo="Tipo" cheia opcoes={TIPOS} atual={tipo} aoMudar={mudarTipo} />

        <div className="grid grid-cols-[1fr_auto] gap-3">
          <Campo rotulo="Valor">
            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-3 font-semibold">R$</span>
              <input
                autoFocus
                inputMode="decimal"
                className="field h-12 !pl-11 tabular text-xl font-semibold"
                placeholder="0,00"
                value={valor}
                onChange={(e) => setValor(e.target.value)}
              />
            </div>
          </Campo>
          <Campo rotulo="Data">
            <input type="date" className="field h-12" value={data} onChange={(e) => e.target.value && mudarData(e.target.value)} />
          </Campo>
        </div>

        <Campo rotulo={tipo === "transferencia" ? "Descrição (opcional)" : "Descrição"}>
          <input
            className="field"
            maxLength={120}
            value={descricao}
            onChange={(e) => setDescricao(e.target.value)}
            placeholder={
              tipo === "saida" ? "Almoço no centro" : tipo === "entrada" ? "Salário de dezembro" : "Guardar na poupança"
            }
          />
        </Campo>

        {tipo === "transferencia" ? (
          <div className="grid grid-cols-2 gap-3">
            <Campo rotulo="Sai de">
              <SeletorConta contas={ativas} valor={contaId} aoMudar={setContaId} />
            </Campo>
            <Campo rotulo="Vai para">
              <SeletorConta contas={ativas} valor={destinoId} aoMudar={setDestinoId} />
            </Campo>
          </div>
        ) : (
          <>
            {tipo === "saida" && cartoesAtivos.length > 0 ? (
              <div className={noCartao && !recorrenteId ? "grid grid-cols-[1fr_auto] gap-3" : ""}>
                <Campo rotulo="Sai de">
                  <SeletorOrigem
                    contas={ativas}
                    cartoes={cartoesAtivos}
                    contaId={contaId}
                    cartaoId={noCartao ? cartaoId : null}
                    aoMudar={(o) => {
                      setContaId(o.conta);
                      setCartaoId(o.cartao);
                      if (o.cartao === null) setParcelas(1);
                    }}
                  />
                </Campo>
                {noCartao && !recorrenteId && (
                  <Campo rotulo="Parcelas">
                    <select className="field" value={parcelas} onChange={(e) => setParcelas(Number(e.target.value))}>
                      {OPCOES_PARCELAS.map((n) => (
                        <option key={n} value={n}>
                          {n === 1 ? "À vista" : `${n}x`}
                        </option>
                      ))}
                    </select>
                  </Campo>
                )}
              </div>
            ) : (
              <Campo rotulo={tipo === "entrada" ? "Entra em" : "Sai de"}>
                <SeletorConta contas={ativas} valor={contaId} aoMudar={setContaId} />
              </Campo>
            )}
            {cartao && (
              <p className="text-sm text-ink-2 -mt-1">
                {parcelas > 1 && valorLido > 0 && (
                  <>
                    {parcelas}x de <span className="font-semibold tabular">{dinheiro(valorLido / parcelas)}</span>.{" "}
                  </>
                )}
                {parcelas > 1 ? "A primeira entra" : "Entra"} na fatura de{" "}
                <span className="font-semibold">{mesFatura && rotuloMes(mesFatura)}</span>
                {" "}(fecha dia {cartao.dia_fechamento}, vence dia {cartao.dia_vencimento}).
                {lancamento?.parcela_total ? " Salvar refaz todas as parcelas da compra." : ""}
              </p>
            )}
            <SeletorCategoria
              categorias={daVez}
              valor={categoriaId}
              aoMudar={setCategoriaId}
              vazio={`Nenhuma categoria de ${tipo === "entrada" ? "entrada" : "saída"}. Crie em Contas e categorias.`}
            />
          </>
        )}

        <div className="flex flex-wrap gap-x-6 gap-y-1">
          {!noCartao && (
            <label className="flex items-center gap-2.5 min-h-9 text-sm font-medium text-ink-2 cursor-pointer select-none w-fit">
              <input
                type="checkbox"
                className="w-4 h-4 accent-[var(--accent)]"
                checked={previsto}
                onChange={(e) => {
                  setPrevisto(e.target.checked);
                  setPrevistoEscolhido(true);
                }}
              />
              {rotuloPrevisto}
            </label>
          )}
          {podeRepetir && (
            <label className="flex items-center gap-2.5 min-h-9 text-sm font-medium text-ink-2 cursor-pointer select-none w-fit">
              <input type="checkbox" className="w-4 h-4 accent-[var(--accent)]" checked={repetir} onChange={(e) => setRepetir(e.target.checked)} />
              Repetir todo mês
            </label>
          )}
        </div>
        {agendado && (
          <p className="text-sm text-ink-2">
            {tipo === "entrada" ? "Entra no saldo" : "Sai do saldo"} sozinho em {dataCurta(data)}, sem você confirmar.
          </p>
        )}
        {recorrenteId && (
          <p className="text-sm text-ink-2">
            Isso se repete todo mês. O que você mudar aqui vale só para este lançamento.{" "}
            <button type="button" className="font-semibold text-accent-text underline underline-offset-2" onClick={() => aoVerRecorrente(recorrenteId)}>
              Mudar todos os meses
            </button>
          </p>
        )}

        <Campo rotulo="Observação (opcional)">
          <textarea className="field min-h-[68px] resize-y" value={observacao} onChange={(e) => setObservacao(e.target.value)} />
        </Campo>

        {erro && (
          <p role="alert" className="text-sm font-medium text-bad">
            {erro}
          </p>
        )}

        <RodapeModal>
          {lancamento && aoApagar && (
            <Botao type="button" variante="fantasma" className="mr-auto !text-bad" onClick={aoApagar}>
              Apagar
            </Botao>
          )}
          <Botao type="button" variante="secundario" onClick={aoFechar}>
            Cancelar
          </Botao>
          <Botao type="submit" carregando={salvando}>
            {lancamento ? "Salvar" : "Adicionar"}
          </Botao>
        </RodapeModal>
      </form>
    </JanelaForm>
  );
}
