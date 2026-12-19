import { NavLink, Outlet } from "react-router-dom";
import { Sun, Moon, CalendarDays, Wallet, NotebookPen, GraduationCap, House, Settings } from "lucide-react";
import { useTema } from "../../lib/hooks";
import { Simbolo } from "../brand/Simbolo";

const NAV = [
  { para: "/", rotulo: "Hoje", icone: House, fim: true },
  { para: "/agenda", rotulo: "Agenda", icone: CalendarDays },
  { para: "/financeiro", rotulo: "Finanças", icone: Wallet },
  { para: "/anotacao", rotulo: "Anotações", icone: NotebookPen },
  { para: "/estudos", rotulo: "Estudos", icone: GraduationCap },
];

const CONFIG = { para: "/configuracoes", rotulo: "Configurações", icone: Settings, fim: false };

function Marca() {
  return (
    <span className="flex items-center gap-2.5 px-3">
      <Simbolo altura="1.9rem" />
      <span className="font-display text-[1.5rem] leading-none tracking-tight text-ink">Organizalis</span>
    </span>
  );
}

export function AppShell() {
  const { tema, alternar } = useTema();

  return (
    <div className="min-h-screen md:grid md:grid-cols-[232px_1fr]">
      <aside className="sticky top-0 hidden h-screen flex-col border-r border-line bg-surface px-3 py-6 md:flex">
        <Marca />
        <nav className="mt-10 flex flex-col gap-1" aria-label="Principal">
          {[...NAV, CONFIG].map(({ para, rotulo, icone: Icone, fim }) => (
            <NavLink
              key={para}
              to={para}
              end={fim}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] font-medium transition-colors ${
                  isActive ? "bg-surface-2 text-ink" : "text-ink-2 hover:bg-surface-2 hover:text-ink"
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <Icone size={19} strokeWidth={isActive ? 2.2 : 1.8} />
                  {rotulo}
                </>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="mt-auto">
          <button
            onClick={alternar}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink"
          >
            {tema === "dark" ? <Sun size={18} /> : <Moon size={18} />}
            {tema === "dark" ? "Tema claro" : "Tema escuro"}
          </button>
        </div>
      </aside>

      <div className="sticky top-0 z-30 flex items-center justify-between border-b border-line bg-surface px-4 py-3 md:hidden">
        <Marca />
        <button
          onClick={alternar}
          aria-label={tema === "dark" ? "Usar tema claro" : "Usar tema escuro"}
          className="rounded-lg p-2 text-ink-2 hover:text-ink"
        >
          {tema === "dark" ? <Sun size={19} /> : <Moon size={19} />}
        </button>
      </div>

      <main className="min-w-0 px-5 pb-28 pt-8 sm:px-8 md:pb-16 md:pt-12 lg:px-12">
        <div className="mx-auto max-w-6xl">
          <Outlet />
        </div>
      </main>

      <nav
        aria-label="Principal"
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-6 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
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
    </div>
  );
}
