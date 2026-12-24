import { Simbolo } from "../brand/Simbolo";

export function Moldura({ titulo, texto, children }: { titulo: string; texto?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <main className="grid min-h-dvh place-items-center bg-bg px-5 pt-[max(2.5rem,env(safe-area-inset-top))] pb-[max(2.5rem,env(safe-area-inset-bottom))] text-ink">
      <div className="w-full max-w-sm">
        <Simbolo altura="56px" />
        <h1 className="page-title mt-6">{titulo}</h1>
        {texto && <p className="mt-2.5 text-ink-2">{texto}</p>}
        <div className="mt-7">{children}</div>
      </div>
    </main>
  );
}

export function Abrindo({ texto }: { texto: string }) {
  return (
    <main role="status" className="grid min-h-dvh place-items-center bg-bg px-5 text-ink-2">
      <div className="molde-atrasado flex flex-col items-center gap-5 text-center">
        <Simbolo altura="56px" />
        <p>{texto}</p>
      </div>
    </main>
  );
}
