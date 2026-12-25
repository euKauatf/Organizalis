import type { ReactNode } from "react";
import { CabecalhoPagina, Esqueleto, Painel } from "../ui";

export function Molde({
  children,
  className = "",
  parado = false,
  atrasado = false,
}: {
  children: ReactNode;
  className?: string;
  parado?: boolean;
  atrasado?: boolean;
}) {
  return (
    <div
      role={parado ? undefined : "status"}
      aria-label={parado ? undefined : "Carregando"}
      aria-hidden={parado || undefined}
      className={`${parado ? "molde-parado" : ""} ${atrasado ? "molde-atrasado" : ""} ${className}`}
    >
      {children}
    </div>
  );
}

const LARGURAS = ["w-3/5", "w-2/5", "w-1/2", "w-2/3", "w-1/3"];

function Linhas({ quantas, selo = false, valor = false }: { quantas: number; selo?: boolean; valor?: boolean }) {
  return (
    <div className="divide-y divide-line">
      {Array.from({ length: quantas }, (_, i) => (
        <div key={i} className="flex items-center gap-3 py-3.5">
          {selo && <Esqueleto className="h-9 w-9 shrink-0 rounded-xl" />}
          <div className="min-w-0 flex-1 space-y-2">
            <Esqueleto className={`h-4 ${LARGURAS[i % LARGURAS.length]}`} />
            {selo && <Esqueleto className="h-3 w-1/4" />}
          </div>
          {valor && <Esqueleto className="h-4 w-20 shrink-0" />}
        </div>
      ))}
    </div>
  );
}

export function MoldeLinhas({ quantas = 3, parado }: { quantas?: number; parado?: boolean }) {
  return (
    <Molde parado={parado}>
      <Linhas quantas={quantas} />
    </Molde>
  );
}

export function MoldeLista({ parado }: { parado?: boolean }) {
  return (
    <Molde parado={parado}>
      <Painel className="p-5 sm:p-6">
        <Esqueleto className="mb-3 h-6 w-44" />
        <Linhas quantas={6} selo valor />
      </Painel>
    </Molde>
  );
}

export function MoldeHabitos({ parado }: { parado?: boolean }) {
  return (
    <Molde parado={parado}>
      <Painel className="px-4 py-3 sm:px-6 sm:py-4">
        <Linhas quantas={4} valor />
      </Painel>
    </Molde>
  );
}

export function MoldePainelMes({ parado }: { parado?: boolean }) {
  return (
    <Molde parado={parado} className="space-y-6">
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <Painel className="p-5 sm:p-6">
          <Esqueleto className="h-4 w-32" />
          <Esqueleto className="mt-3 h-10 w-52" />
          <Esqueleto className="mt-3 h-4 w-44" />
          <div className="mt-6 space-y-3.5 border-t border-line pt-5">
            {[0, 1, 2, 3].map((i) => (
              <Esqueleto key={i} className="h-4 w-full" />
            ))}
          </div>
        </Painel>
        <Painel className="flex flex-col">
          <div className="flex-1 p-5 sm:p-6">
            <Esqueleto className="h-6 w-40" />
            <Esqueleto className="mt-2 h-4 w-60 max-w-full" />
            <Esqueleto className="mt-5 h-48 w-full" />
          </div>
          <div className="grid divide-y divide-line border-t border-line sm:grid-cols-3 sm:divide-x sm:divide-y-0">
            {[0, 1, 2].map((i) => (
              <div key={i} className="space-y-2 px-5 py-4 sm:px-6">
                <Esqueleto className="h-4 w-16" />
                <Esqueleto className="h-6 w-28 max-w-full" />
              </div>
            ))}
          </div>
        </Painel>
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 xl:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <Painel className="p-4 sm:p-6">
          <Esqueleto className="mb-3 h-6 w-48" />
          <Linhas quantas={5} selo valor />
        </Painel>
        <Painel className="p-4 sm:p-6">
          <Esqueleto className="mb-3 h-6 w-36" />
          <Linhas quantas={4} selo />
        </Painel>
      </div>
    </Molde>
  );
}

export function MoldeMural() {
  return (
    <Molde className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <Painel key={i} className="flex h-[13.5rem] flex-col overflow-hidden lg:h-[16.25rem]">
          <Esqueleto className="flex-1 rounded-none" />
          <div className="space-y-2 border-t border-line p-3.5">
            <Esqueleto className={`h-4 ${LARGURAS[i % LARGURAS.length]}`} />
            <Esqueleto className="h-3 w-16" />
          </div>
        </Painel>
      ))}
    </Molde>
  );
}

export function MoldeArquivo() {
  return (
    <Molde className="mx-auto max-w-4xl">
      <div className="mb-2 flex h-11 items-center mouse:h-9">
        <Esqueleto className="h-4 w-40" />
      </div>
      <Esqueleto className="mb-3 h-11 rounded-xl" />
      <Painel className="overflow-hidden">
        <Esqueleto className="h-24 rounded-none md:h-32" />
        <div className="space-y-4 px-5 pt-14 pb-16 sm:px-10 md:px-16">
          <Esqueleto className="h-10 w-3/5" />
          <div className="space-y-3 pt-4">
            <Esqueleto className="h-4 w-full" />
            <Esqueleto className="h-4 w-11/12" />
            <Esqueleto className="h-4 w-4/5" />
            <Esqueleto className="h-4 w-2/3" />
          </div>
        </div>
      </Painel>
    </Molde>
  );
}

export function MoldePasta() {
  return (
    <Molde atrasado>
      <Esqueleto className="mb-3 h-4 w-40" />
      <Esqueleto className="mb-8 h-12 w-72 max-w-full" />
      <MoldeMural />
    </Molde>
  );
}

export function PaginaMoldeFinancas() {
  return (
    <Molde atrasado>
      <CabecalhoPagina titulo="Finanças" subtitulo="Quanto você tem, o que entrou, o que saiu e o que ainda vem." />
      <Esqueleto className="mb-6 h-11 w-full max-w-xl rounded-xl" />
      <MoldePainelMes />
    </Molde>
  );
}

export function PaginaMoldeHabitos() {
  return (
    <Molde atrasado>
      <CabecalhoPagina titulo="Hábitos" subtitulo="O que você quer manter, e como foi nos últimos 7 dias." />
      <MoldeHabitos parado />
    </Molde>
  );
}

export function PaginaMoldeAnotacoes() {
  return (
    <Molde atrasado>
      <CabecalhoPagina
        titulo="Anotações"
        subtitulo="Pastas, arquivos, textos e imagens para organizar o que importa."
      />
      <MoldeMural />
    </Molde>
  );
}

export function PaginaMoldeConfiguracoes() {
  return (
    <Molde atrasado>
      <CabecalhoPagina titulo="Configurações" subtitulo="Aparência, tela inicial e preferências de cada área." />
      <div className="lg:grid lg:grid-cols-[176px_minmax(0,1fr)] lg:gap-12">
        <div className="mb-8 flex gap-1.5 overflow-hidden lg:mb-0 lg:flex-col">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <Esqueleto key={i} className="h-10 w-28 shrink-0 rounded-xl lg:w-full" />
          ))}
        </div>
        <div className="min-w-0 max-w-3xl space-y-12">
          {[5, 3].map((linhas) => (
            <div key={linhas}>
              <Esqueleto className="mb-3 h-6 w-36" />
              <Painel className="divide-y divide-line">
                {Array.from({ length: linhas }, (_, i) => (
                  <div key={i} className="flex items-center justify-between gap-8 px-5 py-5 sm:px-6">
                    <Esqueleto className="h-4 w-32" />
                    <Esqueleto className="h-9 w-40 rounded-xl" />
                  </div>
                ))}
              </Painel>
            </div>
          ))}
        </div>
      </div>
    </Molde>
  );
}
