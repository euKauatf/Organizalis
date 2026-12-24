import { useRef, useState } from "react";
import { Download, FileUp, TriangleAlert } from "lucide-react";
import { Botao, Confirmar, Modal } from "../ui";
import { useToast } from "../ui/Toast";
import {
  aplicarAjustes,
  compararAjustes,
  guardarFotosDoArquivo,
  LIMITE_ARQUIVO_AJUSTES,
  lerArquivoAjustes,
  montarArquivoAjustes,
  type AjustesMontados,
  type ArquivoAjustes,
  type Comparacao,
} from "../../lib/ajustes";
import { mensagemDeErro } from "../../lib/api";
import { rascunhosComTexto } from "../../lib/rascunhos";
import { useSalvo } from "../../lib/armazenamento";
import { COM_CONTA } from "../../lib/conta";
import { isoDia } from "../../lib/format";
import { enviarFotosDaHome } from "../../lib/fotosDaHome";
import { baixarArquivo } from "../../lib/temas";
import { CHAVE_NOTAS, contarComTexto, NOTAS_PADRAO, type EstadoNotas } from "../notas-rapidas/notas";
import { Linha } from "./Pecas";

const DATA = new Intl.DateTimeFormat("pt-BR", { dateStyle: "long", timeStyle: "short" });

const COMO_LER = COM_CONTA
  ? "Confira a internet e tente de novo."
  : "Se o app desktop estiver fechado, abra e tente de novo.";

interface Previa {
  arquivo: ArquivoAjustes;
  comparacao: Comparacao;
}

export function LinhaAjustes() {
  const toast = useToast();
  const [notas] = useSalvo<EstadoNotas>(CHAVE_NOTAS, NOTAS_PADRAO);
  const [comRascunhos, setComRascunhos] = useState(false);
  const [previa, setPrevia] = useState<Previa | null>(null);
  const [exportando, setExportando] = useState(false);
  const [incompleto, setIncompleto] = useState<AjustesMontados | null>(null);
  const entrada = useRef<HTMLInputElement>(null);
  const rascunhos = contarComTexto(notas.notas);
  const nadaMuda = previa?.comparacao.mudancas.length === 0;

  const baixar = ({ texto }: AjustesMontados) => {
    try {
      baixarArquivo(`organizalis-ajustes-${isoDia(new Date())}.json`, texto);
      toast("Ajustes exportados. O arquivo está nos downloads.");
    } catch (e) {
      toast(mensagemDeErro(e), "erro");
    }
  };

  const exportar = async () => {
    setExportando(true);
    try {
      const montados = await montarArquivoAjustes(comRascunhos && rascunhosComTexto().length > 0);
      if (montados.semFoto > 0) setIncompleto(montados);
      else baixar(montados);
    } catch (e) {
      toast(mensagemDeErro(e), "erro");
    } finally {
      setExportando(false);
    }
  };

  const abrir = async (escolhido?: File) => {
    if (!escolhido) return;
    try {
      if (escolhido.size > LIMITE_ARQUIVO_AJUSTES) throw new Error("Esse arquivo é grande demais para ser de ajustes.");
      const arquivo = await lerArquivoAjustes(await escolhido.text());
      const comparacao = compararAjustes(arquivo);
      if (comparacao.mudancas.length === 0 && comparacao.avisos.length === 0) {
        toast("Os ajustes daqui já são iguais aos do arquivo.");
        return;
      }
      setPrevia({ arquivo, comparacao });
    } catch (e) {
      toast(mensagemDeErro(e), "erro");
    }
  };

  const desfazerCom = (desfazer: () => string[]) => {
    try {
      const ficaram = desfazer();
      toast(
        ficaram.length
          ? `Importação desfeita. Continua como você deixou depois: ${ficaram.join(", ")}.`
          : "Importação desfeita.",
      );
    } catch (e) {
      toast(mensagemDeErro(e), "erro", { rotulo: "Tentar de novo", aoClicar: () => desfazerCom(desfazer) });
    }
  };

  const importar = async () => {
    if (!previa) return;
    setPrevia(null);
    try {
      const desfazer = aplicarAjustes(await guardarFotosDoArquivo(previa.arquivo));
      enviarFotosDaHome();
      toast("Ajustes importados.", "sucesso", {
        rotulo: "Desfazer",
        aoClicar: () => desfazerCom(desfazer),
      });
    } catch (e) {
      toast(mensagemDeErro(e), "erro");
    }
  };

  return (
    <>
      <Linha
        rotulo="Ajustes"
        dica="Guarda tema, cores, blocos, verso e fotos num arquivo, para voltar a eles depois ou passar para outra pessoa."
      >
        <div className="flex flex-wrap gap-2">
          <Botao variante="secundario" tamanho="sm" onClick={exportar} carregando={exportando}>
            {!exportando && <Download size={15} />} Exportar
          </Botao>
          <Botao variante="secundario" tamanho="sm" onClick={() => entrada.current?.click()}>
            <FileUp size={15} /> Importar
          </Botao>
          <input
            ref={entrada}
            type="file"
            accept=".json,application/json"
            aria-label="Arquivo de ajustes"
            className="hidden"
            onChange={(e) => {
              abrir(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </div>
        {rascunhos > 0 && (
          <label className="mt-2 flex min-h-9 cursor-pointer items-center gap-2 text-sm text-ink-2">
            <input
              type="checkbox"
              checked={comRascunhos}
              onChange={(e) => setComRascunhos(e.target.checked)}
              className="h-4 w-4 accent-accent"
            />
            Exportar também {rascunhos === 1 ? "o rascunho" : `os ${rascunhos} rascunhos`} das notas rápidas
          </label>
        )}
      </Linha>

      <Modal
        aberto={!!previa}
        aoFechar={() => setPrevia(null)}
        titulo={nadaMuda ? "Nada para importar" : "Importar estes ajustes?"}
      >
        {previa && (
          <>
            <p className="text-sm text-ink-2">
              {previa.arquivo.exportadoEm && `Arquivo de ${DATA.format(previa.arquivo.exportadoEm)}. `}
              {nadaMuda ? "Os ajustes daqui continuam como estão." : "O que muda aqui:"}
            </p>
            {!nadaMuda && (
              <dl className="mt-3 divide-y divide-line border-y border-line">
                {previa.comparacao.mudancas.map((m) => (
                  <div key={m.rotulo} className="py-2.5">
                    <dt className="text-sm font-semibold text-ink">{m.rotulo}</dt>
                    <dd className="text-sm break-words text-ink-2">{m.detalhe}</dd>
                  </div>
                ))}
              </dl>
            )}
            {previa.comparacao.avisos.length > 0 && (
              <div className="mt-4 flex items-start gap-2.5 rounded-xl bg-gold-soft px-4 py-3 text-sm text-ink">
                <TriangleAlert size={17} className="mt-0.5 shrink-0 text-gold" />
                <ul className="min-w-0 space-y-1">
                  {previa.comparacao.avisos.map((a) => (
                    <li key={a}>{a}</li>
                  ))}
                </ul>
              </div>
            )}
            <div className="mt-5 flex justify-end gap-2">
              <Botao variante="secundario" onClick={() => setPrevia(null)}>
                {nadaMuda ? "Fechar" : "Cancelar"}
              </Botao>
              {!nadaMuda && <Botao onClick={importar}>Importar</Botao>}
            </div>
          </>
        )}
      </Modal>

      <Confirmar
        aberto={!!incompleto}
        titulo={incompleto?.semFoto === 1 ? "Exportar sem uma foto?" : "Exportar sem algumas fotos?"}
        texto={
          !incompleto
            ? undefined
            : incompleto.semFoto === 1
              ? `Não consegui ler uma das fotos agora. ${COMO_LER}`
              : `Não consegui ler ${incompleto.semFoto} fotos agora. ${COMO_LER}`
        }
        acao="Exportar assim mesmo"
        aoConfirmar={() => {
          if (incompleto) baixar(incompleto);
          setIncompleto(null);
        }}
        aoCancelar={() => setIncompleto(null)}
      />
    </>
  );
}
