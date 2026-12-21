import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import type { DependencyList } from "react";
import { mensagemDeErro } from "./api";
import { useSalvo } from "./armazenamento";
import { atalhoNotas, PREFS_CHAVE, PREFS_PADRAO, sistemaEscuro, type Prefs } from "./prefs";
import { textoAtalho, type Atalho } from "./atalhos";
import type { Modo } from "./temas";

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

function ouvirEsquema(avisar: () => void) {
  const consulta = window.matchMedia("(prefers-color-scheme: dark)");
  consulta.addEventListener("change", avisar);
  return () => consulta.removeEventListener("change", avisar);
}

export function useSistemaEscuro(): boolean {
  return useSyncExternalStore(ouvirEsquema, sistemaEscuro);
}

export function useTema() {
  const [prefs, setPrefs] = useSalvo<Prefs>(PREFS_CHAVE, PREFS_PADRAO);
  const escuro = useSistemaEscuro();
  const tema: Modo = prefs.tema === "system" ? (escuro ? "dark" : "light") : prefs.tema === "dark" ? "dark" : "light";
  return {
    tema,
    alternar: () => setPrefs((p) => ({ ...p, tema: tema === "dark" ? "light" : "dark" })),
  };
}

export function useAtalhoNotas(): { atalho: Atalho; texto: string } {
  const [prefs] = useSalvo<Prefs>(PREFS_CHAVE, PREFS_PADRAO);
  const atalho = atalhoNotas(prefs);
  return { atalho, texto: textoAtalho(atalho) };
}
