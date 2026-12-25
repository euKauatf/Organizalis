import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import type { DependencyList } from "react";
import { mensagemDeErro, relerEntreGravacoes } from "./api";
import { useAoVoltar } from "./aoVoltar";
import { useSalvo } from "./armazenamento";
import { mesmoDia } from "./format";
import { atalhoNotas, PREFS_CHAVE, PREFS_PADRAO, sistemaEscuro, type Prefs } from "./prefs";
import { textoAtalho, type Atalho } from "./atalhos";
import type { Modo } from "./temas";

const INSISTIR_POR_MS = 30_000;
const INTERVALO_MS = 3_000;
let redeVoltouEm = -Infinity;
window.addEventListener("online", () => {
  redeVoltouEm = Date.now();
});

interface OpcoesCarregar {
  /** Relê em silêncio quando a pessoa volta à janela, para mostrar o que mudou em outro PC. */
  aoVoltar?: boolean;
}

export function useCarregar<T>(
  carregar: () => Promise<T>,
  deps: DependencyList,
  inicial: T,
  { aoVoltar = false }: OpcoesCarregar = {},
) {
  const [dados, setDados] = useState<T>(inicial);
  const [carregando, setCarregando] = useState(true);
  const [pronto, setPronto] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [depsAtuais, setDepsAtuais] = useState(deps);
  if (deps.length !== depsAtuais.length || deps.some((d, i) => !Object.is(d, depsAtuais[i]))) {
    setDepsAtuais(deps);
    setCarregando(true);
    setPronto(false);
    setErro(null);
  }
  const fnRef = useRef(carregar);
  useLayoutEffect(() => {
    fnRef.current = carregar;
  });
  const pedido = useRef(0);

  const buscar = useCallback(async () => {
    const meu = ++pedido.current;
    try {
      const d = await fnRef.current();
      if (meu === pedido.current) {
        setDados(d);
        setPronto(true);
        setErro(null);
      }
    } catch (e) {
      if (meu === pedido.current) setErro(mensagemDeErro(e));
    } finally {
      if (meu === pedido.current) setCarregando(false);
    }
  }, []);

  const recarregar = useCallback(() => {
    setErro(null);
    return buscar();
  }, [buscar]);

  useEffect(() => {
    buscar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  useEffect(() => {
    if (!erro) return;
    let tentando = false;
    const tentar = async () => {
      if (tentando) return;
      tentando = true;
      await buscar();
      tentando = false;
    };
    const relogio = setInterval(() => {
      if (Date.now() - redeVoltouEm < INSISTIR_POR_MS) tentar();
    }, INTERVALO_MS);
    window.addEventListener("online", tentar);
    return () => {
      clearInterval(relogio);
      window.removeEventListener("online", tentar);
    };
  }, [erro, buscar]);

  useAoVoltar(async () => {
    if (!pronto) {
      if (erro) await buscar();
      return;
    }
    const meu = pedido.current;
    const lido = await relerEntreGravacoes(() => fnRef.current()).catch(() => null);
    if (!lido || meu !== pedido.current) return;
    setDados((antes) => (JSON.stringify(antes) === JSON.stringify(lido.dados) ? antes : lido.dados));
    setErro(null);
  }, aoVoltar);

  return { dados, setDados, carregando, pronto, erro, recarregar };
}

export function useAgora(): Date {
  const [agora, setAgora] = useState(() => new Date());
  useEffect(() => {
    const conferir = () =>
      setAgora((antes) => {
        const novo = new Date();
        return mesmoDia(novo, antes) && novo.getHours() === antes.getHours() ? antes : novo;
      });
    const relogio = setInterval(conferir, 60_000);
    window.addEventListener("focus", conferir);
    return () => {
      clearInterval(relogio);
      window.removeEventListener("focus", conferir);
    };
  }, []);
  return agora;
}

function ouvirEsquema(avisar: () => void) {
  const consulta = window.matchMedia("(prefers-color-scheme: dark)");
  consulta.addEventListener("change", avisar);
  return () => consulta.removeEventListener("change", avisar);
}

export function useSistemaEscuro(): boolean {
  return useSyncExternalStore(ouvirEsquema, sistemaEscuro);
}

const TELA_APERTADA = "(max-width: 1023px), (max-height: 500px)";

function ouvirAperto(avisar: () => void) {
  const consulta = window.matchMedia(TELA_APERTADA);
  consulta.addEventListener("change", avisar);
  return () => consulta.removeEventListener("change", avisar);
}

export function useTelaApertada(): boolean {
  return useSyncExternalStore(ouvirAperto, () => window.matchMedia(TELA_APERTADA).matches);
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
