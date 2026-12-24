import { useEffect, type PointerEvent as EventoPonteiro } from "react";
import { Pin, PinOff, X } from "lucide-react";
import { useSalvo } from "../../lib/armazenamento";
import { aoTrocarDeConta, COM_CONTA, contaAberta } from "../../lib/conta";
import { useAtalhoNotas } from "../../lib/hooks";
import { BotaoCabecalho, PainelNotas } from "./PainelNotas";
import { arrastarEstaJanela, fecharEstaJanela, fixarEstaJanela } from "./desktop";
import { CHAVE_NOTAS, NOTAS_PADRAO, garantirNota, type EstadoNotas } from "./notas";

export function NotaSolta() {
  const [estado, setEstado] = useSalvo<EstadoNotas>(CHAVE_NOTAS, NOTAS_PADRAO);
  const { texto: textoDoAtalho } = useAtalhoNotas();

  useEffect(() => {
    const raiz = document.documentElement;
    raiz.classList.add("janela-solta");
    setEstado((atual) => garantirNota({ ...atual, solta: true, aberta: false }));
    const aoSair = () => setEstado((atual) => ({ ...atual, solta: false }));
    window.addEventListener("pagehide", aoSair);
    return () => {
      raiz.classList.remove("janela-solta");
      window.removeEventListener("pagehide", aoSair);
    };
  }, [setEstado]);

  // A conta desta janela já não é a do app: o texto dela fica guardado e reaparece na volta.
  useEffect(() => {
    if (COM_CONTA && !contaAberta) fecharEstaJanela().catch(() => {});
    return aoTrocarDeConta(() => fecharEstaJanela().catch(() => {}));
  }, []);

  useEffect(() => {
    fixarEstaJanela(estado.fixada).catch(() => {});
  }, [estado.fixada]);

  const arrastar = (e: EventoPonteiro<HTMLDivElement>) => {
    if (e.button !== 0 || (e.target as HTMLElement).closest("button")) return;
    arrastarEstaJanela();
  };

  const fechar = async () => {
    setEstado((atual) => ({ ...atual, solta: false }));
    await fecharEstaJanela();
  };

  return (
    <main className="vidro-solto flex h-screen flex-col overflow-hidden">
      <PainelNotas
        estado={estado}
        setEstado={setEstado}
        cabecalho={{ onPointerDown: arrastar, className: "cursor-default" }}
        acoes={
          <>
            <BotaoCabecalho
              rotulo={estado.fixada ? "Fixada por cima de tudo. Clique para soltar" : "Fixar por cima de tudo"}
              ativo={estado.fixada}
              onClick={() => setEstado((atual) => ({ ...atual, fixada: !atual.fixada }))}
            >
              {estado.fixada ? <Pin size={16} /> : <PinOff size={16} />}
            </BotaoCabecalho>
            <BotaoCabecalho rotulo={`Fechar (${textoDoAtalho})`} onClick={fechar}>
              <X size={17} />
            </BotaoCabecalho>
          </>
        }
      />
    </main>
  );
}
