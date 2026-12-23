import { useState } from "react";
import { CheckCircle2, History, Pencil, Plus, Target } from "lucide-react";
import { Painel, Botao, Vazio } from "../../ui";
import { dataCurta, dinheiro, lerData, MESES } from "../../../lib/format";
import { hexDaCor, ritmoMeta, type Conta, type Meta } from "../../../lib/financas";
import { SeloCategoria } from "../Pecas";
import { MetaForm } from "./MetaForm";
import { MovimentoForm, type TipoMovimento } from "./MovimentoForm";
import { HistoricoMeta } from "./HistoricoMeta";

function textoPrazo(prazo: string): string {
  const d = lerData(prazo);
  return `${MESES[d.getMonth()]} de ${d.getFullYear()}`;
}

export function AbaMetas({ metas, contas, aoMudar }: { metas: Meta[]; contas: Conta[]; aoMudar: () => void }) {
  const [form, setForm] = useState<{ aberto: boolean; meta: Meta | null }>({ aberto: false, meta: null });
  const [movimento, setMovimento] = useState<{ meta: Meta; tipo: TipoMovimento } | null>(null);
  const [historico, setHistorico] = useState<Meta | null>(null);

  const abertas = metas.filter((m) => !m.concluida_em);
  const cumpridas = metas.filter((m) => m.concluida_em);
  const totalGuardado = metas.reduce((s, m) => s + m.guardado, 0);
  const guardadoMes = metas.reduce((s, m) => s + m.guardado_mes, 0);
  const faltaTotal = abertas.reduce((s, m) => s + Math.max(0, m.valor_alvo - m.guardado), 0);

  return (
    <div className="space-y-6">
      <Painel className="p-5 sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-wrap gap-x-10 gap-y-3">
            <div>
              <p className="text-sm text-ink-2">Guardado em metas</p>
              <p className="font-display text-3xl font-bold tracking-tight tabular">{dinheiro(totalGuardado)}</p>
            </div>
            <div>
              <p className="text-sm text-ink-2">Neste mês</p>
              <p className={`font-display text-3xl font-bold tracking-tight tabular ${guardadoMes > 0 ? "text-good" : ""}`}>
                {guardadoMes > 0 ? "+ " : ""}
                {dinheiro(guardadoMes)}
              </p>
            </div>
            {faltaTotal > 0 && (
              <div>
                <p className="text-sm text-ink-2">Falta para as abertas</p>
                <p className="font-display text-3xl font-bold tracking-tight tabular text-ink-2">{dinheiro(faltaTotal)}</p>
              </div>
            )}
          </div>
          <Botao onClick={() => setForm({ aberto: true, meta: null })}>
            <Plus size={17} /> Nova meta
          </Botao>
        </div>
      </Painel>

      {metas.length === 0 ? (
        <Painel>
          <Vazio
            icone={<Target size={30} />}
            titulo="Nenhuma meta ainda"
            texto="Uma viagem, um notebook novo, a reserva de emergência. Diga quanto e até quando, e o app mostra quanto guardar por mês."
            acao={<Botao onClick={() => setForm({ aberto: true, meta: null })}>Criar primeira meta</Botao>}
          />
        </Painel>
      ) : (
        <>
          {abertas.length > 0 && (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-3">
              {abertas.map((m) => (
                <CartaoMeta
                  key={m.id}
                  meta={m}
                  contas={contas}
                  aoGuardar={() => setMovimento({ meta: m, tipo: "guardar" })}
                  aoRetirar={() => setMovimento({ meta: m, tipo: "retirar" })}
                  aoEditar={() => setForm({ aberto: true, meta: m })}
                  aoHistorico={() => setHistorico(m)}
                />
              ))}
            </div>
          )}

          {cumpridas.length > 0 && (
            <section>
              <h2 className="section-title mb-3">Cumpridas</h2>
              <Painel className="p-2 sm:p-3">
                <ul className="divide-y divide-line">
                  {cumpridas.map((m) => (
                    <li key={m.id} className="flex items-center gap-3 px-2 py-2.5">
                      <SeloCategoria cor={m.cor} icone={m.icone} tamanho={34} />
                      <div className="flex-1 min-w-0">
                        <p className="font-medium truncate">{m.titulo}</p>
                        <p className="text-xs text-ink-3">
                          {dinheiro(m.guardado)} guardados · cumprida em {dataCurta(m.concluida_em!)}
                        </p>
                      </div>
                      <CheckCircle2 size={18} className="text-good shrink-0" />
                      <Botao variante="fantasma" tamanho="sm" onClick={() => setHistorico(m)}>
                        Histórico
                      </Botao>
                      <Botao variante="fantasma" tamanho="sm" onClick={() => setForm({ aberto: true, meta: m })}>
                        Editar
                      </Botao>
                    </li>
                  ))}
                </ul>
              </Painel>
            </section>
          )}
        </>
      )}

      {form.aberto && (
        <MetaForm
          key={form.meta?.id ?? "nova"}
          meta={form.meta}
          contas={contas}
          aoFechar={() => setForm({ aberto: false, meta: null })}
          aoMudar={aoMudar}
        />
      )}
      {movimento && (
        <MovimentoForm
          key={`${movimento.meta.id}-${movimento.tipo}`}
          meta={movimento.meta}
          tipoInicial={movimento.tipo}
          contas={contas}
          aoFechar={() => setMovimento(null)}
          aoMudar={aoMudar}
        />
      )}
      {historico && <HistoricoMeta meta={historico} contas={contas} aoFechar={() => setHistorico(null)} aoMudar={aoMudar} />}
    </div>
  );
}

function CartaoMeta({
  meta,
  contas,
  aoGuardar,
  aoRetirar,
  aoEditar,
  aoHistorico,
}: {
  meta: Meta;
  contas: Conta[];
  aoGuardar: () => void;
  aoRetirar: () => void;
  aoEditar: () => void;
  aoHistorico: () => void;
}) {
  const r = ritmoMeta(meta);
  const conta = contas.find((c) => c.id === meta.conta_id)?.nome;
  const cor = hexDaCor(meta.cor);

  return (
    <Painel as="article" className="p-5 flex flex-col">
      <div className="flex items-start gap-3">
        <SeloCategoria cor={meta.cor} icone={meta.icone} tamanho={42} />
        <div className="flex-1 min-w-0">
          <h3 className="font-semibold text-lg leading-snug truncate">{meta.titulo}</h3>
          <p className="text-xs text-ink-3 truncate">
            {meta.prazo ? `Até ${textoPrazo(meta.prazo)}` : "Sem prazo"}
            {conta ? ` · guardada em ${conta}` : ""}
          </p>
        </div>
        <button
          onClick={aoEditar}
          aria-label={`Editar meta ${meta.titulo}`}
          className="grid place-items-center w-11 h-11 md:w-8 md:h-8 -mr-1.5 -mt-1 rounded-md text-ink-3 hover:text-ink hover:bg-surface-2"
        >
          <Pencil size={15} />
        </button>
      </div>

      <div className="mt-5 flex items-baseline justify-between gap-3">
        <p className="font-display text-2xl font-bold tracking-tight tabular leading-none">{dinheiro(meta.guardado)}</p>
        <p className="text-sm text-ink-3 tabular">de {dinheiro(meta.valor_alvo)}</p>
      </div>
      <div
        className="mt-3 h-2.5 rounded-full bg-surface-2 overflow-hidden"
        role="progressbar"
        aria-valuenow={Math.round(r.pct)}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`${Math.round(r.pct)}% de ${meta.titulo}`}
      >
        <div className="h-full rounded-full transition-[width] duration-700" style={{ width: `${r.pct}%`, background: cor }} />
      </div>
      <p className="mt-2 text-sm text-ink-2 tabular">
        {Math.floor(r.pct)}% · faltam {dinheiro(r.falta)}
      </p>

      <div className="mt-4 rounded-xl bg-surface-2/70 px-3.5 py-3 text-sm">
        {r.prazoPassou ? (
          <p className="text-bad font-medium">O prazo era {textoPrazo(meta.prazo!)}. Ajuste a data ou continue guardando.</p>
        ) : r.porMes !== null ? (
          <>
            <p className="text-ink-2">
              Guarde <span className="font-semibold text-ink tabular">{dinheiro(r.porMes)}</span> por mês
              {r.meses === 1 ? " (este é o último mês)" : ` nos próximos ${r.meses} meses`}.
            </p>
            <p className={`mt-1 tabular ${r.noRitmo ? "text-good font-medium" : "text-ink-3"}`}>
              {r.noRitmo
                ? `Neste mês você já guardou ${dinheiro(meta.guardado_mes)}. No ritmo.`
                : meta.guardado_mes < 0
                  ? `Neste mês saiu ${dinheiro(-meta.guardado_mes)} a mais do que entrou.`
                  : `Neste mês: ${dinheiro(meta.guardado_mes)} de ${dinheiro(r.porMes)}.`}
            </p>
          </>
        ) : (
          <p className="text-ink-2">
            Sem data definida.{" "}
            {meta.guardado_mes > 0 ? `Neste mês você guardou ${dinheiro(meta.guardado_mes)}.` : "Nada guardado neste mês ainda."}
          </p>
        )}
      </div>

      <div className="mt-4 pt-4 border-t border-line flex items-center gap-2">
        <Botao tamanho="sm" className="flex-1" onClick={aoGuardar}>
          Guardar
        </Botao>
        <Botao tamanho="sm" variante="secundario" className="flex-1" onClick={aoRetirar} disabled={meta.guardado <= 0}>
          Retirar
        </Botao>
        <button
          onClick={aoHistorico}
          aria-label={`Histórico de ${meta.titulo}`}
          title="Histórico"
          className="grid place-items-center w-11 h-11 md:w-9 md:h-9 rounded-lg text-ink-3 hover:text-ink hover:bg-surface-2"
        >
          <History size={17} />
        </button>
      </div>
    </Painel>
  );
}
