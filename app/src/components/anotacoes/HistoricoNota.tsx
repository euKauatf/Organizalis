import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { ArrowLeft, History } from "lucide-react";
import { AvisoErro, Botao, Esqueleto, Modal, RodapeModal, Vazio } from "../ui";
import { esperarGravacoes } from "./caneta";
import { diaDaVersao, horaDe } from "./datas";
import { LeituraDaNota } from "./LeituraDaNota";
import { api } from "../../lib/api";
import { useCarregar } from "../../lib/hooks";
import type { ItemAnotacao, VersaoAnotacao } from "../../lib/types";

const DUAS_COLUNAS = "(min-width: 768px)";
const MOTIVOS: Record<VersaoAnotacao["motivo"], string | null> = {
  comum: null,
  corte: "Antes de um trecho grande sair",
  volta: "Antes de voltar a outra versão",
};

function ouvirLargura(avisar: () => void) {
  const consulta = window.matchMedia(DUAS_COLUNAS);
  consulta.addEventListener("change", avisar);
  return () => consulta.removeEventListener("change", avisar);
}

function tamanhoDe({ palavras }: VersaoAnotacao): string {
  if (palavras === 0) return "Sem palavras";
  return `${palavras.toLocaleString("pt-BR")} ${palavras === 1 ? "palavra" : "palavras"}`;
}

function porDia(versoes: VersaoAnotacao[], agora: Date): { dia: string; versoes: VersaoAnotacao[] }[] {
  const dias: { dia: string; versoes: VersaoAnotacao[] }[] = [];
  for (const versao of versoes) {
    const dia = diaDaVersao(versao.escrita_em, agora);
    const ultimo = dias.at(-1);
    if (ultimo?.dia === dia) ultimo.versoes.push(versao);
    else dias.push({ dia, versoes: [versao] });
  }
  return dias;
}

export function HistoricoNota({
  item,
  agora,
  aoVoltar,
  aoCriar,
  aoFechar,
}: {
  item: ItemAnotacao;
  agora: Date;
  aoVoltar: (conteudo: string) => Promise<boolean>;
  aoCriar: (conteudo: string, quando: string) => Promise<boolean>;
  aoFechar: () => void;
}) {
  const versoes = useCarregar<VersaoAnotacao[]>(
    async () => {
      await esperarGravacoes();
      return api<VersaoAnotacao[]>(`/api/anotacoes/${item.id}/versoes`);
    },
    [item.id],
    [],
  );
  const [escolhida, setEscolhida] = useState<number | null>(null);
  const [ocupado, setOcupado] = useState<"voltar" | "criar" | null>(null);
  const duasColunas = useSyncExternalStore(ouvirLargura, () => window.matchMedia(DUAS_COLUNAS).matches);
  const aberta = versoes.dados.find((v) => v.id === escolhida) ?? (duasColunas ? versoes.dados[0] : undefined);
  const texto = useCarregar<{ id: number; conteudo: string } | null>(
    () => (aberta ? api(`/api/anotacoes/${item.id}/versoes/${aberta.id}`) : Promise.resolve(null)),
    [aberta?.id],
    null,
  );
  const lido = texto.pronto && texto.dados?.id === aberta?.id ? texto.dados : null;
  const corpo = useRef<HTMLDivElement>(null);
  const saiuDe = useRef<number | null>(null);

  useEffect(() => {
    if (duasColunas) return;
    const caixa = corpo.current;
    caixa?.closest("[role=dialog]")?.scrollTo({ top: 0 });
    if (escolhida !== null) caixa?.focus({ preventScroll: true });
    else if (saiuDe.current !== null) caixa?.querySelector<HTMLElement>(`[data-versao="${saiuDe.current}"]`)?.focus();
    saiuDe.current = escolhida;
  }, [escolhida, duasColunas]);

  const executar = async (qual: "voltar" | "criar", acao: () => Promise<boolean>) => {
    setOcupado(qual);
    if (await acao()) aoFechar();
    else setOcupado(null);
  };

  const quando = aberta && `${diaDaVersao(aberta.escrita_em, agora)}, ${horaDe(aberta.escrita_em)}`;

  const lista = (
    <div className="space-y-4 md:h-[58vh] md:overflow-y-auto md:pr-2">
      {porDia(versoes.dados, agora).map(({ dia, versoes: doDia }, i) => (
        <section key={`${dia}-${i}`}>
          <h3 className="mb-1 px-3 text-xs font-semibold text-ink-3">{dia}</h3>
          <ul>
            {doDia.map((versao) => (
              <li key={versao.id}>
                <button
                  type="button"
                  data-versao={versao.id}
                  aria-current={aberta?.id === versao.id ? "true" : undefined}
                  disabled={ocupado !== null}
                  onClick={() => setEscolhida(versao.id)}
                  className="block min-h-11 w-full rounded-lg px-3 py-2 text-left transition-colors hover:bg-surface-2 aria-[current=true]:bg-accent-soft"
                >
                  <span className="flex items-baseline justify-between gap-3">
                    <span className="font-medium text-ink tabular">{horaDe(versao.escrita_em)}</span>
                    <span className="text-xs text-ink-3">{tamanhoDe(versao)}</span>
                  </span>
                  {MOTIVOS[versao.motivo] && <span className="block text-xs text-ink-2">{MOTIVOS[versao.motivo]}</span>}
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );

  const leitura = aberta && (
    <section aria-label={`Versão de ${quando}`} className="min-w-0">
      {!duasColunas && (
        <button
          type="button"
          onClick={() => setEscolhida(null)}
          className="-ml-1 mb-2 inline-flex min-h-11 items-center gap-2 rounded-lg px-1 text-sm font-semibold text-ink"
        >
          <ArrowLeft size={18} />
          {quando}
        </button>
      )}
      <div className="rounded-xl border border-line px-4 py-3 md:h-[58vh] md:overflow-y-auto md:px-6 md:py-5">
        {texto.erro ? (
          <AvisoErro texto={texto.erro} aoTentar={texto.recarregar} />
        ) : lido ? (
          <LeituraDaNota key={lido.id} html={lido.conteudo} rotulo={`Texto da versão de ${quando}`} />
        ) : (
          <div className="space-y-2">
            <Esqueleto className="h-5 w-3/4" />
            <Esqueleto className="h-5" />
            <Esqueleto className="h-5 w-1/2" />
          </div>
        )}
      </div>
    </section>
  );

  return (
    <Modal
      aberto
      aoFechar={aoFechar}
      titulo={item.tipo === "pasta" ? "Histórico do texto da pasta" : "Histórico"}
      largura={versoes.dados.length > 0 ? "max-w-4xl" : "max-w-lg"}
    >
      <div ref={corpo} tabIndex={-1} className="outline-none">
        {versoes.erro ? (
          <AvisoErro texto={versoes.erro} aoTentar={versoes.recarregar} />
        ) : versoes.carregando ? (
          <div className="space-y-2">
            <Esqueleto className="h-11" />
            <Esqueleto className="h-11" />
          </div>
        ) : versoes.dados.length === 0 ? (
          <Vazio
            icone={<History size={32} />}
            titulo="Ainda não há versões antigas."
            texto="Quando você mudar o texto, a versão anterior fica guardada aqui por até 30 dias."
          />
        ) : duasColunas ? (
          <div className="grid grid-cols-[15rem_minmax(0,1fr)] gap-4">
            {lista}
            {leitura}
          </div>
        ) : (
          (leitura ?? (
            <>
              <p className="mb-3 text-sm text-ink-2">Toque numa versão para ler o texto dela. Elas ficam aqui por até 30 dias.</p>
              {lista}
            </>
          ))
        )}
        {aberta && (
          <RodapeModal>
            <Botao
              variante="secundario"
              className="max-sm:flex-1"
              disabled={!lido || ocupado !== null}
              carregando={ocupado === "criar"}
              onClick={() => lido && quando && executar("criar", () => aoCriar(lido.conteudo, quando))}
            >
              Criar uma nota com ela
            </Botao>
            <Botao
              className="max-sm:flex-1"
              disabled={!lido || ocupado !== null}
              carregando={ocupado === "voltar"}
              onClick={() => lido && executar("voltar", () => aoVoltar(lido.conteudo))}
            >
              Voltar a esta versão
            </Botao>
          </RodapeModal>
        )}
      </div>
    </Modal>
  );
}
