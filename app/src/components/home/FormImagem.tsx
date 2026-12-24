import { useEffect, useId, useRef, useState } from "react";
import { Upload } from "lucide-react";
import { posicaoDaImagem } from "../anotacoes/enquadre";
import { PontoDaImagem } from "../anotacoes/PontoDaImagem";
import { Botao, RodapeModal, Seletor } from "../ui";
import { mensagemDeErro } from "../../lib/api";
import { guardarFoto, useFoto } from "../../lib/fotos";
import { comprimirImagem } from "../../lib/imagem";
import type { AjusteImagem, ImagemBloco } from "../../lib/layout";

const AJUSTES: { id: AjusteImagem; rotulo: string }[] = [
  { id: "cobrir", rotulo: "Preencher o bloco" },
  { id: "conter", rotulo: "Mostrar inteira" },
];
const CENTRO = { x: 50, y: 50 };

function Previa({
  src,
  ajuste,
  ponto,
  proporcao,
  aoMudarAjuste,
  aoMudarPonto,
}: {
  src: string;
  ajuste: AjusteImagem;
  ponto: typeof CENTRO;
  proporcao?: number | null;
  aoMudarAjuste: (ajuste: AjusteImagem) => void;
  aoMudarPonto: (ponto: typeof CENTRO) => void;
}) {
  const dica = useId();
  const { url, falha } = useFoto(src);
  const quadro = proporcao ?? 16 / 9;
  const cobrir = ajuste === "cobrir";

  return (
    <div className="space-y-3">
      <Seletor rotulo="Como a imagem ocupa o bloco" cheia opcoes={AJUSTES} atual={ajuste} aoMudar={aoMudarAjuste} />
      {falha ? (
        <p className="rounded-xl bg-surface-2 p-4 text-center text-sm text-ink-3">
          {falha === "indisponivel" ? "Não consigo mostrar a foto agora." : "Essa foto não está mais guardada. Escolha outra."}
        </p>
      ) : (
        url && (
          <>
            {cobrir && (
              <>
                <p id={dica} className="text-sm text-ink-2">
                  Marque a parte da imagem que deve aparecer sempre. Arraste o ponto ou use as setas do teclado.
                </p>
                <PontoDaImagem
                  src={url}
                  alt="Imagem escolhida"
                  x={ponto.x}
                  y={ponto.y}
                  descritoPor={dica}
                  aoMudar={(x, y) => aoMudarPonto({ x, y })}
                />
              </>
            )}
            <div className="flex items-center gap-4">
              <div
                className="shrink-0 overflow-hidden rounded-xl border border-line bg-surface-2"
                style={{ aspectRatio: quadro, width: `min(10rem, ${8 * quadro}rem)` }}
              >
                <img
                  src={url}
                  alt=""
                  style={cobrir ? posicaoDaImagem({ enquadre_x: ponto.x, enquadre_y: ponto.y }) : undefined}
                  className={`h-full w-full ${cobrir ? "object-cover" : "object-contain"}`}
                />
              </div>
              <p className="text-sm text-ink-2">{proporcao ? "É assim que ela fica no bloco." : "Exemplo de como ela fica no bloco."}</p>
            </div>
          </>
        )
      )}
    </div>
  );
}

export function FormImagem({
  inicial,
  proporcao,
  acao,
  aoConcluir,
}: {
  inicial?: ImagemBloco;
  proporcao?: number | null;
  acao: string;
  aoConcluir: (imagem: ImagemBloco) => void;
}) {
  const [foto, setFoto] = useState<string | null>(null);
  const [link, setLink] = useState(inicial?.src.startsWith("https://") ? inicial.src : "");
  const [ajuste, setAjuste] = useState<AjusteImagem>(inicial?.ajuste ?? "cobrir");
  const [ponto, setPonto] = useState({ x: inicial?.enquadre_x ?? CENTRO.x, y: inicial?.enquadre_y ?? CENTRO.y });
  const [lendo, setLendo] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const aberto = useRef(true);
  const endereco = link.trim();
  const linkValido = endereco.startsWith("https://");
  const src = foto ?? (endereco ? (linkValido ? endereco : null) : (inicial?.src ?? null));
  const noCentro = ponto.x === CENTRO.x && ponto.y === CENTRO.y;

  useEffect(() => {
    aberto.current = true;
    return () => {
      aberto.current = false;
    };
  }, []);

  const enviar = async (arquivo: File | undefined) => {
    if (!arquivo) return;
    setErro(null);
    setLendo(true);
    try {
      setFoto(await comprimirImagem(arquivo, 1600));
      setLink("");
      setPonto(CENTRO);
    } catch (e) {
      setErro(mensagemDeErro(e));
    } finally {
      setLendo(false);
    }
  };

  const concluir = async () => {
    if (!src) return;
    setGuardando(true);
    const guardada = await guardarFoto(src);
    if (!aberto.current) return;
    setGuardando(false);
    aoConcluir({ src: guardada, ajuste, ...(noCentro ? {} : { enquadre_x: ponto.x, enquadre_y: ponto.y }) });
  };

  const previa = src && (
    <Previa src={src} ajuste={ajuste} ponto={ponto} proporcao={proporcao} aoMudarAjuste={setAjuste} aoMudarPonto={setPonto} />
  );

  return (
    <div className="space-y-3">
      {inicial && previa}
      <label
        className={`flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-line text-center text-ink-3 transition-colors focus-within:border-accent hover:border-accent hover:text-accent-text ${
          src ? "p-3" : "p-5"
        }`}
      >
        <Upload size={20} />
        <span className="text-sm font-semibold text-ink">
          {lendo ? "Preparando a foto…" : src ? "Trocar a foto" : "Enviar uma foto"}
        </span>
        <span className="text-xs">A foto é reduzida e guardada junto com os seus dados.</span>
        <input type="file" accept="image/*" className="sr-only" onChange={(e) => enviar(e.target.files?.[0])} />
      </label>
      <input
        className="field !py-2 text-sm"
        value={link}
        onChange={(e) => {
          setLink(e.target.value);
          setFoto(null);
          setPonto(CENTRO);
        }}
        placeholder="Ou cole o link de uma imagem (https://…)"
        aria-label="Link da imagem"
      />
      {endereco && !linkValido && <p className="text-xs text-bad">O link precisa começar com https://</p>}
      {erro && <p className="text-xs text-bad">{erro}</p>}
      {!inicial && previa}

      <RodapeModal>
        {src && ajuste === "cobrir" && (
          <Botao variante="fantasma" className="mr-auto" disabled={noCentro} onClick={() => setPonto(CENTRO)}>
            Centralizar
          </Botao>
        )}
        <Botao disabled={!src || lendo} carregando={guardando} onClick={concluir}>
          {acao}
        </Botao>
      </RodapeModal>
    </div>
  );
}
