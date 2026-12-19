import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { DependencyList } from "react";
import { mensagemDeErro } from "./api";
import { useSalvo } from "./armazenamento";
import { PREFS_CHAVE, PREFS_PADRAO, type Prefs } from "./prefs";

export function useCarregar<T>(carregar: () => Promise<T>, deps: DependencyList, inicial: T) {
  const [dados, setDados] = useState<T>(inicial);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const fnRef = useRef(carregar);
  useLayoutEffect(() => {
    fnRef.current = carregar;
  });
  const pedido = useRef(0);

  const recarregar = useCallback(async () => {
    const meu = ++pedido.current;
    setErro(null);
    try {
      const d = await fnRef.current();
      if (meu === pedido.current) setDados(d);
    } catch (e) {
      if (meu === pedido.current) setErro(mensagemDeErro(e));
    } finally {
      if (meu === pedido.current) setCarregando(false);
    }
  }, []);

  useEffect(() => {
    setCarregando(true);
    recarregar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return { dados, setDados, carregando, erro, recarregar };
}

export function useTema() {
  const [prefs, setPrefs] = useSalvo<Prefs>(PREFS_CHAVE, PREFS_PADRAO);
  return {
    tema: prefs.tema,
    alternar: () => setPrefs((p) => ({ ...p, tema: p.tema === "dark" ? "light" : "dark" })),
  };
}
