import { useState } from "react";
import { Campo, Botao, Confirmar, RodapeModal, Seletor } from "../../ui";
import { useToast } from "../../ui/Toast";
import { api, mensagemDeErro } from "../../../lib/api";
import {
  inicioSugerido,
  lerValor,
  passouNesteMes,
  rotuloMes,
  valorParaCampo,
  type Cartao,
  type CategoriaFin,
  type Conta,
  type Recorrente,
  type RecorrenteDados,
} from "../../../lib/financas";
import { hojeISO } from "../../../lib/format";
import { SeletorCategoria, SeletorConta, SeletorOrigem } from "../CamposLancamento";
import { JanelaForm } from "../JanelaForm";

const TIPOS: { id: Recorrente["tipo"]; rotulo: string; corAtiva?: string }[] = [
  { id: "saida", rotulo: "Saída", corAtiva: "text-[color-mix(in_srgb,var(--bad)_60%,var(--ink))]" },
  { id: "entrada", rotulo: "Entrada", corAtiva: "text-good" },
];

const DIAS = Array.from({ length: 31 }, (_, i) => i + 1);

export function RecorrenteForm({
  recorrente,
  contas,
  categorias,
  cartoes,
  aoFechar,
  aoMudar,
}: {
  recorrente: Recorrente | null;
  contas: Conta[];
  categorias: CategoriaFin[];
  cartoes: Cartao[];
  aoFechar: () => void;
  aoMudar: () => void;
}) {
  const toast = useToast();
  const contasAtivas = contas.filter((c) => !c.arquivada || c.id === recorrente?.conta_id);
  const cartoesAtivos = cartoes.filter((c) => !c.arquivado || c.id === recorrente?.cartao_id);
  const mesAtual = hojeISO().slice(0, 7);

  const [tipo, setTipo] = useState<Recorrente["tipo"]>(recorrente?.tipo ?? "saida");
  const [valor, setValor] = useState(recorrente ? valorParaCampo(recorrente.valor) : "");
  const [descricao, setDescricao] = useState(recorrente?.descricao ?? "");
  const [dia, setDia] = useState(recorrente?.dia ?? Number(hojeISO().slice(8, 10)));
  const [contaId, setContaId] = useState<number | null>(
    recorrente ? recorrente.conta_id : (contas.find((c) => !c.arquivada)?.id ?? null),
  );
  const [cartaoId, setCartaoId] = useState<number | null>(recorrente?.cartao_id ?? null);
  const [categoriaId, setCategoriaId] = useState<number | null>(recorrente?.categoria_id ?? null);
  const [inicioEscolhido, setInicio] = useState<string | null>(recorrente?.inicio.slice(0, 7) ?? null);
  const [fim, setFim] = useState(recorrente?.fim?.slice(0, 7) ?? "");
  const [ativo, setAtivo] = useState(recorrente?.ativo ?? true);
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [apagar, setApagar] = useState(false);

  const inicio = inicioEscolhido ?? inicioSugerido(dia);
  const jaComecou = !!recorrente && recorrente.inicio.slice(0, 7) < mesAtual;
  const estavaParado =
    !!recorrente &&
    (!recorrente.ativo ||
      (!!recorrente.fim && recorrente.fim.slice(0, 7) < mesAtual) ||
      contas.some((c) => c.id === recorrente.conta_id && c.arquivada) ||
      cartoes.some((c) => c.id === recorrente.cartao_id && c.arquivado));
  const volta = [inicio, inicioSugerido(dia)].sort()[1];
  const noCartao = tipo === "saida" && cartaoId !== null;
  const daVez = categorias.filter((c) => c.tipo === tipo && (!c.arquivada || c.id === categoriaId));

  const salvar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (salvando) return;
    const v = lerValor(valor);
    if (!(v > 0)) return setErro("Informe um valor maior que zero.");
    if (!descricao.trim()) return setErro("Descreva o que se repete.");
    if (!noCartao && !contaId) return setErro("Escolha a conta.");
    if (!inicio) return setErro("Escolha o mês em que começa.");
    if (fim && fim < inicio) return setErro("O último mês não pode vir antes do primeiro.");
    if (ativo && estavaParado && !recorrente.ativo && fim && fim < volta)
      return setErro(`Ele voltaria só em ${rotuloMes(volta)}, depois do último mês. Mude o último mês.`);
    setSalvando(true);
    setErro(null);
    const corpo: RecorrenteDados = {
      tipo,
      descricao: descricao.trim(),
      valor: v,
      categoria_id: daVez.some((c) => c.id === categoriaId) ? categoriaId : null,
      conta_id: noCartao ? null : contaId,
      cartao_id: noCartao ? cartaoId : null,
      dia,
      inicio: `${inicio}-01`,
      fim: fim ? `${fim}-01` : null,
      ativo,
    };
    try {
      if (recorrente) await api(`/api/financas/recorrentes/${recorrente.id}`, { method: "PUT", body: corpo });
      else await api("/api/financas/recorrentes", { method: "POST", body: corpo });
      toast(
        !recorrente
          ? "Recorrente criado."
          : recorrente.ativo && !ativo
            ? "Recorrente pausado."
            : !recorrente.ativo && ativo
              ? "Recorrente retomado."
              : "Recorrente atualizado.",
      );
      aoFechar();
      aoMudar();
    } catch (err) {
      setErro(mensagemDeErro(err));
    } finally {
      setSalvando(false);
    }
  };

  const confirmarApagar = async () => {
    if (!recorrente) return;
    setApagar(false);
    try {
      await api(`/api/financas/recorrentes/${recorrente.id}`, { method: "DELETE" });
      toast("Recorrente apagado.");
      aoFechar();
      aoMudar();
    } catch (err) {
      toast(mensagemDeErro(err), "erro");
    }
  };

  return (
    <>
      <JanelaForm aberto={!apagar} aoFechar={aoFechar} titulo={recorrente ? "Editar recorrente" : "Novo recorrente"} largura="max-w-lg">
        <form onSubmit={salvar} className="space-y-4" noValidate>
          <Seletor rotulo="Tipo" cheia opcoes={TIPOS} atual={tipo} aoMudar={setTipo} />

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
            <Campo rotulo="Todo dia">
              <select className="field h-12 tabular" value={dia} onChange={(e) => setDia(Number(e.target.value))}>
                {DIAS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </Campo>
          </div>
          {dia > 28 && <p className="text-sm text-ink-3 -mt-2">Nos meses mais curtos, cai no último dia.</p>}

          <Campo rotulo="Descrição">
            <input
              className="field"
              maxLength={120}
              value={descricao}
              onChange={(e) => setDescricao(e.target.value)}
              placeholder={tipo === "saida" ? "Aluguel" : "Salário"}
            />
          </Campo>

          <Campo
            rotulo={tipo === "entrada" ? "Entra em" : "Sai de"}
            dica={
              noCartao
                ? "Entra sozinho na fatura, no dia. Antes disso, fica como previsto."
                : tipo === "entrada"
                  ? "Fica como previsto até você confirmar que recebeu."
                  : "Fica como previsto até você confirmar que pagou."
            }
          >
            {tipo === "saida" && cartoesAtivos.length > 0 ? (
              <SeletorOrigem
                contas={contasAtivas}
                cartoes={cartoesAtivos}
                contaId={contaId}
                cartaoId={cartaoId}
                aoMudar={(o) => {
                  setContaId(o.conta);
                  setCartaoId(o.cartao);
                }}
              />
            ) : (
              <SeletorConta contas={contasAtivas} valor={contaId} aoMudar={setContaId} />
            )}
          </Campo>

          <SeletorCategoria
            categorias={daVez}
            valor={categoriaId}
            aoMudar={setCategoriaId}
            vazio={`Nenhuma categoria de ${tipo === "entrada" ? "entrada" : "saída"}. Crie em Contas e categorias.`}
          />

          <div className="grid gap-3 sm:grid-cols-2">
            <Campo rotulo={jaComecou ? "Começou em" : "Começa em"}>
              <input
                type="month"
                className="field"
                min={jaComecou ? undefined : mesAtual}
                disabled={jaComecou}
                value={inicio}
                onChange={(e) => setInicio(e.target.value || null)}
              />
            </Campo>
            <Campo rotulo="Último mês (opcional)">
              <input type="month" className="field" min={inicio} value={fim} onChange={(e) => setFim(e.target.value)} />
            </Campo>
          </div>
          {!recorrente && inicio === mesAtual && passouNesteMes(dia) && (
            <p className="text-sm text-ink-2">
              {noCartao ? "O deste mês já entra na fatura." : `O dia ${dia} já passou, então o deste mês entra como atrasado.`}
            </p>
          )}

          {recorrente && (
            <>
              <label className="flex items-center gap-2.5 text-sm font-medium text-ink-2 cursor-pointer select-none w-fit min-h-9">
                <input type="checkbox" className="w-4 h-4 accent-[var(--accent)]" checked={!ativo} onChange={(e) => setAtivo(!e.target.checked)} />
                Pausar por enquanto
              </label>
              <p className="text-sm text-ink-3">
                {ativo && estavaParado
                  ? `Volta a partir de ${rotuloMes(volta)}. Os meses parados não são criados.`
                  : ativo
                    ? "Salvar refaz os previstos deste mês em diante. O que já foi pago não muda."
                    : "Os previstos daqui para a frente saem. O que já foi pago ou está atrasado continua."}
              </p>
            </>
          )}

          {erro && (
            <p role="alert" className="text-sm font-medium text-bad">
              {erro}
            </p>
          )}

          <RodapeModal>
            {recorrente && (
              <Botao type="button" variante="fantasma" className="mr-auto !text-bad" onClick={() => setApagar(true)}>
                Apagar
              </Botao>
            )}
            <Botao type="button" variante="secundario" onClick={aoFechar}>
              Cancelar
            </Botao>
            <Botao type="submit" carregando={salvando}>
              {recorrente ? "Salvar" : "Criar"}
            </Botao>
          </RodapeModal>
        </form>
      </JanelaForm>
      <Confirmar
        aberto={apagar}
        titulo="Apagar recorrente?"
        texto={
          recorrente
            ? `"${recorrente.descricao}" para de se repetir e os previstos daqui para a frente saem. O que já foi pago ou está atrasado continua.`
            : undefined
        }
        aoCancelar={() => setApagar(false)}
        aoConfirmar={confirmarApagar}
      />
    </>
  );
}
