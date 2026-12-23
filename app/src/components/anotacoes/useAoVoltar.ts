import { useEffect, useRef } from "react";
import { useAoVoltar as useVoltarParaJanela } from "../../lib/aoVoltar";
import { entreJanelas, NOTA_MUDOU } from "./caneta";

/** Confere também quando outra janela deste PC grava uma nota. */
export function useAoVoltar(conferir: () => void) {
  useVoltarParaJanela(conferir);

  const conferirRef = useRef(conferir);
  useEffect(() => {
    conferirRef.current = conferir;
  });

  useEffect(() => {
    const conferirJa = () => conferirRef.current();
    window.addEventListener(NOTA_MUDOU, conferirJa);
    entreJanelas.addEventListener("message", conferirJa);
    return () => {
      window.removeEventListener(NOTA_MUDOU, conferirJa);
      entreJanelas.removeEventListener("message", conferirJa);
    };
  }, []);
}
