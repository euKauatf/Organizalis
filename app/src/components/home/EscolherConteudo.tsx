import { useState } from "react";
import type { LucideIcon } from "lucide-react";
import {
  ArrowLeft,
  CalendarDays,
  Heading1,
  Heading2,
  Image as IconeImagem,
  Languages,
  ListChecks,
  NotebookPen,
  Pilcrow,
  Quote,
  Receipt,
} from "lucide-react";
import { Esqueleto, Modal, Abas } from "../ui";
import { api } from "../../lib/api";
import { ESTUDOS_ATIVO } from "../../lib/areas";
import { useCarregar } from "../../lib/hooks";
import type { Conteudo, EstiloTexto, TipoCaixa } from "../../lib/layout";
import type { ArquivoResumo } from "../../lib/types";
import { FormBotao } from "./FormBotao";
import { FormImagem } from "./FormImagem";

const TEXTOS: { estilo: EstiloTexto; nome: string; descricao: string; icone: LucideIcon }[] = [
  { estilo: "titulo", nome: "Título", descricao: "Um título grande para separar partes da tela.", icone: Heading1 },
  { estilo: "subtitulo", nome: "Subtítulo", descricao: "Um título menor.", icone: Heading2 },
  { estilo: "paragrafo", nome: "Texto", descricao: "Um parágrafo livre, escrito direto no bloco.", icone: Pilcrow },
];

const PAINEIS: { tipo: TipoCaixa; nome: string; descricao: string; icone: LucideIcon }[] = [
  { tipo: "hoje", nome: "Hoje", descricao: "Compromissos do dia e um campo para adicionar outros.", icone: ListChecks },
  { tipo: "semana", nome: "Próximos 7 dias", descricao: "O que vem pela frente na semana.", icone: CalendarDays },
  { tipo: "financas", nome: "Finanças do mês", descricao: "Quanto dá para gastar, o ritmo do mês e o que falta pagar.", icone: Receipt },
  { tipo: "anotacoes", nome: "Anotações", descricao: "Os itens fixados e as últimas que você editou.", icone: NotebookPen },
  ...(ESTUDOS_ATIVO
    ? [{ tipo: "alemao" as const, nome: "Alemão", descricao: "Quantas palavras pedem revisão.", icone: Languages }]
    : []),
  { tipo: "verso", nome: "Verso", descricao: "Um versículo com imagem.", icone: Quote },
];

type Aba = "painel" | "nota" | "botao";
const ABAS: { id: Aba; rotulo: string }[] = [
  { id: "painel", rotulo: "Blocos" },
  { id: "nota", rotulo: "Nota" },
  { id: "botao", rotulo: "Botão" },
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

  const [pedindoImagem, setPedindoImagem] = useState(false);

  return (
    <Modal aberto titulo="Escolher o que colocar aqui" aoFechar={aoFechar} largura="max-w-lg">
      <div className="mb-4">
        <Abas rotulo="Tipo de conteúdo" cheia abas={ABAS} atual={aba} aoMudar={setAba} />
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

            <FormImagem acao="Adicionar" aoConcluir={(imagem) => aoEscolher({ tipo: "imagem", imagem })} />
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
                  descricao="Uma foto sua ou um link."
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

      {aba === "botao" && <FormBotao acao="Adicionar" aoConcluir={(atalho) => aoEscolher({ tipo: "atalho", atalho })} />}
    </Modal>
  );
}
