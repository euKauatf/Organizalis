import { useCallback, useEffect, useRef } from "react";

const INSISTIR_MS = 20_000;

export function useGravacaoAdiada<T>(gravar: (valor: T, aoSair: boolean) => Promise<void>, espera = 700) {
  const gravarRef = useRef(gravar);
  const pendente = useRef<{ valor: T; timer?: ReturnType<typeof setTimeout> } | null>(null);
  const ultimaMudanca = useRef(0);
  const versao = useRef(0);

  const enviar = useCallback((valor: T, aoSair: boolean) => {
    const minha = ++versao.current;
    return gravarRef.current(valor, aoSair).catch(() => {
      if (minha === versao.current && !pendente.current) pendente.current = { valor };
    });
  }, []);

  useEffect(() => {
    gravarRef.current = gravar;
  });

  const gravarJa = useCallback(
    async (aoSair = false) => {
      const atual = pendente.current;
      if (!atual) return;
      clearTimeout(atual.timer);
      pendente.current = null;
      await enviar(atual.valor, aoSair);
    },
    [enviar],
  );

  useEffect(() => {
    const aoFechar = () => gravarJa(true);
    const aoEsconder = () => document.visibilityState === "hidden" && gravarJa(true);
    window.addEventListener("pagehide", aoFechar);
    document.addEventListener("visibilitychange", aoEsconder);
    return () => {
      window.removeEventListener("pagehide", aoFechar);
      document.removeEventListener("visibilitychange", aoEsconder);
      gravarJa(false);
    };
  }, [gravarJa]);

  useEffect(() => {
    const insistir = () => {
      if (pendente.current && !pendente.current.timer) gravarJa();
    };
    const relogio = setInterval(insistir, INSISTIR_MS);
    window.addEventListener("online", insistir);
    return () => {
      clearInterval(relogio);
      window.removeEventListener("online", insistir);
    };
  }, [gravarJa]);

  const agendar = (valor: T) => {
    const comecouAgora = !pendente.current && Date.now() - ultimaMudanca.current > espera;
    ultimaMudanca.current = Date.now();
    if (comecouAgora) {
      enviar(valor, false);
      return;
    }
    if (pendente.current) clearTimeout(pendente.current.timer);
    const timer = setTimeout(() => {
      pendente.current = null;
      enviar(valor, false);
    }, espera);
    pendente.current = { valor, timer };
  };

  return { agendar, gravarJa, pendente: () => pendente.current !== null };
}
