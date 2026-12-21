import { lazy, Suspense, useEffect, useState } from "react";
import { StickyNote } from "lucide-react";
import { gravar, ler, useSalvo } from "../../lib/armazenamento";
import { useToast } from "../ui/Toast";
import { mensagemDeErro } from "../../lib/api";
import { useAtalhoNotas } from "../../lib/hooks";
import { ATALHO_NOTAS_PADRAO, combina, paraAcelerador } from "../../lib/atalhos";
import { ProtecaoNotas } from "./ProtecaoNotas";
import { abrirNotaSolta, alternarNotaSolta, definirAtalhoGlobal, estaNoDesktop, ouvirAtalhoGlobal } from "./desktop";
import { CHAVE_NOTAS, NOTAS_PADRAO, contarComTexto, garantirNota, type EstadoNotas } from "./notas";

const JanelaNotas = lazy(() => import("./JanelaNotas").then((m) => ({ default: m.JanelaNotas })));

export function NotasRapidas() {
  const [estado, setEstado] = useSalvo<EstadoNotas>(CHAVE_NOTAS, NOTAS_PADRAO);
  const toast = useToast();
  const [tentativa, setTentativa] = useState(0);

  const comTexto = contarComTexto(estado.notas);

  const desktop = estaNoDesktop();
  const { atalho, texto: textoDoAtalho } = useAtalhoNotas();
  const acelerador = paraAcelerador(atalho);

  const alternar = () => {
    if (desktop) {
      setEstado((atual) => garantirNota(atual));
      abrirNotaSolta(estado.fixada).catch((erro) => toast(mensagemDeErro(erro), "erro"));
      return;
    }
    setEstado((atual) => (atual.aberta ? { ...atual, aberta: false } : garantirNota({ ...atual, aberta: true })));
  };

  useEffect(() => {
    if (desktop) return;
    const aoTeclar = (e: KeyboardEvent) => {
      if (combina(e, atalho)) {
        e.preventDefault();
        alternar();
      }
    };
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  });

  useEffect(() => {
    if (!desktop || acelerador === paraAcelerador(ATALHO_NOTAS_PADRAO)) return;
    definirAtalhoGlobal(acelerador).catch((erro) =>
      toast(`O atalho das notas rápidas não funcionou no computador. ${mensagemDeErro(erro)}`, "erro"),
    );
  }, [desktop, acelerador, toast]);

  useEffect(() => {
    if (!desktop) return;
    let cancelado = false;
    let parar: (() => void) | undefined;
    ouvirAtalhoGlobal(() => {
      const atual = ler(CHAVE_NOTAS, NOTAS_PADRAO);
      if (atual.notas.length === 0) gravar(CHAVE_NOTAS, garantirNota(atual));
      alternarNotaSolta(atual.fixada).catch((erro) => toast(mensagemDeErro(erro), "erro"));
    }).then((funcao) => {
      if (cancelado) funcao();
      else parar = funcao;
    });
    return () => {
      cancelado = true;
      parar?.();
    };
  }, [desktop, toast]);

  return (
    <>
      {(!estado.aberta || desktop) && (
        <button
          type="button"
          onClick={alternar}
          aria-label={`Notas rápidas (${textoDoAtalho})`}
          title={`Notas rápidas (${textoDoAtalho})`}
          className="anim-pop fixed bottom-20 right-4 z-40 grid h-12 w-12 place-items-center rounded-full bg-accent text-accent-ink shadow-soft transition-transform hover:scale-105 active:scale-95 md:bottom-[calc(var(--folga-baixo,0px)+1.5rem)] md:right-[calc(var(--folga-direita,0px)+1.5rem)]"
        >
          <StickyNote size={21} />
          {comTexto > 0 && (
            <span className="absolute -right-0.5 -top-0.5 grid h-5 min-w-5 place-items-center rounded-full border-2 border-bg bg-gold px-1 text-[10px] font-bold text-white">
              {comTexto}
            </span>
          )}
        </button>
      )}
      {estado.aberta && !desktop && (
        <ProtecaoNotas
          key={tentativa}
          aoFalhar={() => {
            setEstado((atual) => ({ ...atual, aberta: false }));
            setTentativa((n) => n + 1);
            toast("As notas rápidas deram erro e foram fechadas. O texto delas continua guardado.", "erro");
          }}
        >
          <Suspense fallback={null}>
            <JanelaNotas estado={estado} setEstado={setEstado} aoFechar={alternar} />
          </Suspense>
        </ProtecaoNotas>
      )}
    </>
  );
}
