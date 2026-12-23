import { useEffect, useRef } from "react";

const INTERVALO_MS = 3_000;
const PARADO_MS = 60_000;

/**
 * Chama `conferir` quando a pessoa volta: a janela ganha foco, reaparece ou recebe o primeiro
 * movimento depois de um minuto parada (caso de quem estava usando outro PC).
 */
export function useAoVoltar(conferir: () => void, ligado = true) {
  const conferirRef = useRef(conferir);
  useEffect(() => {
    conferirRef.current = conferir;
  });

  useEffect(() => {
    if (!ligado) return;
    let ultima = Date.now();
    let mexeu = Date.now();
    let espera: ReturnType<typeof setTimeout> | undefined;
    const aoVoltar = () => {
      if (document.visibilityState === "hidden") return;
      clearTimeout(espera);
      espera = setTimeout(
        () => {
          ultima = Date.now();
          conferirRef.current();
        },
        Math.max(0, ultima + INTERVALO_MS - Date.now()),
      );
    };
    const aoMexer = () => {
      const agora = Date.now();
      const parado = agora - mexeu > PARADO_MS;
      mexeu = agora;
      if (parado) aoVoltar();
    };
    const gestos = ["pointermove", "pointerdown", "keydown"] as const;
    window.addEventListener("focus", aoVoltar);
    document.addEventListener("visibilitychange", aoVoltar);
    gestos.forEach((gesto) => window.addEventListener(gesto, aoMexer, { passive: true }));
    return () => {
      clearTimeout(espera);
      window.removeEventListener("focus", aoVoltar);
      document.removeEventListener("visibilitychange", aoVoltar);
      gestos.forEach((gesto) => window.removeEventListener(gesto, aoMexer));
    };
  }, [ligado]);
}
