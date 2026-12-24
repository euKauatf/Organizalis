import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  CalendarDays,
  Check,
  Database,
  House,
  Keyboard,
  Laptop,
  Monitor,
  Moon,
  Palette,
  PanelBottom,
  PanelLeft,
  PanelRight,
  PanelTop,
  RotateCcw,
  Sun,
  SwatchBook,
  UserRound,
  Users,
  Wallet,
} from "lucide-react";
import { Botao, CabecalhoPagina, Confirmar, Seletor } from "../components/ui";
import { useToast } from "../components/ui/Toast";
import { EditorVerso } from "../components/configuracoes/EditorVerso";
import { LinhaAjustes } from "../components/configuracoes/LinhaAjustes";
import { LinhaBackup } from "../components/configuracoes/LinhaBackup";
import { LinhaInstalar } from "../components/configuracoes/LinhaInstalar";
import { LinhaOndeFicam } from "../components/configuracoes/LinhaOndeFicam";
import { LinhaConexao } from "../components/configuracoes/LinhaConexao";
import { Interruptor, Linha, Secao, Tecla } from "../components/configuracoes/Pecas";
import { GravarAtalho } from "../components/configuracoes/GravarAtalho";
import { SecaoApp } from "../components/configuracoes/SecaoApp";
import { SecaoConta } from "../components/configuracoes/SecaoConta";
import { SecaoPessoas } from "../components/configuracoes/SecaoPessoas";
import { SecaoTemas } from "../components/configuracoes/SecaoTemas";
import { definirAtalhoGlobal, estaNoDesktop } from "../components/notas-rapidas/desktop";
import { useSalvo } from "../lib/armazenamento";
import { useTema } from "../lib/hooks";
import {
  atalhoNotas,
  CORES_SUGERIDAS,
  FONTES,
  MENU_RECOLHIDO_CHAVE,
  posicaoMenu,
  PREFS_CHAVE,
  PREFS_PADRAO,
  temaAtivo,
  type Prefs,
} from "../lib/prefs";
import { ATALHO_NOTAS_PADRAO, paraAcelerador, textoAtalho, type Atalho } from "../lib/atalhos";
import { paletaDoModo, TEMAS_CHAVE, TEMAS_PADRAO, type TemaPersonalizado } from "../lib/temas";
import { CAIXAS_PADRAO, LAYOUT_CHAVE, type CaixaLayout } from "../lib/layout";
import { ORIENTACAO_VERSO_CHAVE, type OrientacaoVerso } from "../lib/verso";
import { MODO_FINANCAS_CHAVE, type ModoFinancas } from "../lib/financas";
import { COMECOS_SEMANA, usePrefsAgenda, VISOES_AGENDA } from "../lib/prefsAgenda";
import { mensagemDeErro } from "../lib/api";
import { contaAberta, NO_SITE } from "../lib/conta";

const ATALHOS_ID = "atalhos";
// Em tela de toque não há teclado para eles.
const SO_COM_TECLADO = "pointer-coarse:hidden";

const SECOES = [
  ...(NO_SITE ? [{ id: "conta", rotulo: "Conta", icone: UserRound }] : []),
  ...(contaAberta?.dono ? [{ id: "pessoas", rotulo: "Pessoas", icone: Users }] : []),
  { id: "aparencia", rotulo: "Aparência", icone: Palette },
  { id: "temas", rotulo: "Temas", icone: SwatchBook },
  { id: "tela-inicial", rotulo: "Tela inicial", icone: House },
  { id: "agenda", rotulo: "Agenda", icone: CalendarDays },
  { id: "financas", rotulo: "Finanças", icone: Wallet },
  { id: ATALHOS_ID, rotulo: "Atalhos", icone: Keyboard },
  ...(estaNoDesktop() ? [{ id: "aplicativo", rotulo: "Aplicativo", icone: Laptop }] : []),
  { id: "dados", rotulo: "Dados", icone: Database },
];

const ATALHOS: { grupo: string; itens: { teclas: string[]; acao: string }[] }[] = [
  {
    grupo: "Anotações e notas rápidas",
    itens: [
      { teclas: ["Ctrl", "S"], acao: "Salvar" },
      { teclas: ["Ctrl", "K"], acao: "Buscar nas anotações" },
      { teclas: ["Ctrl", "K"], acao: "Inserir link, ao escrever" },
      { teclas: ["/"], acao: "Abrir o menu de blocos" },
      { teclas: ["Esc"], acao: "Sair do modo foco" },
    ],
  },
  {
    grupo: "Agenda",
    itens: [
      { teclas: ["N"], acao: "Novo compromisso" },
      { teclas: ["T"], acao: "Ir para hoje" },
      { teclas: ["M"], acao: "Ver o mês" },
      { teclas: ["S"], acao: "Ver a semana" },
      { teclas: ["←", "→"], acao: "Período anterior ou seguinte" },
      { teclas: ["/"], acao: "Buscar" },
    ],
  },
];

export function Configuracoes() {
  const toast = useToast();
  const [prefs, setPrefs] = useSalvo<Prefs>(PREFS_CHAVE, PREFS_PADRAO);
  const [recolhido, setRecolhido] = useSalvo<boolean>(MENU_RECOLHIDO_CHAVE, false);
  const [, setLayout] = useSalvo<CaixaLayout[]>(LAYOUT_CHAVE, CAIXAS_PADRAO);
  const [orientacao, setOrientacao] = useSalvo<OrientacaoVerso>(ORIENTACAO_VERSO_CHAVE, "vertical");
  const [modoFinancas, setModoFinancas] = useSalvo<ModoFinancas>(MODO_FINANCAS_CHAVE, "basico");
  const [prefsAgenda, setPrefsAgenda] = usePrefsAgenda();
  const [confirmarRestaurar, setConfirmarRestaurar] = useState(false);
  const [ativa, setAtiva] = useState(SECOES[0].id);
  const [temas] = useSalvo<TemaPersonalizado[]>(TEMAS_CHAVE, TEMAS_PADRAO);
  const { tema: modo } = useTema();
  const temaDoUsuario = temaAtivo(prefs, temas);
  const destaqueDoTema = !!paletaDoModo(temaDoUsuario, modo).destaque;
  const fonteDoTema = !!temaDoUsuario?.fonte;
  const posicao = posicaoMenu(prefs);
  const lateral = posicao === "esquerda" || posicao === "direita";

  useEffect(() => {
    const observador = new IntersectionObserver(
      (entradas) => {
        const visivel = entradas.find((e) => e.isIntersecting);
        if (visivel) setAtiva(visivel.target.id);
      },
      { rootMargin: "-20% 0px -70% 0px" },
    );
    SECOES.forEach((s) => {
      const el = document.getElementById(s.id);
      if (el) observador.observe(el);
    });
    const noFim = () => {
      const raiz = document.documentElement;
      if (window.innerHeight + window.scrollY >= raiz.scrollHeight - 4) setAtiva(SECOES[SECOES.length - 1].id);
    };
    window.addEventListener("scroll", noFim, { passive: true });
    return () => {
      observador.disconnect();
      window.removeEventListener("scroll", noFim);
    };
  }, []);

  const salvar = (acao: () => void) => {
    try {
      acao();
    } catch (e) {
      toast(mensagemDeErro(e), "erro");
    }
  };

  const mudar = (parcial: Partial<Prefs>) => salvar(() => setPrefs((p) => ({ ...p, ...parcial })));

  const irPara = (id: string) => {
    const reduzir = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    document.getElementById(id)?.scrollIntoView({ behavior: reduzir ? "auto" : "smooth", block: "start" });
    setAtiva(id);
  };

  const gravarAtalho = async (atalho: Atalho) => {
    if (estaNoDesktop()) await definirAtalhoGlobal(paraAcelerador(atalho));
    mudar({ atalhoNotas: atalho });
    toast(`Notas rápidas agora abrem com ${textoAtalho(atalho)}.`);
  };

  const restaurarLayout = () => {
    setConfirmarRestaurar(false);
    salvar(() => {
      setLayout(CAIXAS_PADRAO);
      toast("Tela inicial voltou ao padrão.");
    });
  };

  return (
    <>
      <CabecalhoPagina titulo="Configurações" subtitulo="Aparência, tela inicial e preferências de cada área." />

      <div className="lg:grid lg:grid-cols-[176px_minmax(0,1fr)] lg:items-start lg:gap-12">
        <nav
          aria-label="Seções das configurações"
          className="-mx-5 mb-8 flex gap-1.5 sem-barra overflow-x-auto px-5 pb-1 sm:-mx-8 sm:px-8 lg:sticky lg:top-[calc(var(--folga-topo,0px)+3rem)] lg:mx-0 lg:mb-0 lg:flex-col lg:overflow-visible lg:px-0"
        >
          {SECOES.map(({ id, rotulo, icone: Icone }) => {
            const atual = ativa === id;
            return (
              <a
                key={id}
                href={`#${id}`}
                aria-current={atual ? "true" : undefined}
                onClick={(e) => {
                  e.preventDefault();
                  irPara(id);
                }}
                className={`flex min-h-10 shrink-0 items-center gap-2.5 rounded-xl px-3 text-sm font-medium whitespace-nowrap transition-colors ${
                  id === ATALHOS_ID ? SO_COM_TECLADO : ""
                } ${
                  atual
                    ? "bg-surface-2 text-ink"
                    : "text-ink-2 hover:bg-surface-2 hover:text-ink max-lg:border max-lg:border-line"
                }`}
              >
                <Icone size={17} strokeWidth={atual ? 2.2 : 1.8} />
                {rotulo}
              </a>
            );
          })}
        </nav>

        <div className="min-w-0 max-w-3xl space-y-12">
          {NO_SITE && (
            <Secao id="conta" titulo="Conta">
              <SecaoConta />
              <LinhaInstalar />
            </Secao>
          )}

          {contaAberta?.dono && (
            <Secao id="pessoas" titulo="Pessoas" descricao="No app, cada pessoa vê só os próprios dados.">
              <SecaoPessoas />
            </Secao>
          )}

          <Secao id="aparencia" titulo="Aparência">
            <Linha rotulo="Tema">
              <Seletor
                rotulo="Tema"
                atual={prefs.tema}
                aoMudar={(tema) => mudar({ tema })}
                opcoes={[
                  { id: "light", rotulo: "Claro", icone: <Sun size={16} /> },
                  { id: "dark", rotulo: "Escuro", icone: <Moon size={16} /> },
                  { id: "system", rotulo: "Sistema", icone: <Monitor size={16} /> },
                ]}
              />
            </Linha>

            <Linha
              rotulo="Cor de destaque"
              dica={
                destaqueDoTema
                  ? `Definida pelo tema "${temaDoUsuario?.nome}" neste modo.`
                  : "Usada em botões, links e no item selecionado do menu."
              }
            >
              <fieldset disabled={destaqueDoTema} className="flex flex-wrap items-center gap-2 disabled:opacity-45">
                {CORES_SUGERIDAS.map((c) => {
                  const ativa = prefs.acento.toLowerCase() === c.hex;
                  return (
                    <button
                      key={c.hex}
                      type="button"
                      onClick={() => mudar({ acento: c.hex })}
                      aria-label={c.nome}
                      aria-pressed={ativa}
                      title={c.nome}
                      style={{ background: c.hex }}
                      className={`grid h-9 w-9 place-items-center rounded-full ring-offset-2 ring-offset-surface transition-transform hover:scale-105 ${
                        ativa ? "ring-2 ring-ink" : ""
                      }`}
                    >
                      {ativa && <Check size={16} className="text-white" strokeWidth={3} />}
                    </button>
                  );
                })}
                <label className="flex cursor-pointer items-center gap-2 text-sm text-ink-2 hover:text-ink">
                  <input
                    type="color"
                    value={prefs.acento}
                    onChange={(e) => mudar({ acento: e.target.value })}
                    className="h-9 w-9 cursor-pointer rounded-full border border-line bg-transparent p-0.5"
                  />
                  <span className="@xl:sr-only">Outra cor</span>
                </label>
              </fieldset>
            </Linha>

            <Linha
              rotulo="Fonte dos títulos"
              dica={fonteDoTema ? `Definida pelo tema "${temaDoUsuario?.nome}".` : undefined}
              largo
            >
              <fieldset
                disabled={fonteDoTema}
                className="grid grid-cols-1 gap-2 disabled:opacity-45 @lg:grid-cols-2"
                role="radiogroup"
                aria-label="Fonte dos títulos"
              >
                {FONTES.map((f) => {
                  const ativa = prefs.fonte === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      role="radio"
                      aria-checked={ativa}
                      onClick={() => mudar({ fonte: f.id })}
                      className={`flex items-center justify-between gap-4 rounded-xl border px-4 py-3 text-left transition-colors ${
                        ativa ? "border-accent bg-accent-soft" : "border-line hover:bg-surface-2"
                      }`}
                    >
                      <span className="text-xl leading-none" style={{ fontFamily: f.familia, fontWeight: f.peso }}>
                        {f.amostra}
                      </span>
                      <span className="shrink-0 text-xs text-ink-3">{f.nome}</span>
                    </button>
                  );
                })}
              </fieldset>
            </Linha>

            <div className="divide-y divide-line max-md:hidden">
              <Linha rotulo="Posição do menu" dica="No celular, o menu fica sempre embaixo." largo>
                <Seletor
                  rotulo="Posição do menu"
                  atual={posicao}
                  aoMudar={(menu) => mudar({ menu })}
                  opcoes={[
                    { id: "esquerda", rotulo: "Esquerda", icone: <PanelLeft size={16} /> },
                    { id: "direita", rotulo: "Direita", icone: <PanelRight size={16} /> },
                    { id: "cima", rotulo: "Em cima", icone: <PanelTop size={16} /> },
                    { id: "baixo", rotulo: "Embaixo", icone: <PanelBottom size={16} /> },
                  ]}
                />
              </Linha>
              {lateral && (
                <Linha rotulo="Menu lateral recolhido" dica="Mostra só os ícones no menu.">
                  <Interruptor
                    rotulo="Menu lateral recolhido"
                    ligado={recolhido}
                    aoMudar={(v) => salvar(() => setRecolhido(v))}
                  />
                </Linha>
              )}
            </div>
          </Secao>

          <Secao id="temas" titulo="Temas" descricao="Importe temas feitos por você ou por outras pessoas.">
            <SecaoTemas prefs={prefs} mudar={mudar} />
          </Secao>

          <Secao id="tela-inicial" titulo="Tela inicial">
            <Linha
              rotulo="Blocos"
              dica={
                <>
                  Para mover e redimensionar, use Personalizar na{" "}
                  <Link to="/" className="font-medium text-accent-text underline underline-offset-2">
                    tela inicial
                  </Link>
                  .
                </>
              }
            >
              <Botao variante="secundario" tamanho="sm" onClick={() => setConfirmarRestaurar(true)}>
                <RotateCcw size={15} /> Restaurar padrão
              </Botao>
            </Linha>

            <Linha rotulo="Disposição do verso" dica="Foto em cima do texto ou ao lado dele.">
              <Seletor
                rotulo="Disposição do verso"
                atual={orientacao}
                aoMudar={(o) => salvar(() => setOrientacao(o))}
                opcoes={[
                  { id: "vertical", rotulo: "Em cima", icone: <PanelTop size={16} /> },
                  { id: "horizontal", rotulo: "Ao lado", icone: <PanelLeft size={16} /> },
                ]}
              />
            </Linha>

            <Linha rotulo="Verso" dica="Foto, frase e referência do cartão da tela inicial." largo>
              <EditorVerso />
            </Linha>
          </Secao>

          <Secao id="agenda" titulo="Agenda">
            <Linha rotulo="Abrir em" dica="O que aparece quando você entra na Agenda. Lá, dá para trocar a qualquer momento.">
              <Seletor
                rotulo="Abrir a Agenda em"
                atual={prefsAgenda.visao}
                aoMudar={(visao) => salvar(() => setPrefsAgenda({ visao }))}
                opcoes={VISOES_AGENDA}
              />
            </Linha>

            <Linha rotulo="A semana começa" dica="Muda a ordem dos dias no mês e na semana.">
              <Seletor
                rotulo="Dia em que a semana começa"
                atual={prefsAgenda.comecoSemana}
                aoMudar={(comecoSemana) => salvar(() => setPrefsAgenda({ comecoSemana }))}
                opcoes={COMECOS_SEMANA}
              />
            </Linha>
          </Secao>

          <Secao id="financas" titulo="Finanças">
            <Linha
              rotulo="Modo da página"
              dica="O Avançado acrescenta a tabela de lançamentos e as abas Orçamento e Relatórios."
            >
              <Seletor
                rotulo="Modo da página de Finanças"
                atual={modoFinancas}
                aoMudar={(m) => salvar(() => setModoFinancas(m))}
                opcoes={[
                  { id: "basico", rotulo: "Básico" },
                  { id: "avancado", rotulo: "Avançado" },
                ]}
              />
            </Linha>
          </Secao>

          <Secao
            id={ATALHOS_ID}
            titulo="Atalhos"
            descricao="O atalho das notas rápidas pode ser trocado. Os outros são fixos."
            className={SO_COM_TECLADO}
          >
            <Linha
              rotulo="Abrir ou fechar as notas rápidas"
              dica={
                NO_SITE
                  ? "Funciona em qualquer tela."
                  : "Funciona em qualquer tela. No app desktop, funciona até com o Organizalis em segundo plano."
              }
            >
              <GravarAtalho
                rotulo="Atalho das notas rápidas"
                atual={atalhoNotas(prefs)}
                padrao={ATALHO_NOTAS_PADRAO}
                aoGravar={gravarAtalho}
              />
            </Linha>
            {ATALHOS.map((g) => (
              <div key={g.grupo} className="px-5 py-4 sm:px-6">
                <h3 className="mb-2 text-xs font-semibold tracking-wide text-ink-3 uppercase">{g.grupo}</h3>
                <dl className="space-y-1">
                  {g.itens.map((a) => (
                    <div key={a.acao} className="flex min-h-9 items-center justify-between gap-4">
                      <dt className="text-sm text-ink-2">{a.acao}</dt>
                      <dd className="flex shrink-0 items-center gap-1">
                        {a.teclas.map((t) => (
                          <Tecla key={t}>{t}</Tecla>
                        ))}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            ))}
          </Secao>

          {estaNoDesktop() && (
            <Secao id="aplicativo" titulo="Aplicativo" descricao="Valem só neste computador.">
              <SecaoApp />
            </Secao>
          )}

          <Secao id="dados" titulo="Dados">
            <LinhaConexao />
            {!NO_SITE && <LinhaBackup />}
            <LinhaAjustes />
            <LinhaOndeFicam />
          </Secao>
        </div>
      </div>

      <Confirmar
        aberto={confirmarRestaurar}
        titulo="Restaurar a tela inicial?"
        texto="Os blocos voltam ao modelo padrão. O que você montou em Personalizar se perde."
        acao="Restaurar"
        aoConfirmar={restaurarLayout}
        aoCancelar={() => setConfirmarRestaurar(false)}
      />
    </>
  );
}
