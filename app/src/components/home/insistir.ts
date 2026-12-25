import { useEffect, useState, useSyncExternalStore } from "react";
import { api, ApiError } from "../../lib/api";

const ROTA_LEVE = "/api/agenda/categorias";
const INTERVALO_MS = 4_000;
const INTERVALO_LONGO_MS = 30_000;
const DEPRESSA_POR_MS = 2 * 60_000;

const falhas = new Set<{ tentar: () => void }>();
const ouvintes = new Set<() => void>();
let relogio: ReturnType<typeof setTimeout> | undefined;
let conferindo = false;
let semRespostaDesde: number | null = null;
let respondeuEm = -Infinity;

function anotar(desde: number | null) {
  semRespostaDesde = desde;
  ouvintes.forEach((avisar) => avisar());
}

async function servidorRespondeu(): Promise<boolean> {
  try {
    await api(ROTA_LEVE);
    return true;
  } catch (e) {
    return e instanceof ApiError && e.status !== undefined && e.status < 500;
  }
}

function agendar(minimo = 0) {
  if (relogio !== undefined || conferindo) return;
  const agora = Date.now();
  let espera = Math.max(minimo, respondeuEm + INTERVALO_LONGO_MS - agora);
  if (semRespostaDesde !== null) {
    espera = agora - semRespostaDesde < DEPRESSA_POR_MS ? INTERVALO_MS : INTERVALO_LONGO_MS;
  }
  relogio = setTimeout(conferir, espera);
}

async function conferir() {
  relogio = undefined;
  if (falhas.size === 0) {
    anotar(null);
    return;
  }
  if (document.visibilityState === "hidden") {
    agendar(INTERVALO_MS);
    return;
  }
  conferindo = true;
  const respondeu = await servidorRespondeu();
  conferindo = false;
  if (respondeu) {
    respondeuEm = Date.now();
    anotar(null);
    new Set([...falhas].map((f) => f.tentar)).forEach((tentar) => tentar());
  } else {
    anotar(semRespostaDesde ?? Date.now());
  }
  agendar();
}

export function useInsistir(falhou: boolean, tentar: () => void) {
  useEffect(() => {
    if (!falhou) return;
    const falha = { tentar };
    falhas.add(falha);
    agendar();
    return () => {
      falhas.delete(falha);
    };
  }, [falhou, tentar]);
}

export function useSemResposta(): boolean {
  return useSyncExternalStore(
    (avisar) => {
      ouvintes.add(avisar);
      return () => ouvintes.delete(avisar);
    },
    () => semRespostaDesde !== null,
  );
}

export function useDemorando(esperando: boolean, limite: number): boolean {
  const [passou, setPassou] = useState(false);
  useEffect(() => {
    if (!esperando) return;
    const espera = setTimeout(() => setPassou(true), limite);
    return () => {
      clearTimeout(espera);
      setPassou(false);
    };
  }, [esperando, limite]);
  return esperando && passou;
}
