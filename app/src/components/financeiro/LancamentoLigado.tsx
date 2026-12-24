import { Modal, Botao, RodapeModal } from "../ui";
import { dataLonga, dinheiro, lerData } from "../../lib/format";
import { detalheLancamento, rotuloMes, type Cartao, type CategoriaFin, type Conta, type Lancamento, type Meta } from "../../lib/financas";

export function LancamentoLigado({
  l,
  contas,
  categorias,
  cartoes,
  metas,
  aoFechar,
  aoApagar,
  aoVerFatura,
  aoVerMetas,
}: {
  l: Lancamento;
  contas: Conta[];
  categorias: CategoriaFin[];
  cartoes: Cartao[];
  metas: Meta[];
  aoFechar: () => void;
  aoApagar: () => void;
  aoVerFatura: () => void;
  aoVerMetas: () => void;
}) {
  const daFatura = l.tipo === "pagamento_fatura";
  const cartao = cartoes.find((c) => c.id === l.cartao_id);
  const meta = metas.find((m) => m.id === l.meta_id);
  const origem = daFatura
    ? [cartao?.nome, l.fatura_mes && `fatura de ${rotuloMes(l.fatura_mes)}`].filter(Boolean).join(", ")
    : meta
      ? `Meta ${meta.titulo}`
      : "Meta";

  return (
    <Modal aberto aoFechar={aoFechar} titulo={l.descricao}>
      <p className="font-display text-3xl font-bold tracking-tight tabular">{dinheiro(l.valor)}</p>
      <p className="mt-1 text-sm text-ink-2 wrap-anywhere">{origem}</p>
      <p className="text-sm text-ink-3 wrap-anywhere">
        {dataLonga(lerData(l.data))} · {detalheLancamento(l, contas, categorias, cartoes)}
      </p>
      <p className="mt-4 text-sm text-ink-2">
        {daFatura
          ? "Pagamento de fatura não se edita. Para corrigir, apague e pague de novo pela fatura."
          : "Este lançamento veio de uma meta. Para corrigir, apague e registre de novo na meta."}
      </p>
      <RodapeModal>
        <Botao type="button" variante="fantasma" className="mr-auto !text-bad" onClick={aoApagar}>
          Apagar
        </Botao>
        <Botao type="button" variante="secundario" onClick={aoFechar}>
          Fechar
        </Botao>
        {daFatura ? (
          cartao && !cartao.arquivado && <Botao onClick={aoVerFatura}>Ver fatura</Botao>
        ) : (
          <Botao onClick={aoVerMetas}>Ver metas</Botao>
        )}
      </RodapeModal>
    </Modal>
  );
}
