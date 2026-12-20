import { Link, NavLink, Outlet } from "react-router-dom";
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
} from "lucide-react";
import { useTema } from "../../lib/hooks";
import { useSalvo } from "../../lib/armazenamento";
import { useModoFoco } from "../../lib/foco";
import { MENU_RECOLHIDO_CHAVE } from "../../lib/prefs";
import { Simbolo } from "../brand/Simbolo";
import { NotasRapidas } from "../notas-rapidas/NotasRapidas";

const NAV = [
  { para: "/", rotulo: "Hoje", icone: House, fim: true },
  { para: "/agenda", rotulo: "Agenda", icone: CalendarDays },
  { para: "/financeiro", rotulo: "Finanças", icone: Wallet },
  { para: "/anotacao", rotulo: "Anotações", icone: NotebookPen },
  { para: "/estudos", rotulo: "Estudos", icone: GraduationCap },
];

const CONFIG = { para: "/configuracoes", rotulo: "Configurações", icone: Settings, fim: false };

function Marca({ recolhida }: { recolhida: boolean }) {
  return (
    <span className={`flex items-center gap-2.5 px-3 ${recolhida ? "justify-center" : ""}`}>
      <Simbolo altura="1.9rem" />
      <span
        className={`font-display text-[1.5rem] leading-none tracking-tight text-ink ${recolhida ? "sr-only" : ""}`}
      >
        Organizalis
      </span>
    </span>
  );
}

export function AppShell() {
  const { tema, alternar } = useTema();
  const [recolhida, setRecolhida] = useSalvo<boolean>(MENU_RECOLHIDO_CHAVE, false);
  const foco = useModoFoco();
  const colunas = foco ? "md:grid-cols-1" : recolhida ? "md:grid-cols-[72px_1fr]" : "md:grid-cols-[232px_1fr]";
  const botaoLinha = `flex w-full items-center gap-3 rounded-xl py-2.5 text-sm text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink ${
    recolhida ? "justify-center px-0" : "px-3"
  }`;

  return (
    <div
      className={`min-h-screen md:grid transition-[grid-template-columns] duration-200 motion-reduce:transition-none ${colunas}`}
    >
      <aside
        className={`sticky top-0 hidden h-screen flex-col overflow-hidden border-r border-line bg-surface px-3 py-6 ${
          foco ? "" : "md:flex"
        }`}
      >
        <Link
          to="/"
          aria-label="Organizalis: ir para Hoje"
          className="rounded-xl transition-opacity hover:opacity-80 focus-visible:outline-2 focus-visible:outline-accent"
        >
          <Marca recolhida={recolhida} />
        </Link>
        <nav className="mt-10 flex flex-col gap-1" aria-label="Principal">
          {[...NAV, CONFIG].map(({ para, rotulo, icone: Icone, fim }) => (
            <NavLink
              key={para}
              to={para}
              end={fim}
              title={recolhida ? rotulo : undefined}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-xl py-2.5 text-[15px] font-medium transition-colors ${
                  recolhida ? "justify-center px-0" : "px-3"
                } ${isActive ? "bg-surface-2 text-ink" : "text-ink-2 hover:bg-surface-2 hover:text-ink"}`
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

        <div className="mt-auto flex flex-col gap-1">
          <button
            type="button"
            onClick={() => setRecolhida((r) => !r)}
            aria-expanded={!recolhida}
            aria-label={recolhida ? "Expandir menu" : "Recolher menu"}
            title={recolhida ? "Expandir menu" : "Recolher menu"}
            className={botaoLinha}
          >
            {recolhida ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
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

      <div
        className={`sticky top-0 z-30 items-center justify-between border-b border-line bg-surface px-4 py-3 md:hidden ${
          foco ? "hidden" : "flex"
        }`}
      >
        <Marca recolhida={false} />
        <button
          onClick={alternar}
          aria-label={tema === "dark" ? "Usar tema claro" : "Usar tema escuro"}
          className="rounded-lg p-2 text-ink-2 hover:text-ink"
        >
          {tema === "dark" ? <Sun size={19} /> : <Moon size={19} />}
        </button>
      </div>

      <main
        className={`min-w-0 px-5 sm:px-8 ${foco ? "pb-10 pt-5 md:pt-6" : "pb-28 pt-8 md:pb-16 md:pt-12 lg:px-12"}`}
      >
        <div className={`mx-auto ${foco ? "max-w-[1400px]" : "max-w-6xl"}`}>
          <Outlet />
        </div>
      </main>

      <nav
        aria-label="Principal"
        className={`fixed inset-x-0 bottom-0 z-40 grid-cols-6 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden ${foco ? "hidden" : "grid"}`}
      >
        {[...NAV, { ...CONFIG, rotulo: "Config." }].map(({ para, rotulo, icone: Icone, fim }) => (
          <NavLink
            key={para}
            to={para}
            end={fim}
            className={({ isActive }) =>
              `flex flex-col items-center gap-0.5 py-2.5 text-[10px] font-semibold ${
                isActive ? "text-accent-text" : "text-ink-3"
              }`
            }
          >
            <Icone size={19} />
            {rotulo}
          </NavLink>
        ))}
      </nav>

      <NotasRapidas />
    </div>
  );
}
