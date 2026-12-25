import { PanelLeft, PanelTop } from "lucide-react";
import { useSalvo } from "../../lib/armazenamento";
import {
  ORIENTACAO_VERSO_CHAVE,
  VERSO_CHAVE,
  VERSO_PADRAO,
  type OrientacaoVerso,
  type Verso as TVerso,
} from "../../lib/verso";
import { FotoVerso } from "./FotoVerso";

export function Verso() {
  const [verso] = useSalvo<TVerso>(VERSO_CHAVE, VERSO_PADRAO);
  const [orientacao, setOrientacao] = useSalvo<OrientacaoVerso>(ORIENTACAO_VERSO_CHAVE, "vertical");
  const horizontal = orientacao === "horizontal";
  const proxima = horizontal ? "vertical" : "horizontal";

  return (
    <figure
      className={`flex flex-[1_0_auto] overflow-hidden rounded-2xl bg-leaf text-leaf-ink ${horizontal ? "flex-row" : "flex-col"}`}
    >
      <div className={`relative shrink-0 ${horizontal ? "min-h-44 w-[42%]" : "aspect-[16/9] max-h-72 w-full"}`}>
        <FotoVerso
          key={verso.imagem}
          src={verso.imagem}
          alt={`Imagem do verso ${verso.referencia}`}
          className="absolute inset-0 h-full w-full object-cover"
        />
      </div>
      <div className="flex min-w-0 flex-1 flex-col justify-center gap-3 p-5 sm:p-6">
        <blockquote className="font-display whitespace-pre-line text-base leading-relaxed sm:text-lg">
          {verso.texto}
        </blockquote>
        <figcaption className="flex items-center justify-between gap-2 text-sm">
          <span className="opacity-70">{verso.referencia}</span>
          <button
            type="button"
            onClick={() => setOrientacao(proxima)}
            aria-label={`Mudar o verso para layout ${proxima}`}
            title={`Layout ${proxima}`}
            className="-my-2 -mr-2 md:mr-2 grid h-11 w-11 shrink-0 place-items-center rounded-lg opacity-70 transition-opacity hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-current! mouse:h-9 mouse:w-9"
          >
            {horizontal ? <PanelTop size={16} /> : <PanelLeft size={16} />}
          </button>
        </figcaption>
      </div>
    </figure>
  );
}
