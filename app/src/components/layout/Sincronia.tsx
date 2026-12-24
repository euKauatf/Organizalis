import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { TriangleAlert } from "lucide-react";
import { Botao, Modal } from "../ui";
import { useToast } from "../ui/Toast";
import { notaMudou } from "../anotacoes/caneta";
import { enviarGuardados, EVENTO_GUARDADO, textosGuardados } from "../anotacoes/guardados";
import { mensagemDeErro } from "../../lib/api";
import { EVENTO_PENDENCIA } from "../../lib/armazenamento";
import { useAoVoltar } from "../../lib/aoVoltar";
import { ajustesPorEnviar, resolverDuvida, sincronizar, useDuvida } from "../../lib/sincronia";

const JUNTAR_MUDANCAS_MS = 1_200;
const ESPERAS_MS = [3_000, 10_000, 30_000, 60_000, 300_000];
const RELER_MS = 60_000;

/** Leva ao banco os ajustes e os textos de nota que ficaram neste aparelho, e traz o que mudou em outros. */
export function Sincronia() {
  const toast = useToast();
  const navigate = useNavigate();
  const conferir = useRef<() => void>(() => {});
  const navegar = useRef(navigate);
  useEffect(() => {
    navegar.current = navigate;
  });

  useEffect(() => {
    let vale = true;
    let falhas = 0;
    let acertouEm = 0;
    let rodando = false;
    let deNovo = false;
    let relogio: ReturnType<typeof setTimeout> | undefined;

    const mandarTextos = async () => {
      if (textosGuardados().length === 0) return;
      const { mandou, copias, recuperadas } = await enviarGuardados();
      if (!vale || mandou === 0) return;
      notaMudou();
      const abrir = (id: number) => ({ rotulo: "Abrir", aoClicar: () => navegar.current(`/anotacao/${id}`) });
      if (copias.length) {
        toast("Um texto guardado neste aparelho virou uma cópia, porque a nota mudou em outro lugar.", "erro", abrir(copias[0]));
      } else if (recuperadas.length) {
        toast("Um texto que não tinha sido enviado estava sem a nota dele. Ele está em “Texto recuperado”.", "erro", abrir(recuperadas[0]));
      }
    };

    const rodar = async () => {
      clearTimeout(relogio);
      if (rodando) {
        deNovo = true;
        return;
      }
      rodando = true;
      deNovo = false;
      const [ajustes] = await Promise.allSettled([sincronizar(), mandarTextos()]);
      rodando = false;
      if (!vale) return;
      const acertou = ajustes.status === "fulfilled" && ajustes.value;
      if (acertou) acertouEm = Date.now();
      if (deNovo) {
        rodar();
        return;
      }
      if (acertou && textosGuardados().length === 0) {
        falhas = 0;
        return;
      }
      clearTimeout(relogio);
      relogio = setTimeout(rodar, ESPERAS_MS[Math.min(falhas++, ESPERAS_MS.length - 1)]);
    };

    const aoMudar = () => {
      if (ajustesPorEnviar() > 0) agendar();
    };
    const agendar = () => {
      clearTimeout(relogio);
      relogio = setTimeout(rodar, JUNTAR_MUDANCAS_MS);
    };
    const jaRode = () => {
      falhas = 0;
      rodar();
    };
    conferir.current = () => {
      if (Date.now() - acertouEm > RELER_MS || ajustesPorEnviar() > 0 || textosGuardados().length > 0) jaRode();
    };

    rodar();
    window.addEventListener(EVENTO_PENDENCIA, aoMudar);
    window.addEventListener(EVENTO_GUARDADO, agendar);
    window.addEventListener("online", jaRode);
    return () => {
      vale = false;
      clearTimeout(relogio);
      window.removeEventListener(EVENTO_PENDENCIA, aoMudar);
      window.removeEventListener(EVENTO_GUARDADO, agendar);
      window.removeEventListener("online", jaRode);
    };
  }, [toast]);

  useAoVoltar(() => conferir.current());

  return <PerguntaDosAjustes />;
}

function PerguntaDosAjustes() {
  const toast = useToast();
  const duvida = useDuvida();
  const [adiada, setAdiada] = useState(false);
  const [usando, setUsando] = useState<"guardados" | "daqui" | null>(null);

  const usar = async (qual: "guardados" | "daqui") => {
    setUsando(qual);
    try {
      const semFoto = await resolverDuvida(qual);
      if (semFoto === 0) toast("Pronto. A cópia dos outros ajustes está nos downloads.");
      else toast(`A cópia dos outros ajustes está nos downloads, mas ${semFoto === 1 ? "uma foto não entrou" : `${semFoto} fotos não entraram`} nela.`, "erro");
    } catch (e) {
      toast(mensagemDeErro(e), "erro");
    } finally {
      setUsando(null);
    }
  };

  return (
    <Modal aberto={duvida !== null && !adiada} aoFechar={() => usando === null && setAdiada(true)} titulo="Quais ajustes usar?">
      {duvida && (
        <>
          <p className="text-sm text-ink-2">
            Os ajustes agora ficam junto dos seus dados e valem em todos os aparelhos. Os deste aqui são diferentes dos que já
            estavam guardados. Se usar os guardados, muda aqui:
          </p>
          <dl className="mt-3 divide-y divide-line border-y border-line">
            {duvida.mudancas.map((m) => (
              <div key={m.rotulo} className="py-2.5">
                <dt className="text-sm font-semibold text-ink">{m.rotulo}</dt>
                <dd className="text-sm break-words text-ink-2">{m.detalhe}</dd>
              </div>
            ))}
          </dl>
          {duvida.avisos.length > 0 && (
            <div className="mt-4 flex items-start gap-2.5 rounded-xl bg-gold-soft px-4 py-3 text-sm text-ink">
              <TriangleAlert size={17} className="mt-0.5 shrink-0 text-gold" />
              <ul className="min-w-0 space-y-1">
                {duvida.avisos.map((a) => (
                  <li key={a}>{a}</li>
                ))}
              </ul>
            </div>
          )}
          <p className="mt-4 text-sm text-ink-3">
            Os que não forem usados são baixados num arquivo antes. Os temas importados dos dois lados continuam.
          </p>
          <div className="mt-5 flex flex-wrap justify-end gap-2">
            <Botao variante="secundario" onClick={() => usar("daqui")} carregando={usando === "daqui"} disabled={usando !== null}>
              Usar os daqui
            </Botao>
            <Botao onClick={() => usar("guardados")} carregando={usando === "guardados"} disabled={usando !== null}>
              Usar os guardados
            </Botao>
          </div>
        </>
      )}
    </Modal>
  );
}
