import { useRef, useState } from "react";
import { Check, Download, FileUp, Trash2, TriangleAlert, X } from "lucide-react";
import { Botao, BotaoIcone, Confirmar } from "../ui";
import { useToast } from "../ui/Toast";
import { useSalvo } from "../../lib/armazenamento";
import { mensagemDeErro } from "../../lib/api";
import { useTema } from "../../lib/hooks";
import { FONTES, temaAtivo, type Prefs } from "../../lib/prefs";
import {
  arquivoDoTema,
  BASE,
  baixarArquivo,
  CORES,
  LIMITE_TEMAS,
  lerArquivoTema,
  modeloDeTema,
  nomeDoArquivo,
  TEMAS_CHAVE,
  TEMAS_EMBUTIDOS,
  TEMAS_PADRAO,
  type Modo,
  type Paleta,
  type TemaPersonalizado,
} from "../../lib/temas";
import { Linha } from "./Pecas";
import { escolherComSetas } from "./setas";

function Amostra({ paleta, modo }: { paleta: Paleta; modo: Modo }) {
  const c = { ...BASE[modo], ...paleta };
  return (
    <span
      aria-hidden="true"
      className="flex h-10 w-10 shrink-0 flex-col justify-between rounded-lg border p-1.5 ring-2 ring-surface @lg:w-12"
      style={{ background: c.fundo, borderColor: c.linha }}
    >
      <span className="h-1.5 w-3/5 rounded-full" style={{ background: c.texto }} />
      <span className="flex items-center gap-1">
        <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: c.destaque }} />
        <span className="h-3 flex-1 rounded" style={{ background: c.superficie }} />
      </span>
    </span>
  );
}

function modosDoTema(t: Pick<TemaPersonalizado, "claro" | "escuro">): string {
  if (t.claro && t.escuro) return "Claro e escuro";
  return t.claro ? "Só modo claro" : "Só modo escuro";
}

const NOME_DO_MODO: Record<Modo, string> = { light: "claro", dark: "escuro" };

const outroModo = (modo: Modo): Modo => (modo === "dark" ? "light" : "dark");

const temCores = (t: Pick<TemaPersonalizado, "claro" | "escuro">, modo: Modo) => !!(modo === "dark" ? t.escuro : t.claro);

function Cartao({
  nome,
  detalhe,
  claro,
  escuro,
  ativo,
  deitado,
  aoAplicar,
  acoes,
}: {
  nome: string;
  detalhe?: string;
  claro?: Paleta;
  escuro?: Paleta;
  ativo: boolean;
  deitado?: boolean;
  aoAplicar: () => void;
  acoes?: React.ReactNode;
}) {
  return (
    <div
      className={`relative flex rounded-xl border transition-colors ${
        deitado ? "col-span-full items-center gap-2 pr-1.5 @2xl:col-span-2" : ""
      } ${
        ativo ? "border-accent bg-accent-soft" : "border-line hover:bg-surface-2"
      }`}
    >
      <button
        type="button"
        role="radio"
        aria-checked={ativo}
        tabIndex={ativo ? 0 : -1}
        onClick={aoAplicar}
        className={`flex min-w-0 flex-1 gap-3 rounded-xl text-left ${deitado ? "items-center py-3 pl-3" : "flex-col p-3"}`}
      >
        <span className="flex shrink-0 -space-x-3 @lg:-space-x-4">
          {claro && <Amostra paleta={claro} modo="light" />}
          {escuro && <Amostra paleta={escuro} modo="dark" />}
        </span>
        <span className="w-full min-w-0">
          <span className="flex items-center gap-1.5 text-corpo font-semibold text-ink">
            <span className="truncate">{nome}</span>
            {ativo && <Check size={15} className="shrink-0 text-accent-text" strokeWidth={2.6} />}
          </span>
          {detalhe && <span className={`block truncate text-xs ${ativo ? "text-ink-2" : "text-ink-3"}`}>{detalhe}</span>}
        </span>
      </button>
      {acoes && <span className={`flex shrink-0 ${deitado ? "" : "absolute top-1 right-1"}`}>{acoes}</span>}
    </div>
  );
}

export function SecaoTemas({ prefs, mudar }: { prefs: Prefs; mudar: (parcial: Partial<Prefs>) => void }) {
  const toast = useToast();
  const [temas, setTemas] = useSalvo<TemaPersonalizado[]>(TEMAS_CHAVE, TEMAS_PADRAO);
  const [paraApagar, setParaApagar] = useState<TemaPersonalizado | null>(null);
  const [avisos, setAvisos] = useState<{ nome: string; itens: string[] } | null>(null);
  const entrada = useRef<HTMLInputElement>(null);
  const ativo = temaAtivo(prefs, temas);
  const { tema: modo } = useTema();
  const soNoOutro = ativo && !temCores(ativo, modo) ? NOME_DO_MODO[outroModo(modo)] : null;

  const importar = async (arquivo?: File) => {
    if (!arquivo) return;
    try {
      if (arquivo.size > 64 * 1024) throw new Error("Esse arquivo é grande demais para um tema.");
      if (temas.length >= LIMITE_TEMAS) throw new Error(`Cabem até ${LIMITE_TEMAS} temas. Apague algum antes de importar.`);
      const { tema, avisos: lista } = lerArquivoTema(await arquivo.text(), FONTES.map((f) => f.id));
      const novo: TemaPersonalizado = { ...tema, id: crypto.randomUUID() };
      setTemas((atuais) => [...atuais, novo]);
      mudar({ temaId: novo.id });
      setAvisos(lista.length ? { nome: novo.nome, itens: lista } : null);
      toast(temCores(novo, modo) ? `Tema "${novo.nome}" importado e aplicado.` : `Tema "${novo.nome}" importado.`);
    } catch (e) {
      toast(mensagemDeErro(e), "erro");
    }
  };

  const apagar = () => {
    if (!paraApagar) return;
    const alvo = paraApagar;
    setParaApagar(null);
    try {
      setTemas((atuais) => atuais.filter((t) => t.id !== alvo.id));
      if (prefs.temaId === alvo.id) mudar({ temaId: null });
      toast(`Tema "${alvo.nome}" apagado.`);
    } catch (e) {
      toast(mensagemDeErro(e), "erro");
    }
  };

  const baixar = (tema: Omit<TemaPersonalizado, "id">) => {
    const { nome, autor, fonte, claro, escuro } = tema;
    baixarArquivo(nomeDoArquivo(nome), arquivoDoTema({ nome, autor, fonte, claro, escuro }));
  };

  return (
    <>
      <Linha
        rotulo="Tema de cores"
        dica="Troca as cores do app. Alguns temas mudam também a fonte dos títulos."
        largo
      >
        <div className="grid grid-cols-2 gap-2 @2xl:grid-cols-4"
          role="radiogroup"
          aria-label="Tema de cores"
          onKeyDown={escolherComSetas}
        >
          <Cartao
            nome="Padrão"
            claro={{ destaque: prefs.acento }}
            escuro={{ destaque: prefs.acento }}
            ativo={!ativo}
            aoAplicar={() => mudar({ temaId: null })}
          />
          {TEMAS_EMBUTIDOS.map((t) => (
            <Cartao
              key={t.id}
              nome={t.nome}
              claro={t.claro}
              escuro={t.escuro}
              ativo={ativo?.id === t.id}
              aoAplicar={() => mudar({ temaId: t.id })}
              acoes={
                <BotaoIcone rotulo={`Baixar o tema ${t.nome}`} onClick={() => baixar(t)}>
                  <Download size={16} />
                </BotaoIcone>
              }
            />
          ))}
          {temas.length > 0 && (
            <p className="col-span-full mt-2 px-1 text-xs font-semibold tracking-wide text-ink-3 uppercase">Importados</p>
          )}
          {temas.map((t) => (
            <Cartao
              key={t.id}
              nome={t.nome}
              detalhe={[t.autor && `por ${t.autor}`, modosDoTema(t)].filter(Boolean).join(" · ")}
              claro={t.claro}
              escuro={t.escuro}
              ativo={ativo?.id === t.id}
              deitado
              aoAplicar={() => mudar({ temaId: t.id })}
              acoes={
                <>
                  <BotaoIcone rotulo={`Baixar o tema ${t.nome}`} onClick={() => baixar(t)}>
                    <Download size={16} />
                  </BotaoIcone>
                  <BotaoIcone rotulo={`Apagar o tema ${t.nome}`} onClick={() => setParaApagar(t)}>
                    <Trash2 size={16} />
                  </BotaoIcone>
                </>
              }
            />
          ))}
        </div>

        {ativo && soNoOutro && (
          <div
            role="status"
            className="mt-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-xl bg-surface-2 px-4 py-3 text-sm text-ink"
          >
            <p className="min-w-0">
              O tema "{ativo.nome}" só tem cores para o modo {soNoOutro}. No {NOME_DO_MODO[modo]}, ficam as cores padrão.
            </p>
            <Botao variante="secundario" tamanho="sm" onClick={() => mudar({ tema: outroModo(modo) })}>
              Usar o modo {soNoOutro}
            </Botao>
          </div>
        )}

        {avisos && (
          <div role="status" className="mt-3 flex items-start gap-2.5 rounded-xl bg-gold-soft px-4 py-3 text-sm text-ink">
            <TriangleAlert size={17} className="mt-0.5 shrink-0 text-gold" />
            <div className="min-w-0 flex-1">
              <p className="font-semibold">O tema "{avisos.nome}" foi importado com avisos:</p>
              <ul className="mt-1 list-disc space-y-0.5 pl-4 text-ink-2">
                {avisos.itens.map((a) => (
                  <li key={a}>{a}</li>
                ))}
              </ul>
            </div>
            <BotaoIcone rotulo="Fechar avisos" onClick={() => setAvisos(null)} className="-my-1.5 -mr-2">
              <X size={16} />
            </BotaoIcone>
          </div>
        )}

        <div className="mt-3 flex flex-wrap gap-2">
          <Botao variante="secundario" tamanho="sm" onClick={() => entrada.current?.click()}>
            <FileUp size={15} /> Importar tema
          </Botao>
          <Botao variante="fantasma" tamanho="sm" onClick={() => baixar(modeloDeTema(prefs.acento, prefs.fonte))}>
            <Download size={15} /> Baixar modelo
          </Botao>
          <input
            ref={entrada}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(e) => {
              importar(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </div>
        <details className="mt-1 text-sm text-ink-2">
          <summary className="cursor-pointer py-2.5 font-medium text-accent-text select-none">Como criar um tema</summary>
          <div className="mt-1 space-y-3">
            <p>
              Baixe o modelo, troque as cores e importe de volta. O arquivo é um JSON com <code>nome</code>, e{" "}
              <code>claro</code> e/ou <code>escuro</code>. <code>autor</code> e <code>fonte</code> são opcionais. Cores
              em hex, como <code>#1a1a1a</code>. Cor que faltar fica como no padrão.
            </p>
            <dl className="grid gap-x-6 gap-y-1 @lg:grid-cols-2">
              {CORES.map((c) => (
                <div key={c.chave} className="flex justify-between gap-3">
                  <dt>
                    <code>{c.chave}</code>
                  </dt>
                  <dd className="text-ink-3">{c.nome}</dd>
                </div>
              ))}
            </dl>
            <p>
              Fontes aceitas: {FONTES.map((f, i) => (
                <span key={f.id}>
                  <code>{f.id}</code> ({f.nome}){i < FONTES.length - 1 ? ", " : "."}
                </span>
              ))}
            </p>
          </div>
        </details>
      </Linha>

      <Confirmar
        aberto={!!paraApagar}
        titulo="Apagar este tema?"
        texto={paraApagar ? `O tema "${paraApagar.nome}" sai da lista. Para usar de novo, importe o arquivo outra vez.` : undefined}
        aoConfirmar={apagar}
        aoCancelar={() => setParaApagar(null)}
      />
    </>
  );
}
