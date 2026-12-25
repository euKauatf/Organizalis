import { useState } from "react";
import { Link } from "react-router-dom";
import { Plus, LayoutGrid, LayoutTemplate, RotateCcw, Check } from "lucide-react";
import { CabecalhoPagina, Botao } from "../components/ui";
import { useToast } from "../components/ui/Toast";
import { TarefaForm } from "../components/TarefaForm";
import { TarefaDetalhes } from "../components/TarefaDetalhes";
import { ApagarCompromisso } from "../components/agenda/ApagarCompromisso";
import { proporcaoNaTela } from "../components/anotacoes/enquadre";
import { AjustarBloco } from "../components/home/AjustarBloco";
import { chaveDe, juntar } from "../components/home/compromissos";
import { useDemorando, useInsistir, useSemResposta } from "../components/home/insistir";
import { Grade } from "../components/home/Grade";
import { Verso } from "../components/home/Verso";
import { BlocoAtalho, BlocoImagem, BlocoNota, BlocoTexto, BlocoVazio } from "../components/home/Blocos";
import { BlocoAlemao } from "../components/home/BlocoAlemao";
import { BlocoAnotacoes } from "../components/home/BlocoAnotacoes";
import { BlocoFinancas } from "../components/home/BlocoFinancas";
import { BlocoHabitos } from "../components/home/BlocoHabitos";
import { BlocoHoje } from "../components/home/BlocoHoje";
import { BlocoSemana } from "../components/home/BlocoSemana";
import { EditarBloco } from "../components/home/EditarBloco";
import { EscolherConteudo } from "../components/home/EscolherConteudo";
import { ModelosTela } from "../components/home/ModelosTela";
import { alteradosDepois, ehPrevista, useAgenda, useCategorias, usePrevistas } from "../lib/agenda";
import { useSalvo } from "../lib/armazenamento";
import { useEnviarFotos } from "../lib/fotosDaHome";
import { useAgora } from "../lib/hooks";
import { mensagemDeErro } from "../lib/api";
import { COM_CONTA } from "../lib/conta";
import {
  CAIXAS_PADRAO,
  LAYOUT_CHAVE,
  ROTULOS,
  alturaAutomatica,
  caixaDisponivel,
  caixasDoModelo,
  molduraNova,
  normalizarLayout,
  type CaixaLayout,
  type Conteudo,
} from "../lib/layout";
import { capitalizar, dataLonga, inicioDoDia, isoDia, lerData, saudacao, somarDias } from "../lib/format";
import type { Tarefa } from "../lib/types";

const NOVA_CAIXA = "nova";
const DEMORA_MS = 8_000;

const rotuloDe = (c: CaixaLayout) => (c.tipo === "atalho" && c.atalho ? c.atalho.rotulo : ROTULOS[c.tipo]);
const minLinhas = (c: CaixaLayout) => (c.tipo === "texto" ? 1 : c.tipo === "hoje" ? 4 : 2);

export function Home() {
  const toast = useToast();
  const agora = useAgora();
  const hoje = inicioDoDia(agora);
  const dia = isoDia(hoje);
  const agenda = useAgenda();
  const repeticoes = usePrevistas(dia, isoDia(somarDias(hoje, 7)), dia);
  const [marcando, setMarcando] = useState<Tarefa[]>([]);
  const compromissos = juntar(agenda.tarefas, marcando, repeticoes.previstas);
  const pronto = agenda.pronto && (repeticoes.pronto || !!repeticoes.erro);
  const semResposta = useSemResposta();
  const demorando = useDemorando(!pronto && !agenda.erro, DEMORA_MS);
  const categorias = useCategorias();
  useInsistir(!!categorias.erro, categorias.recarregar);
  const [editando, setEditando] = useState(false);
  const [editTarefa, setEditTarefa] = useState<Tarefa | null>(null);
  const [detalhe, setDetalhe] = useState<Tarefa | null>(null);
  const [paraApagar, setParaApagar] = useState<Tarefa | null>(null);
  const detalheAtual =
    detalhe &&
    (compromissos.find((t) => t.id === detalhe.id) ??
      compromissos.find((t) => chaveDe(t) === chaveDe(detalhe)) ??
      null);
  const [feitas, setFeitas] = useState<{ dia: string; chaves: ReadonlySet<string> }>({ dia: "", chaves: new Set() });
  const [escolhendoId, setEscolhendoId] = useState<string | null>(null);
  const [depoisDe, setDepoisDe] = useState<string | null>(null);
  const [ajustando, setAjustando] = useState<string | null>(null);
  const [editandoBloco, setEditandoBloco] = useState<{ id: string; proporcao: number | null } | null>(null);
  const [modelosAberto, setModelosAberto] = useState(false);
  const [layoutSalvo, setLayoutSalvo] = useSalvo<CaixaLayout[]>(LAYOUT_CHAVE, CAIXAS_PADRAO);
  const layout = normalizarLayout(layoutSalvo).filter(caixaDisponivel);

  useEnviarFotos(layout.flatMap((c) => (c.imagem ? [c.imagem.src] : [])));

  const pendentes = compromissos.filter((t) => !t.concluida);
  const atrasadas = pendentes.filter((t) => lerData(t.data_tarefa) < hoje);
  const deHoje = compromissos.filter((t) => lerData(t.data_tarefa).getTime() === hoje.getTime());
  const categoriaDe = (t: Tarefa) => categorias.lista.find((c) => c.id === t.categoria_id) ?? null;

  const pendentesHoje = deHoje.filter((t) => !t.concluida).length;
  const partes = [
    pendentesHoje > 0
      ? `${pendentesHoje} ${pendentesHoje === 1 ? "compromisso" : "compromissos"} para hoje`
      : deHoje.length > 0
        ? "Tudo de hoje está feito"
        : repeticoes.erro
          ? "Não consegui carregar as repetições"
          : "Nada marcado para hoje",
  ];
  const esperando = COM_CONTA
    ? "O servidor ainda não respondeu. Acordar pode levar um minuto."
    : "Esperando o servidor responder…";
  const resumo = !pronto ? (
    semResposta || demorando ? esperando : agenda.erro ? "Não consegui carregar seus compromissos." : "Carregando seu dia…"
  ) : (
    <>
      {partes.join(". ")}
      {atrasadas.length > 0 && (
        <>
          . <Link to="/agenda#atrasadas" className="font-semibold text-accent-text underline-offset-2 hover:underline">{atrasadas.length} {atrasadas.length === 1 ? "atrasado" : "atrasados"}</Link>
        </>
      )}
      .
    </>
  );

  const feitasAgora = feitas.dia === dia ? feitas.chaves : new Set<string>();
  const alternar = async (t: Tarefa) => {
    const chave = chaveDe(t);
    if (marcando.some((m) => chaveDe(m) === chave)) return;
    if (!t.concluida) setFeitas({ dia, chaves: new Set(feitasAgora).add(chave) });
    if (!ehPrevista(t)) {
      agenda.alternar(t);
      return;
    }
    setMarcando((l) => [...l, { ...t, concluida: true }]);
    await agenda.alternar(t);
    setMarcando((l) => l.filter((m) => chaveDe(m) !== chave));
  };

  const salvarLayout = (mudar: (atual: CaixaLayout[]) => CaixaLayout[]) => {
    try {
      setLayoutSalvo((atual) => mudar(normalizarLayout(atual)));
      return true;
    } catch (e) {
      toast(mensagemDeErro(e), "erro");
      return false;
    }
  };

  const reordenar = (ids: string[]) =>
    salvarLayout((l) => {
      const porId = new Map(l.map((c) => [c.id, c]));
      const nova = ids.map((id) => porId.get(id)).filter((c): c is CaixaLayout => c !== undefined);
      const resto = l.filter((c) => !ids.includes(c.id));
      return [...nova, ...resto];
    });

  const atualizarCaixa = (id: string, patch: Partial<CaixaLayout>) =>
    salvarLayout((l) => l.map((c) => (c.id === id ? { ...c, ...patch } : c)));

  const remover = (id: string) => {
    const antes = normalizarLayout(layoutSalvo);
    const indice = antes.findIndex((c) => c.id === id);
    if (indice < 0 || !salvarLayout((l) => l.filter((c) => c.id !== id))) return;
    toast("Bloco removido.", "sucesso", {
      rotulo: "Desfazer",
      aoClicar: () =>
        salvarLayout((l) =>
          l.some((c) => c.id === id) ? l : [...l.slice(0, indice), antes[indice], ...l.slice(indice)],
        ),
    });
  };

  const trocarLayout = (novo: CaixaLayout[], aviso: string) => {
    const antes = normalizarLayout(layoutSalvo);
    if (!salvarLayout(() => novo)) return;
    setAjustando(null);
    toast(aviso, "sucesso", { rotulo: "Desfazer", aoClicar: () => salvarLayout(() => antes) });
  };

  const escolher = (conteudo: Conteudo) => {
    const alvo = escolhendoId;
    setEscolhendoId(null);
    if (!alvo) return;
    const botao = conteudo.tipo === "atalho";
    const linhaUnica = conteudo.tipo === "texto" && conteudo.texto?.estilo !== "paragrafo";
    const tamanho = botao ? { cs: 3, rs: 1 } : linhaUnica ? { cs: 12, rs: 1 } : {};
    if (alvo !== NOVA_CAIXA) {
      salvarLayout((l) =>
        l.map((c) => (c.id !== alvo ? c : { id: c.id, cs: c.cs, rs: c.rs, ...tamanho, ...conteudo })),
      );
      return;
    }
    const nova = { ...molduraNova(conteudo.tipo, 6, 5), ...tamanho, ...conteudo };
    const inserir = (l: CaixaLayout[]) => {
      const indice = l.findIndex((c) => c.id === depoisDe);
      return indice < 0 ? [...l, nova] : [...l.slice(0, indice + 1), nova, ...l.slice(indice + 1)];
    };
    if (!salvarLayout(inserir)) return;
    requestAnimationFrame(() => {
      const reduzir = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      document
        .querySelector(`[data-moldura="${nova.id}"]`)
        ?.scrollIntoView({ behavior: reduzir ? "auto" : "smooth", block: "center" });
    });
  };

  const adicionar = (depois: string | null) => {
    setDepoisDe(depois);
    setEscolhendoId(NOVA_CAIXA);
  };

  const posicaoAjustando = layout.findIndex((c) => c.id === ajustando);
  const emAjuste = layout[posicaoAjustando];
  const emEdicao = layout.find((c) => c.id === editandoBloco?.id);

  const erroDaAgenda = agenda.erro ?? (repeticoes.erro && "Não consegui carregar as repetições.");
  const recarregarAgenda = async () => {
    await Promise.all([agenda.erro && agenda.recarregar(), repeticoes.erro && repeticoes.recarregar()]);
  };
  useInsistir(!!erroDaAgenda, recarregarAgenda);

  const blocoAgenda = {
    hoje,
    agenda: {
      ...agenda,
      tarefas: compromissos,
      pronto,
      erro: erroDaAgenda && semResposta ? "Ainda sem resposta do servidor. A tela tenta de novo sozinha." : erroDaAgenda,
      recarregar: recarregarAgenda,
    },
    categoriaDe,
    feitasAgora,
    aoAlternar: alternar,
    aoEditar: setEditTarefa,
    aoApagar: setParaApagar,
    aoVerDetalhes: setDetalhe,
  };

  const painel = (c: CaixaLayout) => {
    switch (c.tipo) {
      case "hoje":
        return <BlocoHoje {...blocoAgenda} />;

      case "semana":
        return <BlocoSemana {...blocoAgenda} />;

      case "habitos":
        return <BlocoHabitos hoje={hoje} />;

      case "financas":
        return <BlocoFinancas key={dia} />;

      case "anotacoes":
        return <BlocoAnotacoes agora={agora} />;

      case "alemao":
        return <BlocoAlemao />;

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
          <BlocoVazio compacto aoEscolher={() => setEscolhendoId(c.id)} />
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
        subtituloNoCelular
        acoesAoLado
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
            <Botao tamanho="sm" variante="secundario" onClick={() => setEditando(true)} className="max-sm:w-11 max-sm:!px-0">
              <LayoutGrid size={15} />
              <span className="max-sm:sr-only">Personalizar</span>
            </Botao>
          )
        }
      />

      {editando && (
        <div className="anim-rise mb-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-2xl bg-surface-2 px-4 py-2.5">
          <p className="text-sm text-ink-2">
            Use a alça de cada bloco: arraste para mover ou abra para ajustar.
            <span className="so-com-mouse"> Fora daqui, ela aparece ao passar o mouse.</span>
          </p>
          <div className="flex flex-wrap gap-1 max-sm:grid max-sm:w-full max-sm:grid-cols-3 max-sm:[&>button]:!px-1">
            <Botao tamanho="sm" variante="fantasma" onClick={() => adicionar(null)}>
              <Plus size={14} />
              <span>
                Adicionar<span className="max-sm:sr-only"> bloco</span>
              </span>
            </Botao>
            <Botao tamanho="sm" variante="fantasma" onClick={() => setModelosAberto(true)}>
              <LayoutTemplate size={14} /> Modelos
            </Botao>
            <Botao tamanho="sm" variante="fantasma" onClick={() => trocarLayout(CAIXAS_PADRAO, "A tela voltou ao padrão.")}>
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
          animar
          rotulo={rotuloDe}
          semMoldura={(c) => ["verso", "atalho", "texto", "imagem"].includes(c.tipo)}
          conteudo={painel}
          fixa={(c) => c.tipo === "atalho"}
          minLinhas={minLinhas}
          onReordenar={reordenar}
          alturaAuto={alturaAutomatica}
          ajustando={ajustando ?? undefined}
          onAjustar={setAjustando}
          onTamanho={(id, cs, rs, mudouAltura) =>
            atualizarCaixa(id, mudouAltura ? { cs, rs, alturaFixa: true } : { cs })
          }
        />
      )}

      {(editando || emAjuste) && <div aria-hidden className="h-72 md:hidden" />}
      {emAjuste && (
        <AjustarBloco
          key={emAjuste.id}
          id={emAjuste.id}
          rotulo={rotuloDe(emAjuste)}
          posicao={posicaoAjustando}
          total={layout.length}
          cs={emAjuste.cs}
          altura={
            emAjuste.tipo === "atalho"
              ? "nenhuma"
              : !alturaAutomatica({ ...emAjuste, alturaFixa: undefined })
                ? "so-fixa"
                : emAjuste.alturaFixa
                  ? "fixa"
                  : "auto"
          }
          minLinhas={minLinhas(emAjuste)}
          emFila={emAjuste.tipo === "atalho"}
          editar={
            emAjuste.imagem || emAjuste.atalho
              ? {
                  rotulo: emAjuste.imagem ? "Editar foto" : "Editar botão",
                  aoClicar: () => setEditandoBloco({ id: emAjuste.id, proporcao: proporcaoNaTela(emAjuste.id) }),
                }
              : undefined
          }
          aoMover={(posicao) => {
            const ids = layout.map((c) => c.id).filter((id) => id !== emAjuste.id);
            ids.splice(posicao, 0, emAjuste.id);
            reordenar(ids);
          }}
          aoLargura={(cs) => atualizarCaixa(emAjuste.id, { cs })}
          aoAltura={(rs) => atualizarCaixa(emAjuste.id, { rs, alturaFixa: true })}
          aoAlturaAutomatica={() => atualizarCaixa(emAjuste.id, { alturaFixa: undefined })}
          aoTrocar={() => setEscolhendoId(emAjuste.id)}
          aoAdicionar={() => adicionar(emAjuste.id)}
          aoRemover={() => remover(emAjuste.id)}
          aoFechar={() => setAjustando(null)}
        />
      )}

      {editandoBloco && emEdicao && (
        <EditarBloco
          bloco={emEdicao}
          proporcao={editandoBloco.proporcao}
          aoFechar={() => setEditandoBloco(null)}
          aoSalvar={(mudanca) => {
            if (atualizarCaixa(emEdicao.id, mudanca)) setEditandoBloco(null);
          }}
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
            trocarLayout(caixasDoModelo(id), "Modelo aplicado.");
          }}
        />
      )}

      <TarefaForm
        aberto={!!editTarefa}
        tarefa={editTarefa}
        dataPadrao={dia}
        categorias={categorias.lista}
        aoCriarCategoria={categorias.criar}
        aoFechar={() => setEditTarefa(null)}
        alterados={alteradosDepois(agenda.tarefas, editTarefa)}
        aoSalvar={async (d, alcance) => {
          if (await agenda.salvar(d, editTarefa, alcance)) setEditTarefa(null);
        }}
      />
      <TarefaDetalhes
        tarefa={detalheAtual}
        categoria={detalheAtual && categoriaDe(detalheAtual)}
        aoMover={agenda.mover}
        aoDuplicar={(t) => {
          setDetalhe(null);
          agenda.duplicar(t);
        }}
        aoFechar={() => setDetalhe(null)}
        aoAlternar={alternar}
        aoEditar={(t) => {
          setDetalhe(null);
          setEditTarefa(t);
        }}
        aoApagar={(t) => {
          setDetalhe(null);
          setParaApagar(t);
        }}
      />
      <ApagarCompromisso
        tarefa={paraApagar}
        alterados={alteradosDepois(agenda.tarefas, paraApagar)}
        aoCancelar={() => setParaApagar(null)}
        aoApagar={(t, alcance) => {
          agenda.apagar(t, alcance);
          setParaApagar(null);
        }}
      />
    </>
  );
}
