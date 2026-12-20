import { useEffect, useRef } from "react";

export function useGravacaoAdiada<T>(gravar: (valor: T) => Promise<void>, espera = 700) {
  const gravarRef = useRef(gravar);
  const pendente = useRef<{ valor: T; timer: ReturnType<typeof setTimeout> } | null>(null);

  useEffect(() => {
    gravarRef.current = gravar;
  });

  useEffect(() => {
    return () => {
      const atual = pendente.current;
      if (!atual) return;
      clearTimeout(atual.timer);
      pendente.current = null;
      void gravarRef.current(atual.valor);
    };
  }, []);

  return (valor: T) => {
    if (pendente.current) clearTimeout(pendente.current.timer);
    const timer = setTimeout(() => {
      pendente.current = null;
      void gravarRef.current(valor);
    }, espera);
    pendente.current = { valor, timer };
  };
}
