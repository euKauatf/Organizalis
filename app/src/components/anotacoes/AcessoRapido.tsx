import type { CSSProperties, ReactNode } from "react";
import { Link } from "react-router-dom";
import { Pin } from "lucide-react";
import { BotaoIcone, Esqueleto } from "../ui";
import { SeloItem } from "./SeloItem";
import { destinoDe } from "./achar";
import { nomeCurto } from "./acoesItem";
import { esperarGravacoes } from "./caneta";
import { quandoEditou } from "./datas";
import { api } from "../../lib/api";
import { useCarregar } from "../../lib/hooks";
import type { InicioAnotacoes, ItemAnotacao } from "../../lib/types";

const MAXIMO_CONTINUAR = 4;
const COLUNAS = 4;

function Faixa({ titulo, colunas, children }: { titulo: string; colunas?: number; children: ReactNode }) {
  return (
    <section
      aria-label={titulo}
      style={colunas ? ({ "--colunas": colunas } as CSSProperties) : undefined}
      className={
        colunas ? "xl:col-[span_var(--colunas)] xl:[&>ul]:grid-cols-[repeat(var(--colunas),minmax(0,1fr))]" : undefined
      }
    >
      <h2 className="mb-2.5 text-sm font-semibold text-ink-2">{titulo}</h2>
      {children}
    </section>
  );
}

function Atalho({ item, detalhe, acao }: { item: ItemAnotacao; detalhe: string; acao?: ReactNode }) {
  const { to, state } = destinoDe(item);
  return (
    <li className="relative">
      <Link
        to={to}
        state={state}
        className={`cartao-anotacao flex h-full items-center gap-3 rounded-xl border border-line bg-surface py-2.5 pl-2.5 ${
          acao ? "pr-12" : "pr-3.5"
        }`}
      >
        <SeloItem item={item} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold text-ink">{item.titulo}</span>
          <span className="mt-0.5 block truncate text-xs text-ink-3">{detalhe}</span>
        </span>
      </Link>
      {acao}
    </li>
  );
}

const GRADE = "grid grid-cols-[minmax(0,1fr)] gap-2.5 sm:grid-cols-2 xl:grid-cols-4";

export function AcessoRapido({
  versao,
  agora,
  aoDesafixar,
}: {
  versao: number;
  agora: Date;
  aoDesafixar: (item: ItemAnotacao) => void;
}) {
  const inicio = useCarregar<InicioAnotacoes | null>(
    () => esperarGravacoes().then(() => api<InicioAnotacoes>("/api/anotacoes/inicio")),
    [versao],
    null,
  );

  if (!inicio.dados) {
    if (inicio.erro) return null;
    return (
      <div aria-hidden="true" className="mb-8">
        <Esqueleto className="mb-3 h-4 w-44" />
        <div className={GRADE}>
          {[0, 1, 2, 3].map((i) => (
            <Esqueleto key={i} className={`h-[3.75rem] rounded-xl ${i > 1 ? "max-sm:hidden" : ""}`} />
          ))}
        </div>
      </div>
    );
  }

  const { fixados } = inicio.dados;
  const recentes = inicio.dados.recentes.slice(0, MAXIMO_CONTINUAR);
  if (fixados.length === 0 && recentes.length === 0) return null;

  const lugar = (item: ItemAnotacao) => item.caminho?.at(-1);

  const lado = fixados.length > 0 && recentes.length > 0 && fixados.length + recentes.length <= COLUNAS;

  return (
    <div className={`mb-8 ${lado ? "grid grid-cols-[minmax(0,1fr)] gap-x-2.5 gap-y-6 xl:grid-cols-4" : "space-y-6"}`}>
      {fixados.length > 0 && (
        <Faixa titulo="Fixados" colunas={lado ? fixados.length : undefined}>
          <ul className={GRADE}>
            {fixados.map((item) => (
              <Atalho
                key={item.id}
                item={item}
                detalhe={lugar(item) ? `em ${lugar(item)}` : "em Anotações"}
                acao={
                  <BotaoIcone
                    rotulo={`Desafixar ${nomeCurto(item)}`}
                    onClick={() => aoDesafixar(item)}
                    className="!absolute right-1.5 top-1/2 -translate-y-1/2"
                  >
                    <Pin size={16} fill="currentColor" />
                  </BotaoIcone>
                }
              />
            ))}
          </ul>
        </Faixa>
      )}
      {recentes.length > 0 && (
        <Faixa titulo="Continuar de onde parou" colunas={lado ? recentes.length : undefined}>
          <ul className={`${GRADE} max-sm:[&>li:nth-child(n+3)]:hidden`}>
            {recentes.map((item) => {
              const quando = item.editado_em ? quandoEditou(item.editado_em, agora) : "";
              return (
                <Atalho
                  key={item.id}
                  item={item}
                  detalhe={[quando, lugar(item) && `em ${lugar(item)}`].filter(Boolean).join(" · ")}
                />
              );
            })}
          </ul>
        </Faixa>
      )}
    </div>
  );
}
