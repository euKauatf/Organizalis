import { FileText, Folder, Image as IconeImagem, StickyNote } from "lucide-react";
import { textoPuro } from "../../lib/format";
import { descreverConteudo, resumoDoHtml, type BlocoResumo } from "./resumo";
import { posicaoDaImagem } from "./enquadre";
import { enderecoImagem } from "./extensoes";
import { api } from "../../lib/api";
import { useCarregar } from "../../lib/hooks";
import type { ItemAnotacao } from "../../lib/types";

const MAXIMO_FILHOS = 6;

export function Bloco({ bloco }: { bloco: BlocoResumo }) {
  if (bloco.tipo === "titulo") return <p className="font-semibold text-ink">{bloco.texto}</p>;
  if (bloco.tipo === "imagem")
    return <img src={bloco.src} alt="" className="max-h-28 w-full rounded-lg border border-line object-cover" />;
  if (bloco.tipo === "codigo")
    return (
      <pre className="overflow-hidden rounded-lg bg-surface-2 px-2.5 py-1.5 font-mono text-micro leading-snug text-ink-2">
        {bloco.texto}
      </pre>
    );
  if (bloco.tipo === "formula")
    return (
      <p className="truncate rounded-lg bg-surface-2 px-2.5 py-1 font-mono text-micro text-ink-2">{bloco.texto}</p>
    );
  return <p className="text-ink-2">{bloco.texto}</p>;
}

function Topo({ item, detalhe }: { item: ItemAnotacao; detalhe: string }) {
  const capa = enderecoImagem(item.capa ?? null);
  return (
    <>
      {capa && <img src={capa} alt="" style={posicaoDaImagem(item)} className="h-24 w-full object-cover" />}
      <div className="flex items-center gap-2.5 border-b border-line px-4 py-3" style={{ backgroundColor: item.cor }}>
        <span className="text-xl leading-none">{item.emoji}</span>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-[#1d1b19]">{item.titulo}</p>
          <p className="text-micro text-[#1d1b19]/65">{detalhe}</p>
        </div>
      </div>
    </>
  );
}

export function PreviaArquivo({ item }: { item: ItemAnotacao }) {
  const blocos = resumoDoHtml(item.conteudo);
  return (
    <>
      <Topo item={item} detalhe={descreverConteudo(item.conteudo)} />
      <div className="space-y-2 px-4 py-3 text-sm leading-relaxed">
        {blocos.length > 0 ? (
          blocos.map((bloco, i) => <Bloco key={i} bloco={bloco} />)
        ) : (
          <p className="text-ink-3">Ainda não tem nada escrito.</p>
        )}
      </div>
    </>
  );
}

function IconeFilho({ filho }: { filho: ItemAnotacao }) {
  if (filho.tipo === "imagem") {
    const src = enderecoImagem(filho.conteudo);
    return src ? (
      <img src={src} alt="" style={posicaoDaImagem(filho)} className="h-6 w-6 shrink-0 rounded-md object-cover" />
    ) : (
      <IconeImagem size={15} className="shrink-0 text-ink-3" />
    );
  }
  if (filho.tipo === "texto") return <StickyNote size={15} className="shrink-0 text-ink-3" />;
  return <span className="w-[15px] shrink-0 text-center leading-none">{filho.emoji}</span>;
}

function nomeFilho(filho: ItemAnotacao): string {
  if (filho.tipo === "texto") return textoPuro(filho.conteudo) || "Texto vazio";
  return filho.titulo;
}

export function PreviaPasta({ item }: { item: ItemAnotacao }) {
  const filhos = useCarregar<ItemAnotacao[]>(() => api(`/api/anotacoes?parent_id=${item.id}`), [item.id], []);
  const descricao = resumoDoHtml(item.conteudo, 2);
  const total = item.total_itens ?? filhos.dados.length;
  const pastas = filhos.dados.filter((f) => f.tipo === "pasta").length;
  const arquivos = filhos.dados.filter((f) => f.tipo === "arquivo").length;
  const textos = filhos.dados.filter((f) => f.tipo === "texto").length;
  const imagens = filhos.dados.filter((f) => f.tipo === "imagem").length;
  const partes = [
    pastas && `${pastas} ${pastas === 1 ? "pasta" : "pastas"}`,
    arquivos && `${arquivos} ${arquivos === 1 ? "arquivo" : "arquivos"}`,
    textos && `${textos} ${textos === 1 ? "texto" : "textos"}`,
    imagens && `${imagens} ${imagens === 1 ? "imagem" : "imagens"}`,
  ].filter(Boolean);

  return (
    <>
      <Topo
        item={item}
        detalhe={
          filhos.carregando || filhos.erro
            ? `${total} ${total === 1 ? "item" : "itens"}`
            : partes.join(" · ") || "Pasta vazia"
        }
      />
      <div className="space-y-2 px-4 py-3 text-sm leading-relaxed">
        {descricao.map((bloco, i) => (
          <Bloco key={i} bloco={bloco} />
        ))}
        {filhos.carregando ? (
          <div className="space-y-1.5">
            <div className="h-4 w-3/4 animate-pulse rounded bg-surface-2" />
            <div className="h-4 w-1/2 animate-pulse rounded bg-surface-2" />
          </div>
        ) : filhos.erro ? (
          <p className="text-ink-3">Não consegui carregar o que tem aqui dentro.</p>
        ) : filhos.dados.length === 0 ? (
          descricao.length === 0 && <p className="text-ink-3">Nada aqui dentro ainda.</p>
        ) : (
          <ul className="space-y-1">
            {filhos.dados.slice(0, MAXIMO_FILHOS).map((filho) => (
              <li key={filho.id} className="flex items-center gap-2 text-ink-2">
                <IconeFilho filho={filho} />
                <span className="truncate">{nomeFilho(filho)}</span>
                {filho.tipo === "pasta" && <Folder size={12} className="ml-auto shrink-0 text-ink-3" />}
                {filho.tipo === "arquivo" && <FileText size={12} className="ml-auto shrink-0 text-ink-3" />}
              </li>
            ))}
            {filhos.dados.length > MAXIMO_FILHOS && (
              <li className="pt-0.5 text-xs text-ink-3">e mais {filhos.dados.length - MAXIMO_FILHOS}</li>
            )}
          </ul>
        )}
      </div>
    </>
  );
}
