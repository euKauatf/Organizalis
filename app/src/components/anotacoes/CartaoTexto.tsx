import { useState } from "react";
import { Palette } from "lucide-react";
import { useToast } from "../ui/Toast";
import { AcoesCartao } from "./AcoesCartao";
import { CORES_ANOTACAO } from "./aparencia";
import { acoesComCapa } from "./acoesComCapa";
import { EditorEmbutido } from "./EditorEmbutido";
import { enderecoImagem } from "./extensoes";
import { textoPuro } from "./resumo";
import { useGravacaoAdiada } from "./useGravacaoAdiada";
import type { AcoesItem } from "./acoesItem";
import { api, mensagemDeErro } from "../../lib/api";
import type { ItemAnotacao } from "../../lib/types";

export function CartaoTexto({
  item,
  focar,
  acoes,
  aoMudar,
}: {
  item: ItemAnotacao;
  focar: boolean;
  acoes: AcoesItem;
  aoMudar: (mudanca: Partial<ItemAnotacao>) => void;
}) {
  const toast = useToast();
  const [cor, setCor] = useState(item.cor);
  const capa = enderecoImagem(item.capa ?? null);

  const agendar = useGravacaoAdiada(async (conteudo: string) => {
    const titulo = textoPuro(conteudo).slice(0, 80) || "Texto";
    try {
      await api(`/api/anotacoes/${item.id}`, { method: "PUT", body: { conteudo, titulo } });
      aoMudar({ conteudo, titulo });
    } catch (erro) {
      toast(mensagemDeErro(erro), "erro");
    }
  });

  const trocarCor = async () => {
    const indice = CORES_ANOTACAO.findIndex((c) => c.hex === cor);
    const proxima = CORES_ANOTACAO[(indice + 1) % CORES_ANOTACAO.length].hex;
    const anterior = cor;
    setCor(proxima);
    try {
      await api(`/api/anotacoes/${item.id}`, { method: "PUT", body: { cor: proxima } });
      aoMudar({ cor: proxima });
    } catch (erro) {
      setCor(anterior);
      toast(mensagemDeErro(erro), "erro");
    }
  };

  return (
    <article
      className={`cartao-texto group relative flex h-full flex-col overflow-hidden rounded-2xl border ${capa ? "com-capa" : ""}`}
      style={{ "--cor": cor } as React.CSSProperties}
    >
      {capa && (
        <>
          <img src={capa} alt="" className="absolute inset-0 h-full w-full object-cover" />
          <div aria-hidden="true" className="veu-capa absolute inset-0" />
        </>
      )}
      <div className="relative min-h-0 flex-1 overflow-y-auto px-4 pt-4">
        <EditorEmbutido
          conteudo={item.conteudo ?? ""}
          rotulo="Texto do mural"
          textoVazio="Escreva algo…"
          className="editor-cartao"
          focar={focar}
          aoMudar={agendar}
        />
      </div>
      <div className="relative">
        <AcoesCartao
          rodape
          acoes={[
            { rotulo: "Trocar a cor", icone: <Palette size={15} />, aoClicar: trocarCor },
            ...acoesComCapa(item, acoes),
          ]}
        />
      </div>
    </article>
  );
}
