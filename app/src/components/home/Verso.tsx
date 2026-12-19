import { PanelLeft, PanelTop } from "lucide-react";
import cantigasImg from "../../assets/cantigas_de_peregrino.jpg";
import { useSalvo } from "../../lib/armazenamento";
import { VERSO_CHAVE, VERSO_PADRAO, type Verso as TVerso } from "../../lib/verso";

type Orientacao = "vertical" | "horizontal";
const ORIENTACAO_CHAVE = "brain-verso-orientacao";

export function Verso() {
  const [verso] = useSalvo<TVerso>(VERSO_CHAVE, VERSO_PADRAO);
  const [orientacao, setOrientacao] = useSalvo<Orientacao>(ORIENTACAO_CHAVE, "vertical");
  const horizontal = orientacao === "horizontal";
  const proxima = horizontal ? "vertical" : "horizontal";

  return (
    <figure
      className={`flex flex-1 overflow-hidden rounded-2xl bg-leaf text-leaf-ink ${horizontal ? "flex-row" : "flex-col"}`}
    >
      <img
        src={verso.imagem || cantigasImg}
        alt={`Imagem do verso ${verso.referencia}`}
        className={
          horizontal
            ? "w-[42%] shrink-0 object-cover"
            : "aspect-[16/9] w-full shrink-0 object-cover"
        }
      />
      <div className="flex min-w-0 flex-1 flex-col justify-center gap-3 p-5 sm:p-6">
        <blockquote className="font-display whitespace-pre-line text-base leading-relaxed sm:text-lg">
          {verso.texto}
        </blockquote>
        <figcaption className="flex items-center justify-between gap-2 text-sm opacity-70">
          <span>{verso.referencia}</span>
          <button
            type="button"
            onClick={() => setOrientacao(proxima)}
            aria-label={`Mudar o verso para layout ${proxima}`}
            title={`Layout ${proxima}`}
            className="grid shrink-0 place-items-center rounded-md p-1 hover:bg-black/5"
          >
            {horizontal ? <PanelTop size={16} /> : <PanelLeft size={16} />}
          </button>
        </figcaption>
      </div>
    </figure>
  );
}
