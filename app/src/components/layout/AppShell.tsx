import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigationType } from "react-router-dom";
import {
  Sun,
  Moon,
  CalendarDays,
  Wallet,
  NotebookPen,
  GraduationCap,
  House,
  Settings,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
} from "lucide-react";
import { useTelaApertada, useTema } from "../../lib/hooks";
import { useSalvo } from "../../lib/armazenamento";
import { useModoFoco } from "../../lib/foco";
import { ESTUDOS_ATIVO } from "../../lib/areas";
import { COM_CONTA } from "../../lib/conta";
import { MENU_RECOLHIDO_CHAVE, PREFS_CHAVE, PREFS_PADRAO, posicaoMenu, type Prefs } from "../../lib/prefs";
import { Simbolo } from "../brand/Simbolo";
import { AvisoAppAntigo } from "./AvisoAppAntigo";
import { AvisoBackup } from "./AvisoBackup";
import { AvisoVersaoNova } from "./AvisoVersaoNova";
import { Sincronia } from "./Sincronia";
import { Protecao } from "./Protecao";
import { BotaoNotas } from "../notas-rapidas/BotaoNotas";
import { NotasRapidas } from "../notas-rapidas/NotasRapidas";

const NAV = [
  { para: "/", rotulo: "Hoje", icone: House, fim: true },
  { para: "/agenda", rotulo: "Agenda", icone: CalendarDays },
  { para: "/financeiro", rotulo: "Finanças", icone: Wallet },
  { para: "/anotacao", rotulo: "Anotações", icone: NotebookPen },
  ...(ESTUDOS_ATIVO ? [{ para: "/estudos", rotulo: "Estudos", icone: GraduationCap }] : []),
];

const CONFIG = { para: "/configuracoes", rotulo: "Configurações", icone: Settings, fim: false };

const ALTURA_BARRA = 64;

function Marca({ recolhida, compacta }: { recolhida: boolean; compacta?: boolean }) {
  return (
    <span className={`flex items-center gap-2.5 px-3 ${recolhida ? "justify-center" : ""}`}>
      <Simbolo altura="1.9rem" />
      <span
        className={`font-display text-2xl leading-none tracking-tight text-ink ${
          recolhida ? "sr-only" : compacta ? "sr-only lg:not-sr-only" : ""
        }`}
      >
        Organizalis
      </span>
    </span>
  );
}

function BotaoTema({ tema, alternar, className }: { tema: string; alternar: () => void; className: string }) {
  const rotulo = tema === "dark" ? "Tema claro" : "Tema escuro";
  return (
    <button type="button" onClick={alternar} aria-label={rotulo} title={rotulo} className={className}>
      {tema === "dark" ? <Sun size={18} /> : <Moon size={18} />}
    </button>
  );
}

export function AppShell() {
  const { tema, alternar } = useTema();
  const [prefs] = useSalvo<Prefs>(PREFS_CHAVE, PREFS_PADRAO);
  const [recolhidaSalva, setRecolhidaSalva] = useSalvo<boolean>(MENU_RECOLHIDO_CHAVE, false);
  const [abertaNoAperto, setAbertaNoAperto] = useState(false);
  const apertada = useTelaApertada();
  const recolhida = apertada ? !abertaNoAperto : recolhidaSalva;
  const alternarMenu = () => (apertada ? setAbertaNoAperto((a) => !a) : setRecolhidaSalva((r) => !r));
  const conteudo = useRef<HTMLElement>(null);
  const foco = useModoFoco();
  const { pathname, hash, key: visita } = useLocation();
  const navegacao = useNavigationType();
  const posicao = posicaoMenu(prefs);
  const lateral = posicao === "esquerda" || posicao === "direita";
  const direita = posicao === "direita";
  const largura = recolhida ? 72 : 232;

  useLayoutEffect(() => {
    if (navegacao === "PUSH" && !hash) window.scrollTo(0, 0);
  }, [visita, navegacao, hash]);

  useEffect(() => {
    const estilo = document.documentElement.style;
    estilo.setProperty("--folga-direita", !foco && direita ? `${largura}px` : "0px");
    estilo.setProperty("--folga-baixo", !foco && posicao === "baixo" ? `${ALTURA_BARRA}px` : "0px");
    estilo.setProperty("--folga-topo", !foco && posicao === "cima" ? `${ALTURA_BARRA}px` : "0px");
  }, [foco, direita, posicao, largura]);

  const colunas = !lateral
    ? ""
    : foco
      ? "md:grid-cols-[0px_1fr_0px]"
      : direita
        ? recolhida
          ? "md:grid-cols-[0px_1fr_72px]"
          : "md:grid-cols-[0px_1fr_232px]"
        : recolhida
          ? "md:grid-cols-[72px_1fr_0px]"
          : "md:grid-cols-[232px_1fr_0px]";
  const botaoLinha = `flex min-h-10 w-full items-center gap-3 rounded-xl py-2.5 text-sm text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink ${
    recolhida ? "justify-center px-0" : "px-3"
  }`;
  const IconeRecolher = direita
    ? recolhida
      ? PanelRightOpen
      : PanelRightClose
    : recolhida
      ? PanelLeftOpen
      : PanelLeftClose;

  return (
    <div
      className={`min-h-screen ${lateral ? "md:grid" : "md:flex md:flex-col"} transition-[grid-template-columns] duration-200 motion-reduce:transition-none ${colunas}`}
    >
      <a
        href="#conteudo"
        onClick={(e) => {
          e.preventDefault();
          conteudo.current?.focus();
        }}
        className="fixed left-3 top-3 z-50 -translate-y-[200%] rounded-xl border border-line bg-surface px-4 py-2.5 text-sm font-semibold text-ink shadow-[var(--shadow)] focus:translate-y-0"
      >
        Pular para o conteúdo
      </a>

      {lateral && (
        <aside
          className={`sem-barra sticky top-0 hidden h-dvh min-w-0 flex-col overflow-x-hidden overflow-y-auto border-line bg-surface px-3 py-6 *:shrink-0 md:row-start-1 [@media(max-height:500px)]:py-3 ${
            direita ? "border-l md:col-start-3" : "border-r md:col-start-1"
          } ${foco ? "" : "md:flex"}`}
        >
          <Link
            to="/"
            aria-label="Organizalis: ir para Hoje"
            className="rounded-xl transition-opacity hover:opacity-80 focus-visible:outline-2 focus-visible:outline-accent"
          >
            <Marca recolhida={recolhida} />
          </Link>
          <nav className="mt-10 flex flex-col gap-1 [@media(max-height:500px)]:mt-4" aria-label="Principal">
            {[...NAV, CONFIG].map(({ para, rotulo, icone: Icone, fim }) => (
              <NavLink
                key={para}
                to={para}
                end={fim}
                title={recolhida ? rotulo : undefined}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-xl py-2.5 text-corpo font-medium transition-colors ${
                    recolhida ? "justify-center px-0" : "px-3"
                  } ${isActive ? "bg-accent-soft text-accent-text" : "text-ink-2 hover:bg-surface-2 hover:text-ink"}`
                }
              >
                {({ isActive }) => (
                  <>
                    <Icone size={19} strokeWidth={isActive ? 2.2 : 1.8} />
                    <span className={recolhida ? "sr-only" : ""}>{rotulo}</span>
                  </>
                )}
              </NavLink>
            ))}
          </nav>

          <div className="mt-auto flex flex-col gap-1 pt-1">
            <BotaoNotas comRotulo={!recolhida} className={botaoLinha} />
            <button
              type="button"
              onClick={alternarMenu}
              aria-expanded={!recolhida}
              aria-label={recolhida ? "Expandir menu" : "Recolher menu"}
              title={recolhida ? "Expandir menu" : "Recolher menu"}
              className={botaoLinha}
            >
              <IconeRecolher size={18} />
              <span className={recolhida ? "sr-only" : ""}>Recolher menu</span>
            </button>
            <button
              type="button"
              onClick={alternar}
              title={recolhida ? (tema === "dark" ? "Tema claro" : "Tema escuro") : undefined}
              className={botaoLinha}
            >
              {tema === "dark" ? <Sun size={18} /> : <Moon size={18} />}
              <span className={recolhida ? "sr-only" : ""}>{tema === "dark" ? "Tema claro" : "Tema escuro"}</span>
            </button>
          </div>
        </aside>
      )}

      {!lateral && (
        <header
          style={{ height: ALTURA_BARRA }}
          className={`z-40 hidden items-center gap-4 border-line bg-surface/95 px-4 backdrop-blur lg:px-6 ${
            posicao === "cima" ? "sticky top-0 border-b" : "fixed inset-x-0 bottom-0 border-t"
          } ${foco ? "" : "md:flex"}`}
        >
          <Link
            to="/"
            aria-label="Organizalis: ir para Hoje"
            className="shrink-0 rounded-xl transition-opacity hover:opacity-80 focus-visible:outline-2 focus-visible:outline-accent"
          >
            <Marca recolhida={false} compacta />
          </Link>
          <nav className="flex min-w-0 flex-1 items-center justify-center gap-1" aria-label="Principal">
            {[...NAV, CONFIG].map(({ para, rotulo, icone: Icone, fim }) => (
              <NavLink
                key={para}
                to={para}
                end={fim}
                title={rotulo}
                className={({ isActive }) =>
                  `flex items-center gap-2 rounded-xl px-3 py-2 text-corpo font-medium whitespace-nowrap transition-colors ${
                    isActive ? "bg-accent-soft text-accent-text" : "text-ink-2 hover:bg-surface-2 hover:text-ink"
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <Icone size={19} strokeWidth={isActive ? 2.2 : 1.8} />
                    <span className="sr-only xl:not-sr-only">{rotulo}</span>
                  </>
                )}
              </NavLink>
            ))}
          </nav>
          <BotaoNotas className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink" />
          <BotaoTema
            tema={tema}
            alternar={alternar}
            className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink"
          />
        </header>
      )}

      <div
        className={`sticky top-0 z-30 items-center justify-between border-b border-line bg-surface px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] md:hidden ${
          foco ? "hidden" : "flex"
        }`}
      >
        <Marca recolhida={false} />
        <div className="-my-1 -mr-2 flex">
          <BotaoNotas className="grid h-11 w-11 place-items-center rounded-lg text-ink-2 hover:text-ink" />
          <BotaoTema
            tema={tema}
            alternar={alternar}
            className="grid h-11 w-11 place-items-center rounded-lg text-ink-2 hover:text-ink"
          />
        </div>
      </div>

      <main
        id="conteudo"
        ref={conteudo}
        tabIndex={-1}
        className={`min-w-0 px-5 outline-none! sm:px-8 ${
          foco
            ? "pb-10 pt-5 md:pt-6"
            : `pb-[calc(7rem+env(safe-area-inset-bottom))] pt-6 sm:pt-8 md:pt-12 lg:px-12 ${posicao === "baixo" ? "md:pb-28" : "md:pb-16"}`
        } ${lateral ? "md:col-start-2 md:row-start-1" : "md:flex-1"}`}
      >
        <div className={`mx-auto ${foco ? "max-w-[1400px]" : "max-w-6xl"}`}>
          <AvisoAppAntigo />
          <AvisoVersaoNova />
          {!COM_CONTA && <AvisoBackup />}
          <Protecao local={pathname}>
            <div key={pathname.split("/")[1]} className="anim-pagina">
              <Outlet />
            </div>
          </Protecao>
        </div>
      </main>

      <nav
        aria-label="Principal"
        className={`fixed inset-x-0 bottom-0 z-40 auto-cols-fr grid-flow-col border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden ${foco ? "hidden" : "grid"}`}
      >
        {[...NAV, { ...CONFIG, rotulo: "Config." }].map(({ para, rotulo, icone: Icone, fim }) => (
          <NavLink
            key={para}
            to={para}
            end={fim}
            className={({ isActive }) =>
              `flex flex-col items-center gap-0.5 py-2.5 text-micro font-semibold ${
                isActive ? "text-accent-text" : "text-ink-3"
              }`
            }
          >
            <Icone size={19} />
            {rotulo}
          </NavLink>
        ))}
      </nav>

      <NotasRapidas flutuante={foco} />
      <Sincronia />
    </div>
  );
}
