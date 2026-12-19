import { useState } from "react";
import type { LucideIcon } from "lucide-react";
import {
  ArrowLeft,
  CalendarDays,
  ChevronDown,
  Heading1,
  Heading2,
  Image as IconeImagem,
  Languages,
  ListChecks,
  Pilcrow,
  Quote,
  Receipt,
  Upload,
} from "lucide-react";
import { Botao, Esqueleto, Modal } from "../ui";
import { api, mensagemDeErro } from "../../lib/api";
import { useCarregar } from "../../lib/hooks";
import { comprimirImagem } from "../../lib/imagem";
import {
  DESTINOS,
  ICONES_ATALHO,
  TONS_ATALHO,
  type AjusteImagem,
  type Conteudo,
  type EstiloTexto,
  type IconeAtalho,
  type TipoCaixa,
  type TomAtalho,
} from "../../lib/layout";
import type { ArquivoResumo } from "../../lib/types";
import { BlocoAtalho } from "./Blocos";
import { ICONES, TONS } from "./iconesAtalho";

const TEXTOS: { estilo: EstiloTexto; nome: string; descricao: string; icone: LucideIcon }[] = [
  { estilo: "titulo", nome: "Título", descricao: "Um título grande para separar partes da tela.", icone: Heading1 },
  { estilo: "subtitulo", nome: "Subtítulo", descricao: "Um título menor.", icone: Heading2 },
  { estilo: "paragrafo", nome: "Texto", descricao: "Um parágrafo livre, escrito direto no bloco.", icone: Pilcrow },
];

const PAINEIS: { tipo: TipoCaixa; nome: string; descricao: string; icone: LucideIcon }[] = [
  { tipo: "hoje", nome: "Hoje", descricao: "Tarefas do dia e um campo rápido para anotar.", icone: ListChecks },
  { tipo: "semana", nome: "Próximos 7 dias", descricao: "O que vem pela frente na semana.", icone: CalendarDays },
  { tipo: "financas", nome: "Finanças do mês", descricao: "Saldo, gastos e contas em aberto.", icone: Receipt },
  { tipo: "alemao", nome: "Alemão", descricao: "Quantas palavras pedem revisão.", icone: Languages },
  { tipo: "verso", nome: "Verso", descricao: "Um versículo com imagem.", icone: Quote },
];

const AJUSTES: { id: AjusteImagem; nome: string }[] = [
  { id: "cobrir", nome: "Preencher o bloco" },
  { id: "conter", nome: "Mostrar inteira" },
];

type Aba = "painel" | "nota" | "botao";
const ABAS: { id: Aba; nome: string }[] = [
  { id: "painel", nome: "Blocos" },
  { id: "nota", nome: "Nota" },
  { id: "botao", nome: "Botão" },
];

function CartaoOpcao({
  icone: Icone,
  nome,
  descricao,
  aoClicar,
}: {
  icone: LucideIcon;
  nome: string;
  descricao: string;
  aoClicar: () => void;
}) {
  return (
    <button
      type="button"
      onClick={aoClicar}
      className="flex items-start gap-3 rounded-xl border border-line p-3 text-left transition-colors hover:border-accent hover:bg-surface-2"
    >
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-accent-soft text-accent-text">
        <Icone size={16} />
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-semibold text-ink">{nome}</span>
        <span className="block text-xs leading-snug text-ink-3">{descricao}</span>
      </span>
    </button>
  );
}

export function EscolherConteudo({
  aoFechar,
  aoEscolher,
}: {
  aoFechar: () => void;
  aoEscolher: (conteudo: Conteudo) => void;
}) {
  const [aba, setAba] = useState<Aba>("painel");
  const arquivos = useCarregar(() => api<ArquivoResumo[]>("/api/arquivos"), [], [] as ArquivoResumo[]);

  const [para, setPara] = useState(DESTINOS[0].para);
  const [texto, setTexto] = useState("");
  const [icone, setIcone] = useState<IconeAtalho>(DESTINOS[0].icone);
  const [tom, setTom] = useState<TomAtalho>("accent");
  const destino = DESTINOS.find((d) => d.para === para) ?? DESTINOS[0];
  const rotulo = texto.trim() || destino.nome;

  const [pedindoImagem, setPedindoImagem] = useState(false);
  const [foto, setFoto] = useState<string | null>(null);
  const [link, setLink] = useState("");
  const [ajuste, setAjuste] = useState<AjusteImagem>("cobrir");
  const [lendo, setLendo] = useState(false);
  const [erroImagem, setErroImagem] = useState<string | null>(null);
  const linkValido = link.trim().startsWith("https://");
  const src = foto ?? (linkValido ? link.trim() : null);

  const enviarFoto = async (arquivo: File | undefined) => {
    if (!arquivo) return;
    setErroImagem(null);
    setLendo(true);
    try {
      setFoto(await comprimirImagem(arquivo, 800));
      setLink("");
    } catch (e) {
      setErroImagem(mensagemDeErro(e));
    } finally {
      setLendo(false);
    }
  };

  return (
    <Modal aberto titulo="Escolher o que colocar aqui" aoFechar={aoFechar} largura="max-w-lg">
      <div role="tablist" className="mb-4 grid grid-cols-3 gap-1 rounded-xl bg-surface-2 p-1">
        {ABAS.map((a) => (
          <button
            key={a.id}
            type="button"
            role="tab"
            aria-selected={aba === a.id}
            onClick={() => setAba(a.id)}
            className={`rounded-lg py-1.5 text-sm font-semibold transition-colors ${
              aba === a.id ? "bg-surface text-ink shadow-sm" : "text-ink-2 hover:text-ink"
            }`}
          >
            {a.nome}
          </button>
        ))}
      </div>

      {aba === "painel" &&
        (pedindoImagem ? (
          <div className="space-y-3">
            <button
              type="button"
              onClick={() => setPedindoImagem(false)}
              className="flex items-center gap-1.5 text-sm font-semibold text-ink-2 hover:text-ink"
            >
              <ArrowLeft size={15} /> Voltar
            </button>

            <label className="flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-line p-5 text-center text-ink-3 transition-colors hover:border-accent hover:text-accent-text">
              <Upload size={20} />
              <span className="text-sm font-semibold text-ink">
                {lendo ? "Preparando a foto…" : foto ? "Trocar a foto" : "Enviar uma foto"}
              </span>
              <span className="text-xs">A foto é reduzida e guardada neste navegador.</span>
              <input
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={(e) => enviarFoto(e.target.files?.[0])}
              />
            </label>

            <input
              className="field !py-2 text-sm"
              value={link}
              onChange={(e) => {
                setLink(e.target.value);
                setFoto(null);
              }}
              placeholder="Ou cole o link de uma imagem (https://…)"
              aria-label="Link da imagem"
            />
            {link.trim() && !linkValido && <p className="text-xs text-bad">O link precisa começar com https://</p>}
            {erroImagem && <p className="text-xs text-bad">{erroImagem}</p>}

            {src && (
              <>
                <div role="radiogroup" aria-label="Como a imagem ocupa o bloco" className="grid grid-cols-2 gap-1 rounded-xl bg-surface-2 p-1">
                  {AJUSTES.map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      role="radio"
                      aria-checked={ajuste === a.id}
                      onClick={() => setAjuste(a.id)}
                      className={`rounded-lg py-1.5 text-sm font-semibold transition-colors ${
                        ajuste === a.id ? "bg-surface text-ink shadow-sm" : "text-ink-2 hover:text-ink"
                      }`}
                    >
                      {a.nome}
                    </button>
                  ))}
                </div>
                <div className="h-36 overflow-hidden rounded-xl bg-surface-2">
                  <img
                    src={src}
                    alt="Prévia da imagem"
                    className={`h-full w-full ${ajuste === "cobrir" ? "object-cover" : "object-contain"}`}
                  />
                </div>
              </>
            )}

            <div className="flex justify-end">
              <Botao
                tamanho="sm"
                disabled={!src || lendo}
                onClick={() => src && aoEscolher({ tipo: "imagem", imagem: { src, ajuste } })}
              >
                Adicionar
              </Botao>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <section>
              <p className="mb-2 text-xs font-semibold text-ink-3">Básicos</p>
              <div className="grid gap-2 sm:grid-cols-2">
                {TEXTOS.map((t) => (
                  <CartaoOpcao
                    key={t.estilo}
                    icone={t.icone}
                    nome={t.nome}
                    descricao={t.descricao}
                    aoClicar={() => aoEscolher({ tipo: "texto", texto: { conteudo: "", estilo: t.estilo } })}
                  />
                ))}
                <CartaoOpcao
                  icone={IconeImagem}
                  nome="Imagem"
                  descricao="Uma foto do computador ou um link."
                  aoClicar={() => setPedindoImagem(true)}
                />
              </div>
            </section>
            <section>
              <p className="mb-2 text-xs font-semibold text-ink-3">Do app</p>
              <div className="grid gap-2 sm:grid-cols-2">
                {PAINEIS.map((p) => (
                  <CartaoOpcao
                    key={p.tipo}
                    icone={p.icone}
                    nome={p.nome}
                    descricao={p.descricao}
                    aoClicar={() => aoEscolher({ tipo: p.tipo })}
                  />
                ))}
              </div>
            </section>
          </div>
        ))}

      {aba === "nota" &&
        (arquivos.carregando ? (
          <div className="space-y-2">
            <Esqueleto className="h-10" />
            <Esqueleto className="h-10" />
          </div>
        ) : arquivos.erro ? (
          <p className="text-sm text-bad">{arquivos.erro}</p>
        ) : arquivos.dados.length === 0 ? (
          <p className="text-sm text-ink-3">Você ainda não tem notas. Crie uma em Anotações.</p>
        ) : (
          <>
            <p className="mb-2 text-xs text-ink-3">O bloco mostra o começo da nota e abre ela ao clicar.</p>
            <div className="grid max-h-72 gap-2 overflow-y-auto sm:grid-cols-2">
              {arquivos.dados.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => aoEscolher({ tipo: "nota", nota: a.id })}
                  className="flex items-center gap-2.5 rounded-xl border border-line px-3 py-2.5 text-left text-sm transition-colors hover:border-accent hover:bg-surface-2"
                >
                  <span aria-hidden>{a.emoji}</span>
                  <span className="truncate font-medium">{a.titulo}</span>
                </button>
              ))}
            </div>
          </>
        ))}

      {aba === "botao" && (
        <div className="space-y-3">
          <div>
            <p className="mb-2 text-xs font-semibold text-ink-3">Para onde o botão leva</p>
            <div role="radiogroup" aria-label="Destino do botão" className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
              {DESTINOS.map((d) => {
                const I = ICONES[d.icone];
                const marcado = para === d.para;
                return (
                  <button
                    key={d.para}
                    type="button"
                    role="radio"
                    aria-checked={marcado}
                    onClick={() => {
                      setPara(d.para);
                      setIcone(d.icone);
                    }}
                    className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 text-left text-sm font-medium transition-colors ${
                      marcado ? "border-accent bg-accent-soft text-accent-text" : "border-line text-ink-2 hover:bg-surface-2"
                    }`}
                  >
                    <I size={15} strokeWidth={1.75} className="shrink-0" />
                    <span className="truncate">{d.nome}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <details className="group rounded-xl border border-line">
            <summary className="flex cursor-pointer list-none items-center justify-between px-3 py-2 text-sm font-semibold text-ink-2 [&::-webkit-details-marker]:hidden">
              Mudar nome, ícone ou cor
              <ChevronDown size={15} className="transition-transform group-open:rotate-180" />
            </summary>
            <div className="space-y-3 border-t border-line p-3">
              <input
                className="field !py-2 text-sm"
                value={texto}
                onChange={(e) => setTexto(e.target.value)}
                placeholder={`Nome (padrão: ${destino.nome})`}
                aria-label="Nome do botão"
              />
              <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
                <div role="radiogroup" aria-label="Ícone do botão" className="grid grid-cols-7 gap-1">
                  {ICONES_ATALHO.map((k) => {
                    const I = ICONES[k];
                    const ativo = icone === k;
                    return (
                      <button
                        key={k}
                        type="button"
                        role="radio"
                        aria-checked={ativo}
                        aria-label={k}
                        onClick={() => setIcone(k)}
                        className={`grid h-7 w-7 place-items-center rounded-md border transition-colors ${
                          ativo ? "border-accent bg-accent-soft text-accent-text" : "border-transparent text-ink-3 hover:bg-surface-2"
                        }`}
                      >
                        <I size={15} strokeWidth={1.75} />
                      </button>
                    );
                  })}
                </div>
                <div role="radiogroup" aria-label="Cor do ícone" className="flex gap-1.5">
                  {TONS_ATALHO.map((t) => (
                    <button
                      key={t}
                      type="button"
                      role="radio"
                      aria-checked={tom === t}
                      aria-label={TONS[t].nome}
                      title={TONS[t].nome}
                      onClick={() => setTom(t)}
                      className={`grid h-6 w-6 place-items-center rounded-full border-2 transition-colors ${
                        tom === t ? "border-ink" : "border-transparent"
                      }`}
                    >
                      <span className={`h-3 w-3 rounded-full bg-current ${TONS[t].texto}`} />
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </details>

          <div className="flex items-center gap-3 rounded-xl bg-surface-2 p-3">
            <div className="pointer-events-none flex h-12 min-w-0 flex-1" aria-hidden>
              <BlocoAtalho atalho={{ rotulo, para, icone, tom }} />
            </div>
            <Botao tamanho="sm" onClick={() => aoEscolher({ tipo: "atalho", atalho: { rotulo, para, icone, tom } })}>
              Adicionar
            </Botao>
          </div>
        </div>
      )}
    </Modal>
  );
}
