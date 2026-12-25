import { useState } from "react";
import { CheckCheck, ChevronDown, Plus, Trash2 } from "lucide-react";
import { HabitoForm } from "../components/habitos/HabitoForm";
import { ListaHabitos } from "../components/habitos/ListaHabitos";
import { MoldeHabitos } from "../components/layout/Moldes";
import { AvisoErro, Botao, BotaoIcone, CabecalhoPagina, Confirmar, Painel, Vazio } from "../components/ui";
import { inicioDoDia } from "../lib/format";
import { useHabitos } from "../lib/habitos";
import { useAgora } from "../lib/hooks";
import type { Habito } from "../lib/types";

export function Habitos() {
  const { habitos, dias, pronto, erro, recarregar, marcar, salvar, arquivar, apagar } = useHabitos(
    inicioDoDia(useAgora()),
  );
  const [form, setForm] = useState<{ habito: Habito | null } | null>(null);
  const [paraApagar, setParaApagar] = useState<Habito | null>(null);
  const [verArquivados, setVerArquivados] = useState(false);

  const emUso = habitos.filter((h) => !h.arquivado);
  const arquivados = habitos.filter((h) => h.arquivado);
  const novo = () => setForm({ habito: null });

  return (
    <>
      <CabecalhoPagina
        titulo="Hábitos"
        subtitulo="O que você quer manter, e como foi nos últimos 7 dias."
        acoesAoLado
        acoes={
          <Botao onClick={novo} disabled={!pronto}>
            <Plus size={18} />
            <span>
              Novo<span className="max-sm:sr-only"> hábito</span>
            </span>
          </Botao>
        }
      />

      {erro && (
        <div className="mb-6">
          <AvisoErro texto={erro} aoTentar={recarregar} />
        </div>
      )}

      {!pronto ? (
        <MoldeHabitos parado={!!erro} />
      ) : (
        <>
          <Painel className="px-4 py-3 sm:px-6 sm:py-4">
            {emUso.length > 0 ? (
              <ListaHabitos
                habitos={emUso}
                dias={dias}
                aoMarcar={marcar}
                aoEditar={(habito) => setForm({ habito })}
                aoArquivar={(h) => arquivar(h, true)}
                aoApagar={setParaApagar}
              />
            ) : (
              <Vazio
                icone={<CheckCheck size={28} />}
                titulo={arquivados.length > 0 ? "Nenhum hábito em uso" : "Nenhum hábito ainda"}
                texto="Crie um, como ler ou caminhar, e marque os dias em que fizer."
                acao={<Botao onClick={novo}>{arquivados.length > 0 ? "Criar hábito" : "Criar o primeiro hábito"}</Botao>}
              />
            )}
          </Painel>

          {arquivados.length > 0 && (
            <section className="mt-4">
              <button
                type="button"
                aria-expanded={verArquivados}
                onClick={() => setVerArquivados((v) => !v)}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-ink-3 transition-colors hover:bg-surface-2 hover:text-ink mouse:min-h-9"
              >
                <ChevronDown size={15} className={`transition-transform ${verArquivados ? "" : "-rotate-90"}`} />
                {arquivados.length} {arquivados.length === 1 ? "arquivado" : "arquivados"}
              </button>
              {verArquivados && (
                <Painel as="div" className="anim-fade mt-2 px-4 sm:px-6">
                  <ul className="divide-y divide-line">
                    {arquivados.map((h) => (
                      <li key={h.id} className="flex items-center gap-2 py-2.5">
                        <span className="min-w-0 flex-1 text-ink-2 [overflow-wrap:anywhere]">{h.nome}</span>
                        <Botao variante="fantasma" tamanho="sm" onClick={() => arquivar(h, false)}>
                          Voltar a usar
                        </Botao>
                        <BotaoIcone rotulo={`Apagar ${h.nome}`} onClick={() => setParaApagar(h)}>
                          <Trash2 size={16} />
                        </BotaoIcone>
                      </li>
                    ))}
                  </ul>
                </Painel>
              )}
            </section>
          )}
        </>
      )}

      <HabitoForm
        aberto={!!form}
        habito={form?.habito ?? null}
        aoFechar={() => setForm(null)}
        aoSalvar={(dados) => salvar(dados, form?.habito ?? null)}
      />
      <Confirmar
        aberto={!!paraApagar}
        titulo="Apagar hábito?"
        texto={
          paraApagar
            ? `"${paraApagar.nome}" e todos os dias marcados somem de vez.${
                paraApagar.arquivado ? "" : " Para só tirar da lista, use Arquivar."
              }`
            : undefined
        }
        aoCancelar={() => setParaApagar(null)}
        aoConfirmar={() => {
          if (paraApagar) apagar(paraApagar);
          setParaApagar(null);
        }}
      />
    </>
  );
}
