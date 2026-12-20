import { useState } from "react";
import { Archive, Plus } from "lucide-react";
import { Painel, Vazio, Botao, Modal, Campo, Confirmar } from "../ui";
import { useToast } from "../ui/Toast";
import { api, mensagemDeErro } from "../../lib/api";
import { dinheiro } from "../../lib/format";
import type { CorCategoria } from "../../lib/types";
import {
  TIPOS_CONTA,
  hexDaCor,
  lerValor,
  valorParaCampo,
  type CategoriaFin,
  type Conta,
  type SaldoConta,
  type TipoCategoria,
  type TipoConta,
} from "../../lib/financas";
import { SeloCategoria, SeletorCor, SeletorIcone } from "./Pecas";

export function AbaAjustes({
  contas,
  saldos,
  categorias,
  contaNova,
  aoFecharContaNova,
  aoMudar,
}: {
  contas: Conta[];
  saldos: SaldoConta[];
  categorias: CategoriaFin[];
  contaNova: boolean;
  aoFecharContaNova: () => void;
  aoMudar: () => void;
}) {
  const [conta, setConta] = useState<Conta | null>(null);
  const [categoria, setCategoria] = useState<CategoriaFin | NovaCategoria | null>(null);
  const contaAberta = contaNova ? CONTA_VAZIA : conta;

  return (
    <div className="grid gap-6 lg:grid-cols-2 items-start">
      <Painel className="p-4 sm:p-6">
        <div className="flex items-center justify-between gap-3 mb-3">
          <div>
            <h2 className="section-title">Contas</h2>
            <p className="text-sm text-ink-3 mt-0.5">Onde o seu dinheiro está: banco, poupança, carteira.</p>
          </div>
          <Botao tamanho="sm" variante="secundario" onClick={() => setConta(CONTA_VAZIA)}>
            <Plus size={15} /> Conta
          </Botao>
        </div>
        {contas.length === 0 ? (
          <Vazio titulo="Nenhuma conta ainda" texto="Crie a primeira para começar a lançar." />
        ) : (
          <ul className="divide-y divide-line">
            {contas.map((c) => {
              const saldo = saldos.find((s) => s.id === c.id)?.saldo;
              return (
                <li key={c.id}>
                  <button
                    onClick={() => setConta(c)}
                    className={`w-full flex items-center gap-3 py-3 text-left rounded-lg hover:bg-surface-2 -mx-2 px-2 ${c.arquivada ? "opacity-60" : ""}`}
                  >
                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: hexDaCor(c.cor) }} />
                    <span className="flex-1 min-w-0">
                      <span className="block font-medium truncate">{c.nome}</span>
                      <span className="block text-xs text-ink-3">
                        {TIPOS_CONTA[c.tipo]}
                        {c.arquivada && " · arquivada"}
                      </span>
                    </span>
                    {saldo !== undefined && <span className="tabular font-semibold">{dinheiro(saldo)}</span>}
                    {c.arquivada && <Archive size={15} className="text-ink-3" />}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </Painel>

      <Painel className="p-4 sm:p-6">
        <h2 className="section-title">Categorias</h2>
        <p className="text-sm text-ink-3 mt-0.5 mb-4">Toque numa categoria para mudar nome, cor ou ícone.</p>
        {(["saida", "entrada"] as const).map((tipo) => (
          <div key={tipo} className="mb-5 last:mb-0">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-sm font-semibold text-ink-2">{tipo === "saida" ? "Saídas" : "Entradas"}</h3>
              <Botao tamanho="sm" variante="fantasma" onClick={() => setCategoria(tipo === "saida" ? "nova-saida" : "nova-entrada")}>
                <Plus size={15} /> Nova
              </Botao>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {categorias
                .filter((c) => c.tipo === tipo)
                .map((c) => (
                  <button
                    key={c.id}
                    onClick={() => setCategoria(c)}
                    className={`inline-flex items-center gap-1.5 min-h-9 pl-1 pr-3 rounded-full border border-line text-sm font-medium text-ink-2 hover:border-ink-3 hover:text-ink ${
                      c.arquivada ? "opacity-55" : ""
                    }`}
                  >
                    <SeloCategoria cor={c.cor} icone={c.icone} tamanho={26} />
                    {c.nome}
                  </button>
                ))}
            </div>
          </div>
        ))}
      </Painel>

      {contaAberta && (
        <ContaForm
          key={contaAberta.id || "nova"}
          conta={contaAberta}
          aoFechar={() => {
            setConta(null);
            aoFecharContaNova();
          }}
          aoMudar={aoMudar}
        />
      )}
      {categoria && (
        <CategoriaForm
          key={typeof categoria === "object" ? categoria.id : categoria}
          categoria={categoria}
          aoFechar={() => setCategoria(null)}
          aoMudar={aoMudar}
        />
      )}
    </div>
  );
}

type NovaCategoria = "nova-saida" | "nova-entrada";

const CONTA_VAZIA: Conta = { id: 0, nome: "", tipo: "corrente", cor: "azul", saldo_inicial: 0, arquivada: false };

function ContaForm({ conta, aoFechar, aoMudar }: { conta: Conta; aoFechar: () => void; aoMudar: () => void }) {
  const toast = useToast();
  const [f, setF] = useState({
    nome: conta.nome,
    tipo: conta.tipo,
    cor: conta.cor,
    saldo: conta.id ? valorParaCampo(conta.saldo_inicial) : "",
    arquivada: conta.arquivada,
  });
  const [salvando, setSalvando] = useState(false);
  const [apagar, setApagar] = useState(false);
  const editando = conta.id !== 0;

  const salvar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (salvando) return;
    const saldo = f.saldo.trim() ? lerValor(f.saldo) : 0;
    if (Number.isNaN(saldo)) return toast("Saldo inicial inválido.", "erro");
    setSalvando(true);
    try {
      const corpo = { nome: f.nome, tipo: f.tipo, cor: f.cor, saldo_inicial: saldo, arquivada: f.arquivada };
      if (editando) await api(`/api/financas/contas/${conta.id}`, { method: "PUT", body: corpo });
      else await api("/api/financas/contas", { method: "POST", body: corpo });
      toast(editando ? "Conta atualizada." : "Conta criada.");
      aoFechar();
      aoMudar();
    } catch (err) {
      toast(mensagemDeErro(err), "erro");
    } finally {
      setSalvando(false);
    }
  };

  const confirmarApagar = async () => {
    setApagar(false);
    try {
      await api(`/api/financas/contas/${conta.id}`, { method: "DELETE" });
      toast("Conta apagada.");
      aoFechar();
      aoMudar();
    } catch (err) {
      toast(mensagemDeErro(err), "erro");
    }
  };

  return (
    <>
      <Modal aberto={!apagar} aoFechar={aoFechar} titulo={editando ? "Editar conta" : "Nova conta"}>
        <form onSubmit={salvar} className="space-y-4">
          <Campo rotulo="Nome">
            <input required autoFocus maxLength={60} className="field" placeholder="Nubank" value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} />
          </Campo>
          <div className="grid grid-cols-2 gap-3">
            <Campo rotulo="Tipo">
              <select className="field" value={f.tipo} onChange={(e) => setF({ ...f, tipo: e.target.value as TipoConta })}>
                {(Object.keys(TIPOS_CONTA) as TipoConta[]).map((t) => (
                  <option key={t} value={t}>
                    {TIPOS_CONTA[t]}
                  </option>
                ))}
              </select>
            </Campo>
            <Campo rotulo="Saldo inicial (R$)" dica="Quanto tinha quando começou a usar aqui.">
              <input inputMode="decimal" className="field tabular" placeholder="0,00" value={f.saldo} onChange={(e) => setF({ ...f, saldo: e.target.value })} />
            </Campo>
          </div>
          <fieldset>
            <legend className="block text-sm font-semibold text-ink-2 mb-2">Cor</legend>
            <SeletorCor valor={f.cor} aoMudar={(cor) => setF({ ...f, cor })} />
          </fieldset>
          {editando && (
            <label className="flex items-center gap-2.5 text-sm font-medium text-ink-2 cursor-pointer w-fit">
              <input type="checkbox" className="w-4 h-4 accent-[var(--accent)]" checked={f.arquivada} onChange={(e) => setF({ ...f, arquivada: e.target.checked })} />
              Arquivada (some do painel e dos formulários, o histórico fica)
            </label>
          )}
          <div className="flex items-center justify-between gap-2 pt-2">
            {editando ? (
              <Botao type="button" variante="fantasma" className="!text-bad" onClick={() => setApagar(true)}>
                Apagar
              </Botao>
            ) : (
              <span />
            )}
            <div className="flex gap-2">
              <Botao type="button" variante="secundario" onClick={aoFechar}>
                Cancelar
              </Botao>
              <Botao type="submit" carregando={salvando}>
                {editando ? "Salvar" : "Criar conta"}
              </Botao>
            </div>
          </div>
        </form>
      </Modal>
      <Confirmar
        aberto={apagar}
        titulo="Apagar conta?"
        texto={`"${conta.nome}" só pode ser apagada se não tiver lançamentos. Se tiver, arquive.`}
        aoCancelar={() => setApagar(false)}
        aoConfirmar={confirmarApagar}
      />
    </>
  );
}

function CategoriaForm({
  categoria,
  aoFechar,
  aoMudar,
}: {
  categoria: CategoriaFin | NovaCategoria;
  aoFechar: () => void;
  aoMudar: () => void;
}) {
  const toast = useToast();
  const existente = typeof categoria === "object" ? categoria : null;
  const [f, setF] = useState<{ nome: string; tipo: TipoCategoria; cor: CorCategoria; icone: string; arquivada: boolean }>(
    existente
      ? { nome: existente.nome, tipo: existente.tipo, cor: existente.cor, icone: existente.icone, arquivada: existente.arquivada }
      : { nome: "", tipo: categoria === "nova-saida" ? "saida" : "entrada", cor: "azul", icone: "circulo", arquivada: false },
  );
  const [salvando, setSalvando] = useState(false);
  const [apagar, setApagar] = useState(false);

  const salvar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (salvando) return;
    setSalvando(true);
    try {
      if (existente) await api(`/api/financas/categorias/${existente.id}`, { method: "PUT", body: f });
      else await api("/api/financas/categorias", { method: "POST", body: f });
      toast(existente ? "Categoria atualizada." : "Categoria criada.");
      aoFechar();
      aoMudar();
    } catch (err) {
      toast(mensagemDeErro(err), "erro");
    } finally {
      setSalvando(false);
    }
  };

  const confirmarApagar = async () => {
    setApagar(false);
    if (!existente) return;
    try {
      await api(`/api/financas/categorias/${existente.id}`, { method: "DELETE" });
      toast("Categoria apagada.");
      aoFechar();
      aoMudar();
    } catch (err) {
      toast(mensagemDeErro(err), "erro");
    }
  };

  return (
    <>
      <Modal aberto={!apagar} aoFechar={aoFechar} titulo={existente ? "Editar categoria" : "Nova categoria"}>
        <form onSubmit={salvar} className="space-y-4">
          <div className="flex items-end gap-3">
            <SeloCategoria cor={f.cor} icone={f.icone} tamanho={44} />
            <Campo rotulo="Nome" className="flex-1">
              <input required autoFocus maxLength={40} className="field" placeholder="Assinaturas" value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} />
            </Campo>
          </div>
          <div className="grid grid-cols-2 gap-1 p-1 bg-surface-2 rounded-xl" role="radiogroup" aria-label="Tipo">
            {(["saida", "entrada"] as const).map((t) => (
              <button
                key={t}
                type="button"
                role="radio"
                aria-checked={f.tipo === t}
                onClick={() => setF({ ...f, tipo: t })}
                className={`min-h-9 rounded-lg text-sm font-semibold transition-colors ${f.tipo === t ? "bg-surface shadow-sm text-ink" : "text-ink-2"}`}
              >
                {t === "saida" ? "Saída" : "Entrada"}
              </button>
            ))}
          </div>
          <fieldset>
            <legend className="block text-sm font-semibold text-ink-2 mb-2">Cor</legend>
            <SeletorCor valor={f.cor} aoMudar={(cor) => setF({ ...f, cor })} />
          </fieldset>
          <fieldset>
            <legend className="block text-sm font-semibold text-ink-2 mb-2">Ícone</legend>
            <SeletorIcone valor={f.icone} aoMudar={(icone) => setF({ ...f, icone })} />
          </fieldset>
          {existente && (
            <label className="flex items-center gap-2.5 text-sm font-medium text-ink-2 cursor-pointer w-fit">
              <input type="checkbox" className="w-4 h-4 accent-[var(--accent)]" checked={f.arquivada} onChange={(e) => setF({ ...f, arquivada: e.target.checked })} />
              Arquivada (não aparece ao lançar)
            </label>
          )}
          <div className="flex items-center justify-between gap-2 pt-2">
            {existente ? (
              <Botao type="button" variante="fantasma" className="!text-bad" onClick={() => setApagar(true)}>
                Apagar
              </Botao>
            ) : (
              <span />
            )}
            <div className="flex gap-2">
              <Botao type="button" variante="secundario" onClick={aoFechar}>
                Cancelar
              </Botao>
              <Botao type="submit" carregando={salvando}>
                {existente ? "Salvar" : "Criar categoria"}
              </Botao>
            </div>
          </div>
        </form>
      </Modal>
      <Confirmar
        aberto={apagar}
        titulo="Apagar categoria?"
        texto={existente ? `Os lançamentos de "${existente.nome}" continuam, só ficam sem categoria.` : undefined}
        aoCancelar={() => setApagar(false)}
        aoConfirmar={confirmarApagar}
      />
    </>
  );
}
