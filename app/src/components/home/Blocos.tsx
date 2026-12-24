import { useState } from "react";
import { Link } from "react-router-dom";
import { Plus } from "lucide-react";
import { posicaoDaImagem } from "../anotacoes/enquadre";
import { useGravacaoAdiada } from "../anotacoes/useGravacaoAdiada";
import { Botao, Esqueleto } from "../ui";
import { api, ApiError } from "../../lib/api";
import { COM_CONTA } from "../../lib/conta";
import { textoPuro } from "../../lib/format";
import { useFoto } from "../../lib/fotos";
import { useCarregar } from "../../lib/hooks";
import type { Atalho, EstiloTexto, ImagemBloco, TextoBloco } from "../../lib/layout";
import type { ItemAnotacao } from "../../lib/types";
import { FalhaAoCarregar } from "./FalhaAoCarregar";
import { ICONES, TONS } from "./iconesAtalho";

export function BlocoVazio({ aoEscolher, compacto = false }: { aoEscolher: () => void; compacto?: boolean }) {
  if (compacto) {
    return (
      <button
        type="button"
        onClick={aoEscolher}
        className="flex min-h-14 flex-1 items-center justify-center gap-2 rounded-xl border-2 border-dashed border-line px-3 text-sm font-semibold text-ink-2 transition-colors hover:border-accent hover:text-accent-text focus-visible:-outline-offset-2!"
      >
        <Plus size={16} className="shrink-0" /> Escolher botão
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={aoEscolher}
      className="flex min-h-[7rem] flex-1 flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-line p-6 text-center text-ink-3 transition-colors hover:border-accent hover:text-accent-text"
    >
      <span className="grid h-11 w-11 place-items-center rounded-full bg-surface-2">
        <Plus size={20} />
      </span>
      <span className="font-semibold text-ink">Escolher o que colocar aqui</span>
      <span className="text-sm">Um bloco do app, texto, imagem, nota ou botão</span>
    </button>
  );
}

const ESTILO_TEXTO: Record<EstiloTexto, { classe: string; vazio: string }> = {
  titulo: { classe: "font-display text-3xl font-bold leading-tight tracking-tight text-ink", vazio: "Título" },
  subtitulo: { classe: "font-display text-xl font-semibold leading-snug text-ink", vazio: "Subtítulo" },
  paragrafo: { classe: "text-corpo leading-relaxed text-ink-2", vazio: "Escreva algo…" },
};

export function BlocoTexto({ texto, aoSalvar }: { texto: TextoBloco; aoSalvar: (t: TextoBloco) => void }) {
  const linhaUnica = texto.estilo !== "paragrafo";
  const estilo = ESTILO_TEXTO[texto.estilo];
  const [valor, setValor] = useState(texto.conteudo);
  const [base, setBase] = useState(texto.conteudo);
  if (base !== texto.conteudo) {
    setBase(texto.conteudo);
    if (valor === base) setValor(texto.conteudo);
  }
  const { agendar, gravarJa } = useGravacaoAdiada<string>(async (conteudo) => {
    if (conteudo !== texto.conteudo) aoSalvar({ ...texto, conteudo });
  });

  return (
    <textarea
      value={valor}
      placeholder={estilo.vazio}
      aria-label={estilo.vazio}
      rows={linhaUnica ? 1 : 3}
      maxLength={5000}
      onChange={(e) => {
        setValor(e.target.value);
        agendar(e.target.value);
      }}
      onBlur={() => gravarJa()}
      onKeyDown={(e) => {
        if (linhaUnica && e.key === "Enter") {
          e.preventDefault();
          e.currentTarget.blur();
        }
      }}
      style={{ outline: "none" }}
      className={`field-sizing-content w-full flex-[1_0_auto] resize-none ${linhaUnica ? "" : "min-h-20"} rounded-lg bg-transparent px-1.5 py-1 transition-colors placeholder:text-ink-3/50 hover:bg-surface-2/60 focus:bg-surface-2/60 ${estilo.classe}`}
    />
  );
}

export function BlocoImagem({ imagem, aoTrocar }: { imagem: ImagemBloco; aoTrocar: () => void }) {
  const { url, falha } = useFoto(imagem.src);
  const [falhou, setFalhou] = useState(false);

  if (falha === "indisponivel") {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-1 rounded-2xl border border-line bg-surface p-6 text-center text-sm text-ink-3">
        <p>Foto indisponível agora.</p>
        <p>{COM_CONTA ? "Ela volta quando houver internet." : "Ela volta sozinha quando o app desktop estiver aberto e conectado."}</p>
      </div>
    );
  }

  if (falhou || falha) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 rounded-2xl border border-line bg-surface p-6 text-center text-sm text-ink-3">
        <p>{falha ? "Essa foto não está mais guardada." : "Não consegui carregar essa imagem."}</p>
        <Botao variante="secundario" tamanho="sm" onClick={aoTrocar}>
          Escolher outra
        </Botao>
      </div>
    );
  }

  return (
    <div className={`flex min-h-0 flex-1 overflow-hidden rounded-2xl ${imagem.ajuste === "conter" ? "bg-surface-2" : ""}`}>
      {url ? (
        <img
          src={url}
          alt=""
          data-enquadre
          style={imagem.ajuste === "cobrir" ? posicaoDaImagem(imagem) : undefined}
          onError={() => setFalhou(true)}
          className={`anim-fade aspect-video w-full md:aspect-auto md:h-full ${imagem.ajuste === "cobrir" ? "object-cover" : "object-contain"}`}
        />
      ) : (
        <Esqueleto className="aspect-video w-full rounded-2xl md:aspect-auto md:h-full" />
      )}
    </div>
  );
}

export function BlocoAtalho({ atalho }: { atalho: Atalho }) {
  const Icone = ICONES[atalho.icone ?? "casa"];
  const tom = TONS[atalho.tom ?? "accent"];
  return (
    <Link
      to={atalho.para}
      className="flex min-h-11 flex-1 items-center gap-2.5 rounded-xl border border-line bg-surface px-3 py-2 shadow-soft transition-colors hover:border-accent/50 focus-visible:-outline-offset-2!"
    >
      <Icone size={18} strokeWidth={1.75} className={`shrink-0 ${tom.texto}`} aria-hidden />
      <span className="min-w-0 truncate text-sm font-semibold text-ink">{atalho.rotulo}</span>
    </Link>
  );
}

interface NotaDoBloco {
  item: ItemAnotacao | null;
  aviso: string;
}

async function abrirNota(id: number): Promise<NotaDoBloco> {
  try {
    return { item: await api<ItemAnotacao>(`/api/anotacoes/${id}`), aviso: "" };
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return { item: null, aviso: e.message };
    throw e;
  }
}

export function BlocoNota({ nota, aoTrocar }: { nota: number; aoTrocar: () => void }) {
  const n = useCarregar<NotaDoBloco>(() => abrirNota(nota), [nota], { item: null, aviso: "" }, { aoVoltar: true });

  if (!n.pronto && n.erro) {
    return <FalhaAoCarregar texto="Não consegui carregar a nota agora." aoTentar={n.recarregar} />;
  }

  if (!n.pronto) {
    return (
      <div className="space-y-2 pt-1">
        <Esqueleto className="h-5 w-2/3" />
        <Esqueleto className="h-4 w-full" />
        <Esqueleto className="h-4 w-5/6" />
      </div>
    );
  }

  const { item, aviso } = n.dados;
  if (!item) {
    return (
      <div className="flex flex-1 flex-col items-start gap-3 text-sm text-ink-3">
        <p>{aviso}</p>
        <Botao variante="secundario" tamanho="sm" onClick={aoTrocar}>
          Escolher outra
        </Botao>
      </div>
    );
  }

  const abre = item.tipo === "arquivo" || item.tipo === "pasta" ? item.id : item.parent_id;
  const destino = abre ? `/anotacao/${abre}` : "/anotacao";
  return (
    <Link
      to={destino}
      className="flex min-h-0 flex-1 flex-col gap-2 rounded-xl p-1 transition-colors hover:bg-surface-2"
    >
      <p className="flex min-w-0 items-center gap-2 font-semibold">
        <span aria-hidden>{item.emoji}</span>
        <span className="truncate">{item.titulo}</span>
      </p>
      <p className="line-clamp-6 text-sm leading-relaxed text-ink-2">
        {textoPuro(item.conteudo) || "Nota sem texto ainda."}
      </p>
      <span className="mt-auto pt-2 text-sm font-semibold text-accent-text">Abrir nota</span>
    </Link>
  );
}
