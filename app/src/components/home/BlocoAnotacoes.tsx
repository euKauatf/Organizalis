import { useState } from "react";
import { Link } from "react-router-dom";
import { destinoDe } from "../anotacoes/achar";
import { quandoEditou } from "../anotacoes/datas";
import { SeloItem } from "../anotacoes/SeloItem";
import { useAoVoltar } from "../anotacoes/useAoVoltar";
import { MoldeLinhas } from "../layout/Moldes";
import { api } from "../../lib/api";
import { useCarregar } from "../../lib/hooks";
import type { InicioAnotacoes, ItemAnotacao } from "../../lib/types";
import { FalhaAoCarregar } from "./FalhaAoCarregar";

const MAXIMO = 5;
const MAXIMO_SOZINHO = 6;

function Linha({ item, detalhe }: { item: ItemAnotacao; detalhe: string }) {
  const { to, state } = destinoDe(item);
  return (
    <li className="min-w-0">
      <Link
        to={to}
        state={state}
        className="-mx-2 flex min-h-13 items-center gap-3 rounded-lg px-2 py-1.5 transition-colors hover:bg-surface-2"
      >
        <SeloItem item={item} />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium text-ink">{item.titulo}</span>
          <span className="block truncate text-sm text-ink-3">{detalhe}</span>
        </span>
      </Link>
    </li>
  );
}

export function BlocoAnotacoes({ agora }: { agora: Date }) {
  const [verTudo, setVerTudo] = useState(false);
  const inicio = useCarregar<InicioAnotacoes>(() => api<InicioAnotacoes>("/api/anotacoes/inicio"), [], {
    fixados: [],
    recentes: [],
  });
  useAoVoltar(inicio.recarregar);

  const { fixados, recentes } = inicio.dados;
  const dois = fixados.length > 0 && recentes.length > 0;
  const maximo = dois ? MAXIMO : MAXIMO_SOZINHO;
  const sobra = fixados.length - maximo;
  const lista = `grid grid-cols-[minmax(0,1fr)] gap-x-6 ${dois ? "" : "@xl:grid-cols-2"}`;

  const lugar = (item: ItemAnotacao) => item.caminho?.at(-1);
  const detalheRecente = (item: ItemAnotacao) => {
    const quando = item.editado_em ? quandoEditou(item.editado_em, agora) : "";
    const onde = lugar(item);
    return [quando, onde && `em ${onde}`].filter(Boolean).join(" · ") || "em Anotações";
  };

  return (
    <div className="@container flex min-h-0 flex-1 flex-col">
      <div className="mb-2 flex items-center justify-between gap-3">
        <h2 className="section-title">Anotações</h2>
        <Link
          to="/anotacao"
          className="inline-flex min-h-11 items-center text-sm font-semibold text-accent-text underline-offset-2 hover:underline mouse:min-h-0"
        >
          Ver todas
        </Link>
      </div>

      {!inicio.pronto && inicio.erro ? (
        <FalhaAoCarregar texto="Não consegui carregar as anotações agora." aoTentar={inicio.recarregar} />
      ) : !inicio.pronto ? (
        <MoldeLinhas quantas={3} />
      ) : fixados.length === 0 && recentes.length === 0 ? (
        <p className="py-2 text-sm text-ink-3">O que você escrever em Anotações aparece aqui.</p>
      ) : (
        <div className={`anim-fade grid grid-cols-[minmax(0,1fr)] gap-x-6 gap-y-4 ${dois ? "@xl:grid-cols-2" : ""}`}>
          {fixados.length > 0 && (
            <section aria-label="Fixados">
              <h3 className="mb-1 text-sm font-semibold text-ink-2">Fixados</h3>
              <ul className={lista}>
                {(verTudo ? fixados : fixados.slice(0, maximo)).map((item) => (
                  <Linha key={item.id} item={item} detalhe={`em ${lugar(item) ?? "Anotações"}`} />
                ))}
              </ul>
              {sobra > 0 && (
                <button
                  type="button"
                  aria-expanded={verTudo}
                  onClick={() => setVerTudo((v) => !v)}
                  className="inline-flex min-h-11 items-center text-sm font-semibold text-accent-text underline-offset-2 hover:underline mouse:min-h-9"
                >
                  {verTudo ? "Mostrar menos" : `Mostrar mais ${sobra}`}
                </button>
              )}
            </section>
          )}
          {recentes.length > 0 && (
            <section aria-label="Recentes">
              <h3 className="mb-1 text-sm font-semibold text-ink-2">Recentes</h3>
              <ul className={lista}>
                {recentes.slice(0, maximo).map((item) => (
                  <Linha key={item.id} item={item} detalhe={detalheRecente(item)} />
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
