import { useState } from "react";
import { Pencil, Plus } from "lucide-react";
import { Painel, Botao, Modal, Campo, Esqueleto, AvisoErro } from "../../ui";
import { useToast } from "../../ui/Toast";
import { api, mensagemDeErro } from "../../../lib/api";
import { useCarregar } from "../../../lib/hooks";
import { capitalizar, dinheiro, MESES } from "../../../lib/format";
import { lerValor, nivelOrcamento, valorParaCampo, type LinhaOrcamento, type Orcamentos } from "../../../lib/financas";
import { SeloCategoria } from "../Pecas";

const COR_NIVEL = { ok: "var(--good)", perto: "var(--gold)", estourou: "var(--bad)" };

function limiteDe(l: LinhaOrcamento): number | null {
  return l.limite_mes ?? l.limite_padrao;
}

export function AbaOrcamento({ mes, versao, aoMudar }: { mes: string; versao: number; aoMudar: () => void }) {
  const [editando, setEditando] = useState<LinhaOrcamento | null>(null);
  const dados = useCarregar(() => api<Orcamentos>(`/api/financas/orcamentos?mes=${mes}`), [mes, versao], null as Orcamentos | null);
  const [a, m] = mes.split("-").map(Number);
  const nomeMes = `${capitalizar(MESES[m - 1])} de ${a}`;

  if (dados.erro) return <AvisoErro texto={dados.erro} aoTentar={dados.recarregar} />;
  if (!dados.dados) return <Esqueleto className="h-72 rounded-2xl" />;

  const linhas = dados.dados.categorias;
  const comLimite = linhas.filter((l) => limiteDe(l) !== null);
  const semLimite = linhas.filter((l) => limiteDe(l) === null);
  const orcado = comLimite.reduce((s, l) => s + (limiteDe(l) ?? 0), 0);
  const gasto = comLimite.reduce((s, l) => s + l.gasto, 0);
  const previsto = comLimite.reduce((s, l) => s + l.previsto, 0);
  const foraDoOrcamento = semLimite.reduce((s, l) => s + l.gasto, 0) + dados.dados.sem_categoria;
  const estouradas = comLimite.filter((l) => nivelOrcamento(l.gasto, limiteDe(l) ?? 0) === "estourou");
  const sobra = orcado - gasto;
  const pct = orcado > 0 ? Math.min(100, (gasto / orcado) * 100) : 0;

  const depois = () => {
    dados.recarregar();
    aoMudar();
  };

  return (
    <div className="space-y-6">
      <Painel className="p-5 sm:p-6">
        <p className="text-sm text-ink-2">{nomeMes}</p>
        {comLimite.length === 0 ? (
          <div className="mt-1">
            <p className="font-semibold text-lg">Nenhum limite definido ainda</p>
            <p className="text-sm text-ink-3 mt-1 max-w-xl">
              Escolha quanto quer gastar por mês em cada categoria. O limite vale para todos os meses, e dá para ajustar um mês específico quando precisar.
            </p>
          </div>
        ) : (
          <>
            <div className="mt-1 flex flex-wrap gap-x-10 gap-y-3">
              <div>
                <p className="text-sm text-ink-3">Gasto</p>
                <p className="font-display text-3xl font-bold tracking-tight tabular">{dinheiro(gasto)}</p>
              </div>
              <div>
                <p className="text-sm text-ink-3">Orçado</p>
                <p className="font-display text-3xl font-bold tracking-tight tabular text-ink-2">{dinheiro(orcado)}</p>
              </div>
              <div>
                <p className="text-sm text-ink-3">{sobra >= 0 ? "Ainda cabe" : "Passou"}</p>
                <p className={`font-display text-3xl font-bold tracking-tight tabular ${sobra >= 0 ? "text-good" : "text-bad"}`}>
                  {dinheiro(Math.abs(sobra))}
                </p>
              </div>
            </div>
            <div className="mt-4 h-2.5 rounded-full bg-surface-2 overflow-hidden" aria-hidden>
              <div
                className="h-full rounded-full"
                style={{ width: `${pct}%`, background: COR_NIVEL[nivelOrcamento(gasto, orcado)] }}
              />
            </div>
            <p className="mt-2 text-sm text-ink-3">
              {estouradas.length > 0
                ? `${estouradas.length === 1 ? "1 categoria passou" : `${estouradas.length} categorias passaram`} do limite.`
                : "Nenhuma categoria passou do limite."}
              {previsto > 0.004 && ` Ainda faltam ${dinheiro(previsto)} previstos nessas categorias.`}
              {foraDoOrcamento > 0.004 && ` ${dinheiro(foraDoOrcamento)} foram gastos fora do orçamento.`}
            </p>
          </>
        )}
      </Painel>

      {comLimite.length > 0 && (
        <Painel className="p-4 sm:p-6">
          <h2 className="section-title mb-4">Com limite</h2>
          <ul className="space-y-5">
            {comLimite.map((l) => {
              const limite = limiteDe(l) ?? 0;
              const nivel = nivelOrcamento(l.gasto, limite);
              const pctGasto = limite > 0 ? Math.min(100, (l.gasto / limite) * 100) : 0;
              const pctPrevisto = limite > 0 ? Math.min(100 - pctGasto, (l.previsto / limite) * 100) : 0;
              const resta = limite - l.gasto;
              return (
                <li key={l.categoria_id} className="flex items-center gap-3">
                  <SeloCategoria cor={l.cor} icone={l.icone} />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-baseline justify-between gap-3">
                      <p className="font-medium truncate">
                        {l.nome}
                        {l.limite_mes !== null && (
                          <span className="ml-2 text-[11px] font-semibold uppercase tracking-wide text-ink-3">só este mês</span>
                        )}
                      </p>
                      <p className="text-sm tabular text-ink-3 shrink-0">
                        <span className="font-semibold text-ink">{dinheiro(l.gasto)}</span> de {dinheiro(limite)}
                      </p>
                    </div>
                    <div className="mt-1.5 h-2 rounded-full bg-surface-2 overflow-hidden flex" aria-hidden>
                      <div className="h-full" style={{ width: `${pctGasto}%`, background: COR_NIVEL[nivel] }} />
                      <div className="h-full opacity-35" style={{ width: `${pctPrevisto}%`, background: COR_NIVEL[nivel] }} />
                    </div>
                    <p className={`mt-1 text-xs tabular ${nivel === "estourou" ? "text-bad font-semibold" : "text-ink-3"}`}>
                      {resta >= 0 ? `Cabem mais ${dinheiro(resta)}` : `Passou ${dinheiro(-resta)}`}
                      {l.previsto > 0.004 && ` · ${dinheiro(l.previsto)} previsto`}
                    </p>
                  </div>
                  <button
                    onClick={() => setEditando(l)}
                    aria-label={`Mudar limite de ${l.nome}`}
                    className="grid place-items-center w-11 h-11 md:w-8 md:h-8 rounded-md text-ink-3 hover:text-ink hover:bg-surface-2"
                  >
                    <Pencil size={15} />
                  </button>
                </li>
              );
            })}
          </ul>
        </Painel>
      )}

      {semLimite.length > 0 && (
        <Painel className="p-4 sm:p-6">
          <h2 className="section-title">Sem limite</h2>
          <p className="text-sm text-ink-3 mt-0.5 mb-3">O que foi gasto neste mês, para ajudar a escolher um valor.</p>
          <ul className="divide-y divide-line">
            {semLimite.map((l) => (
              <li key={l.categoria_id} className="flex items-center gap-3 py-2.5">
                <SeloCategoria cor={l.cor} icone={l.icone} tamanho={32} />
                <span className="flex-1 min-w-0 font-medium truncate">{l.nome}</span>
                <span className="text-sm tabular text-ink-2">{dinheiro(l.gasto)}</span>
                <Botao variante="fantasma" tamanho="sm" onClick={() => setEditando(l)}>
                  <Plus size={15} /> Limite
                </Botao>
              </li>
            ))}
          </ul>
        </Painel>
      )}

      {editando && (
        <LimiteForm key={editando.categoria_id} linha={editando} mes={mes} nomeMes={nomeMes} aoFechar={() => setEditando(null)} aoMudar={depois} />
      )}
    </div>
  );
}

function LimiteForm({
  linha,
  mes,
  nomeMes,
  aoFechar,
  aoMudar,
}: {
  linha: LinhaOrcamento;
  mes: string;
  nomeMes: string;
  aoFechar: () => void;
  aoMudar: () => void;
}) {
  const toast = useToast();
  const atual = linha.limite_mes ?? linha.limite_padrao;
  const [valor, setValor] = useState(atual !== null ? valorParaCampo(atual) : "");
  const [soEsteMes, setSoEsteMes] = useState(linha.limite_mes !== null);
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (salvando) return;
    const v = lerValor(valor);
    if (!(v > 0)) return setErro("Informe um valor maior que zero.");
    setSalvando(true);
    try {
      await api("/api/financas/orcamentos", {
        method: "PUT",
        body: { categoria_id: linha.categoria_id, limite: v, mes: soEsteMes ? mes : null },
      });
      toast(soEsteMes ? `Limite de ${nomeMes.toLowerCase()} salvo.` : "Limite salvo.");
      aoFechar();
      aoMudar();
    } catch (err) {
      setErro(mensagemDeErro(err));
    } finally {
      setSalvando(false);
    }
  };

  const remover = async (doMes: boolean) => {
    try {
      await api(`/api/financas/orcamentos/${linha.categoria_id}${doMes ? `?mes=${mes}` : ""}`, { method: "DELETE" });
      toast(doMes ? "Ajuste do mês removido." : "Limite removido.");
      aoFechar();
      aoMudar();
    } catch (err) {
      setErro(mensagemDeErro(err));
    }
  };

  return (
    <Modal aberto aoFechar={aoFechar} titulo={`Limite de ${linha.nome}`} largura="max-w-md">
      <form onSubmit={enviar} className="space-y-4" noValidate>
        <Campo rotulo="Quanto gastar no máximo por mês">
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
        <p className="text-sm text-ink-3 -mt-1">Em {nomeMes.toLowerCase()} já foram {dinheiro(linha.gasto)}.</p>

        <fieldset className="space-y-2">
          <legend className="block text-sm font-semibold text-ink-2 mb-1">Vale para</legend>
          <label className="flex items-center gap-2.5 text-sm cursor-pointer w-fit">
            <input type="radio" name="escopo" className="w-4 h-4 accent-[var(--accent)]" checked={!soEsteMes} onChange={() => setSoEsteMes(false)} />
            Todos os meses
          </label>
          <label className="flex items-center gap-2.5 text-sm cursor-pointer w-fit">
            <input type="radio" name="escopo" className="w-4 h-4 accent-[var(--accent)]" checked={soEsteMes} onChange={() => setSoEsteMes(true)} />
            Só {nomeMes.toLowerCase()}
          </label>
        </fieldset>

        {erro && (
          <p role="alert" className="text-sm font-medium text-bad">
            {erro}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex flex-wrap gap-1">
            {linha.limite_mes !== null && (
              <Botao type="button" variante="fantasma" tamanho="sm" onClick={() => remover(true)}>
                Tirar ajuste do mês
              </Botao>
            )}
            {linha.limite_padrao !== null && (
              <Botao type="button" variante="fantasma" tamanho="sm" className="!text-bad" onClick={() => remover(false)}>
                Remover limite
              </Botao>
            )}
          </div>
          <div className="flex gap-2 ml-auto">
            <Botao type="button" variante="secundario" onClick={aoFechar}>
              Cancelar
            </Botao>
            <Botao type="submit" carregando={salvando}>
              Salvar
            </Botao>
          </div>
        </div>
      </form>
    </Modal>
  );
}
