import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { gravar, ler } from "../../lib/armazenamento";
import { useToast } from "../ui/Toast";
import { mensagemDeErro } from "../../lib/api";
import { useAtalhoNotas } from "../../lib/hooks";
import { ATALHO_NOTAS_PADRAO, combina, paraAcelerador } from "../../lib/atalhos";
import { ProtecaoNotas } from "./ProtecaoNotas";
import { BotaoNotas } from "./BotaoNotas";
import { alternarNotaSolta, definirAtalhoGlobal, ouvirAtalhoGlobal } from "./desktop";
import { CHAVE_NOTAS, NOTAS_PADRAO, garantirNota } from "./notas";
import { useNotasRapidas } from "./useNotasRapidas";

const JanelaNotas = lazy(() => import("./JanelaNotas").then((m) => ({ default: m.JanelaNotas })));

export function NotasRapidas({ flutuante }: { flutuante: boolean }) {
  const { estado, setEstado, alternar, desktop } = useNotasRapidas();
  const toast = useToast();
  const [tentativa, setTentativa] = useState(0);

  const { atalho } = useAtalhoNotas();
  const acelerador = paraAcelerador(atalho);
  const registrado = useRef(paraAcelerador(ATALHO_NOTAS_PADRAO));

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
    if (!desktop || registrado.current === acelerador) return;
    registrado.current = acelerador;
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
      {flutuante && (!estado.aberta || desktop) && (
        <BotaoNotas className="anim-pop fixed right-4 bottom-4 z-40 grid h-12 w-12 place-items-center rounded-full bg-accent text-accent-ink shadow-soft transition-transform hover:scale-105 active:scale-95 md:right-6 md:bottom-6" />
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
