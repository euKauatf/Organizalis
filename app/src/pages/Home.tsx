import { useState } from "react";
import { Link } from "react-router-dom";
import { Plus, CalendarDays, Languages, Receipt, LayoutGrid, LayoutTemplate, RotateCcw, Check } from "lucide-react";
import { CabecalhoPagina, Botao, Confirmar, Vazio, AvisoErro, Esqueleto, Progresso } from "../components/ui";
import { useToast } from "../components/ui/Toast";
import { TarefaItem } from "../components/TarefaItem";
import { TarefaForm } from "../components/TarefaForm";
import { TarefaDetalhes } from "../components/TarefaDetalhes";
import { Grade } from "../components/home/Grade";
import { Verso } from "../components/home/Verso";
import { BlocoAtalho, BlocoImagem, BlocoNota, BlocoTexto, BlocoVazio } from "../components/home/Blocos";
import { EscolherConteudo } from "../components/home/EscolherConteudo";
import { ModelosTela } from "../components/home/ModelosTela";
import { useAgenda } from "../lib/agenda";
import { useCarregar } from "../lib/hooks";
import { useSalvo } from "../lib/armazenamento";
import { api, mensagemDeErro } from "../lib/api";
import {
  CAIXAS_PADRAO,
  LAYOUT_CHAVE,
  ROTULOS,
  caixasDoModelo,
  molduraNova,
  normalizarLayout,
  type CaixaLayout,
  type Conteudo,
} from "../lib/layout";
import {
  capitalizar,
  dataLonga,
  dinheiro,
  hojeISO,
  inicioDoDia,
  lerData,
  mesReferencia,
  MESES,
  relativo,
  saudacao,
  somarDias,
} from "../lib/format";
import type { GastoFixo, Palavra, Tarefa, Transacao } from "../lib/types";

export function Home() {
  const toast = useToast();
  const agora = new Date();
  const hoje = inicioDoDia(agora);
  const agenda = useAgenda();
  const [rapida, setRapida] = useState("");
  const [enviandoRapida, setEnviandoRapida] = useState(false);
  const [editando, setEditando] = useState(false);
  const [editTarefa, setEditTarefa] = useState<Tarefa | null>(null);
  const [detalhe, setDetalhe] = useState<Tarefa | null>(null);
  const [paraApagar, setParaApagar] = useState<Tarefa | null>(null);
  const detalheAtual = detalhe ? (agenda.tarefas.find((t) => t.id === detalhe.id) ?? null) : null;
  const [escolhendoId, setEscolhendoId] = useState<string | null>(null);
  const [modelosAberto, setModelosAberto] = useState(false);
  const [modeloPendente, setModeloPendente] = useState<string | null>(null);
  const [layoutSalvo, setLayoutSalvo] = useSalvo<CaixaLayout[]>(LAYOUT_CHAVE, CAIXAS_PADRAO);
  const layout = normalizarLayout(layoutSalvo);

  const ano = agora.getFullYear();
  const mes = agora.getMonth() + 1;

  const financas = useCarregar(
    async () => {
      const [transacoes, gastos] = await Promise.all([
        api<Transacao[]>(`/api/transacoes?ano=${ano}&mes=${mes}`),
        api<GastoFixo[]>(`/api/gastos_fixos?mes_referencia=${mesReferencia(ano, mes)}`),
      ]);
      return { transacoes, gastos };
    },
    [],
    { transacoes: [] as Transacao[], gastos: [] as GastoFixo[] },
  );

  const vocab = useCarregar(() => api<Palavra[]>("/api/vocabulario"), [], [] as Palavra[]);

  const pendentes = agenda.tarefas.filter((t) => !t.concluida);
  const atrasadas = pendentes.filter((t) => lerData(t.data_tarefa) < hoje);
  const deHoje = agenda.tarefas.filter((t) => lerData(t.data_tarefa).getTime() === hoje.getTime());
  const limite = somarDias(hoje, 7);
  const proximas = pendentes
    .filter((t) => {
      const d = lerData(t.data_tarefa);
      return d > hoje && d <= limite;
    })
    .sort((a, b) => a.data_tarefa.localeCompare(b.data_tarefa));

  const adicionarRapida = async (e: React.FormEvent) => {
    e.preventDefault();
    const titulo = rapida.trim();
    if (!titulo || enviandoRapida) return;
    setEnviandoRapida(true);
    try {
      const ok = await agenda.salvar({ titulo, descricao: "", data_tarefa: hojeISO() });
      if (ok) setRapida("");
    } finally {
      setEnviandoRapida(false);
    }
  };

  const entradas = financas.dados.transacoes
    .filter((t) => t.tipo === "entrada")
    .reduce((s, t) => s + Number(t.valor), 0);
  const saidas = financas.dados.transacoes
    .filter((t) => t.tipo === "saida")
    .reduce((s, t) => s + Number(t.valor), 0);
  const saldo = entradas - saidas;
  const contasAbertas = financas.dados.gastos
    .filter((g) => !g.pago)
    .sort((a, b) => a.data_vencimento.localeCompare(b.data_vencimento));

  const paraRevisar = vocab.dados.filter(
    (p) => !p.proxima_revisao || lerData(p.proxima_revisao) <= hoje,
  ).length;

  const pendentesHoje = deHoje.filter((t) => !t.concluida).length;
  const partes = [
    pendentesHoje > 0
      ? `${pendentesHoje} ${pendentesHoje === 1 ? "compromisso" : "compromissos"} para hoje`
      : deHoje.length > 0
        ? "Tudo de hoje está feito"
        : "Nada marcado para hoje",
  ];
  const resumo = agenda.carregando ? (
    "Carregando seu dia…"
  ) : (
    <>
      {partes.join(". ")}
      {atrasadas.length > 0 && (
        <>
          . <Link to="/agenda#atrasadas" className="font-semibold text-accent-text underline-offset-2 hover:underline">{atrasadas.length} {atrasadas.length === 1 ? "atrasada" : "atrasadas"}</Link>
        </>
      )}
      .
    </>
  );

  const reordenar = (ids: string[]) =>
    setLayoutSalvo((atual) => {
      const l = normalizarLayout(atual);
      const porId = new Map(l.map((c) => [c.id, c]));
      const nova = ids.map((id) => porId.get(id)).filter((c): c is CaixaLayout => c !== undefined);
      const resto = l.filter((c) => !ids.includes(c.id));
      return [...nova, ...resto];
    });

  const atualizarCaixa = (id: string, patch: Partial<CaixaLayout>) =>
    setLayoutSalvo((atual) =>
      normalizarLayout(atual).map((c) => (c.id === id ? { ...c, ...patch } : c)),
    );

  const remover = (id: string) =>
    setLayoutSalvo((atual) => normalizarLayout(atual).filter((c) => c.id !== id));

  const adicionarMoldura = () => {
    const nova = molduraNova("vazia", 6, 5);
    setLayoutSalvo((atual) => [...normalizarLayout(atual), nova]);
    setEscolhendoId(nova.id);
  };

  const escolher = (conteudo: Conteudo) => {
    const alvo = escolhendoId;
    setEscolhendoId(null);
    if (!alvo) return;
    const botao = conteudo.tipo === "atalho";
    const linhaUnica = conteudo.tipo === "texto" && conteudo.texto?.estilo !== "paragrafo";
    const tamanho = botao ? { cs: 3, rs: 1 } : linhaUnica ? { cs: 12, rs: 1 } : {};
    try {
      setLayoutSalvo((atual) =>
        normalizarLayout(atual).map((c) => (c.id !== alvo ? c : { id: c.id, cs: c.cs, rs: c.rs, ...tamanho, ...conteudo })),
      );
    } catch (e) {
      toast(mensagemDeErro(e), "erro");
    }
  };

  const aplicarModelo = (id: string) => {
    setModeloPendente(null);
    try {
      setLayoutSalvo(caixasDoModelo(id));
      toast("Modelo aplicado. Escolha o que colocar em cada moldura.");
    } catch (e) {
      toast(mensagemDeErro(e), "erro");
    }
  };

  const restaurarLayout = () => {
    try {
      setLayoutSalvo(CAIXAS_PADRAO);
      toast("Painel voltou ao padrão.");
    } catch (e) {
      toast(mensagemDeErro(e), "erro");
    }
  };

  const painel = (c: CaixaLayout) => {
    switch (c.tipo) {
      case "hoje":
        return (
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="section-title">Hoje</h2>
              <Link to="/agenda" className="inline-flex min-h-11 items-center text-sm font-semibold text-accent-text underline-offset-2 hover:underline md:min-h-0">
                Abrir agenda
              </Link>
            </div>

            <form onSubmit={adicionarRapida} className="mb-2 flex gap-2">
              <input
                className="field"
                value={rapida}
                onChange={(e) => setRapida(e.target.value)}
                placeholder="Adicionar algo para hoje e apertar Enter"
                aria-label="Nova tarefa para hoje"
                disabled={editando || enviandoRapida}
              />
              <button
                type="submit"
                aria-label="Adicionar"
                disabled={editando || enviandoRapida}
                className="grid w-11 shrink-0 place-items-center rounded-[10px] bg-accent text-accent-ink hover:bg-accent-hover disabled:opacity-50"
              >
                <Plus size={20} />
              </button>
            </form>

            {agenda.erro && <AvisoErro texto={agenda.erro} aoTentar={agenda.recarregar} />}
            {agenda.carregando ? (
              <div className="space-y-3 pt-3">
                <Esqueleto className="h-5 w-2/3" />
                <Esqueleto className="h-5 w-1/2" />
              </div>
            ) : (
              <div className="min-h-0 flex-1">
                {deHoje.length > 0 ? (
                  <ul className="mt-2 divide-y divide-line">
                    {deHoje.map((t) => (
                      <TarefaItem key={t.id} tarefa={t} aoAlternar={agenda.alternar} aoEditar={setEditTarefa} aoApagar={agenda.apagar} aoVerDetalhes={setDetalhe} />
                    ))}
                  </ul>
                ) : (
                  <p className="py-4 text-sm text-ink-3">Dia livre. Use o campo acima se algo aparecer.</p>
                )}
              </div>
            )}
          </div>
        );

      case "semana":
        return (
          <div className="flex min-h-0 flex-1 flex-col">
            <h2 className="section-title mb-2">Próximos 7 dias</h2>
            {proximas.length === 0 ? (
              <Vazio
                icone={<CalendarDays size={28} />}
                titulo="Semana tranquila"
                texto="Nenhum compromisso pendente até a próxima semana."
              />
            ) : (
              <ProximasAgrupadas tarefas={proximas} agenda={agenda} aoEditar={setEditTarefa} aoVerDetalhes={setDetalhe} />
            )}
          </div>
        );

      case "financas":
        return (
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="flex items-center justify-between">
              <h2 className="section-title">{capitalizar(MESES[mes - 1])}</h2>
              <Link to="/financeiro" className="inline-flex min-h-11 items-center text-sm font-semibold text-accent-text underline-offset-2 hover:underline md:min-h-0">
                Finanças
              </Link>
            </div>
            {financas.erro ? (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-ink-3">Não consegui carregar as finanças agora.</p>
                <button type="button" onClick={financas.recarregar} className="text-sm font-semibold text-accent-text underline underline-offset-2">
                  Tentar de novo
                </button>
              </div>
            ) : financas.dados.transacoes.length === 0 ? (
              <p className="mt-3 text-sm text-ink-3">Nenhum lançamento neste mês ainda.</p>
            ) : (
              <>
                <p className="mt-3 text-sm text-ink-2">Saldo do mês</p>
                <p className={`font-display text-[2.1rem] font-bold leading-tight tabular tracking-tight ${saldo < 0 ? "text-bad" : "text-ink"}`}>
                  {dinheiro(saldo)}
                </p>
                <div className="mt-3">
                  <Progresso valor={entradas > 0 ? (saidas / entradas) * 100 : saidas > 0 ? 100 : 0} cor={saidas > entradas ? "bg-bad" : "bg-gold"} />
                  <div className="mt-1.5 flex justify-between text-xs tabular text-ink-3">
                    <span>Gasto {dinheiro(saidas)}</span>
                    <span>de {dinheiro(entradas)}</span>
                  </div>
                </div>
                {contasAbertas.length > 0 && (
                  <div className="mt-5 border-t border-line pt-4">
                    <p className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-ink-2">
                      <Receipt size={15} /> Contas em aberto
                    </p>
                    <ul className="space-y-1.5">
                      {contasAbertas.slice(0, 5).map((g) => {
                        const vencida = lerData(g.data_vencimento) < hoje;
                        return (
                          <li key={g.id} className="flex justify-between gap-3 text-sm">
                            <span className="truncate">
                              {g.descricao}{" "}
                              <span className={vencida ? "text-bad" : "text-ink-3"}>
                                {vencida ? "venceu" : "vence"} {relativo(g.data_vencimento)}
                              </span>
                            </span>
                            <span className="shrink-0 font-semibold tabular">{dinheiro(g.valor_estimado)}</span>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}
              </>
            )}
          </div>
        );

      case "alemao":
        return (
          <Link to="/estudos/alemao" className="flex flex-1 items-center gap-3 rounded-xl p-1 transition-colors hover:bg-surface-2">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gold-soft text-gold">
              <Languages size={20} />
            </span>
            <div className="min-w-0">
              <p className="font-semibold">Alemão</p>
              <p className="text-sm text-ink-3">
                {vocab.carregando
                  ? "…"
                  : vocab.dados.length === 0
                    ? "Comece seu banco de palavras"
                    : paraRevisar > 0
                      ? `${paraRevisar} ${paraRevisar === 1 ? "palavra pede" : "palavras pedem"} revisão`
                      : `${vocab.dados.length} palavras, nada atrasado`}
              </p>
            </div>
          </Link>
        );

      case "verso":
        return <Verso />;

      case "nota":
        return c.nota ? (
          <BlocoNota nota={c.nota} aoTrocar={() => setEscolhendoId(c.id)} />
        ) : (
          <BlocoVazio aoEscolher={() => setEscolhendoId(c.id)} />
        );

      case "atalho":
        return c.atalho ? (
          <BlocoAtalho atalho={c.atalho} />
        ) : (
          <BlocoVazio aoEscolher={() => setEscolhendoId(c.id)} />
        );

      case "texto":
        return (
          <BlocoTexto
            key={`${c.id}-${c.texto?.estilo}`}
            texto={c.texto ?? { conteudo: "", estilo: "paragrafo" }}
            aoSalvar={(texto) => atualizarCaixa(c.id, { texto })}
          />
        );

      case "imagem":
        return c.imagem ? (
          <BlocoImagem key={c.imagem.src} imagem={c.imagem} aoTrocar={() => setEscolhendoId(c.id)} />
        ) : (
          <BlocoVazio aoEscolher={() => setEscolhendoId(c.id)} />
        );

      case "vazia":
        return <BlocoVazio aoEscolher={() => setEscolhendoId(c.id)} />;
    }
  };

  return (
    <>
      <CabecalhoPagina
        titulo={capitalizar(dataLonga(agora))}
        subtitulo={
          <>
            {saudacao(agora)}. {resumo}
          </>
        }
        acoes={
          editando ? (
            <Botao tamanho="sm" onClick={() => setEditando(false)}>
              <Check size={15} /> Pronto
            </Botao>
          ) : (
            <Botao tamanho="sm" variante="secundario" onClick={() => setEditando(true)}>
              <LayoutGrid size={15} /> Personalizar
            </Botao>
          )
        }
      />

      {editando && (
        <div className="anim-rise mb-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-2xl bg-surface-2 px-4 py-2.5">
          <p className="text-sm text-ink-2">Arraste um bloco para mudar de lugar. Puxe o canto para mudar o tamanho.</p>
          <div className="flex flex-wrap gap-1">
            <Botao tamanho="sm" variante="fantasma" onClick={adicionarMoldura}>
              <Plus size={14} /> Adicionar bloco
            </Botao>
            <Botao tamanho="sm" variante="fantasma" onClick={() => setModelosAberto(true)}>
              <LayoutTemplate size={14} /> Modelos
            </Botao>
            <Botao tamanho="sm" variante="fantasma" onClick={restaurarLayout}>
              <RotateCcw size={14} /> Restaurar
            </Botao>
          </div>
        </div>
      )}

      {layout.length === 0 ? (
        <div className="grid place-items-center gap-3 rounded-2xl border-2 border-dashed border-line py-16 text-center">
          <p className="text-ink-2">A tela está vazia.</p>
          <Botao onClick={() => setModelosAberto(true)}>
            <LayoutTemplate size={16} /> Escolher um modelo
          </Botao>
        </div>
      ) : (
        <Grade
          itens={layout}
          editando={editando}
          rotulo={(c) => (c.tipo === "atalho" && c.atalho ? c.atalho.rotulo : ROTULOS[c.tipo])}
          semMoldura={(c) => ["verso", "atalho", "texto", "imagem"].includes(c.tipo)}
          conteudo={painel}
          onReordenar={reordenar}
          onTamanho={(id, cs, rs) => atualizarCaixa(id, { cs, rs })}
          onTrocar={(id) => setEscolhendoId(id)}
          onRemover={remover}
        />
      )}

      {escolhendoId && (
        <EscolherConteudo aoFechar={() => setEscolhendoId(null)} aoEscolher={escolher} />
      )}

      {modelosAberto && (
        <ModelosTela
          aoFechar={() => setModelosAberto(false)}
          aoEscolher={(id) => {
            setModelosAberto(false);
            setModeloPendente(id);
          }}
        />
      )}

      <Confirmar
        aberto={!!modeloPendente}
        titulo="Trocar de modelo?"
        texto="As molduras atuais saem da tela. Suas notas, tarefas e finanças continuam salvas."
        acao="Trocar"
        aoConfirmar={() => modeloPendente && aplicarModelo(modeloPendente)}
        aoCancelar={() => setModeloPendente(null)}
      />

      <TarefaForm
        aberto={!!editTarefa}
        tarefa={editTarefa}
        dataPadrao={hojeISO()}
        aoFechar={() => setEditTarefa(null)}
        aoSalvar={async (d) => {
          if (await agenda.salvar(d, editTarefa)) setEditTarefa(null);
        }}
      />
      <TarefaDetalhes
        tarefa={detalheAtual}
        aoFechar={() => setDetalhe(null)}
        aoAlternar={agenda.alternar}
        aoEditar={(t) => {
          setDetalhe(null);
          setEditTarefa(t);
        }}
        aoApagar={(t) => {
          setDetalhe(null);
          setParaApagar(t);
        }}
      />
      <Confirmar
        aberto={!!paraApagar}
        titulo="Apagar compromisso?"
        texto={paraApagar ? `"${paraApagar.titulo}" vai sair da agenda.` : undefined}
        aoCancelar={() => setParaApagar(null)}
        aoConfirmar={() => {
          if (paraApagar) agenda.apagar(paraApagar);
          setParaApagar(null);
        }}
      />
    </>
  );
}

function ProximasAgrupadas({
  tarefas,
  agenda,
  aoEditar,
  aoVerDetalhes,
}: {
  tarefas: Tarefa[];
  agenda: ReturnType<typeof useAgenda>;
  aoEditar: (t: Tarefa) => void;
  aoVerDetalhes: (t: Tarefa) => void;
}) {
  const grupos = new Map<string, Tarefa[]>();
  tarefas.forEach((t) => {
    const k = t.data_tarefa.slice(0, 10);
    grupos.set(k, [...(grupos.get(k) ?? []), t]);
  });
  return (
    <div className="space-y-4">
      {[...grupos.entries()].map(([dia, lista]) => (
        <div key={dia} className="grid gap-x-4 sm:grid-cols-[110px_1fr]">
          <p className="pt-3 text-sm font-semibold text-ink-2">
            {capitalizar(relativo(dia))}
            <span className="block text-xs font-normal text-ink-3">
              {lerData(dia).getDate()} de {MESES[lerData(dia).getMonth()]}
            </span>
          </p>
          <ul className="divide-y divide-line">
            {lista.map((t) => (
              <TarefaItem key={t.id} tarefa={t} aoAlternar={agenda.alternar} aoEditar={aoEditar} aoApagar={agenda.apagar} aoVerDetalhes={aoVerDetalhes} />
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
