import { useSyncExternalStore } from "react";
import { NO_SITE } from "./conta";

interface PedidoDeInstalar extends Event {
  prompt: () => Promise<void>;
}

const PROCURAR_MS = 60 * 60_000;

let versaoNova: ServiceWorker | null = null;
let pedido: PedidoDeInstalar | null = null;
let registro: ServiceWorkerRegistration | null = null;
let procurouEm = Date.now();
const ouvintes = new Set<() => void>();

function avisar() {
  ouvintes.forEach((ouvinte) => ouvinte());
}

function ouvir(ouvinte: () => void) {
  ouvintes.add(ouvinte);
  return () => ouvintes.delete(ouvinte);
}

function acompanhar(novo: ServiceWorker | null) {
  if (!novo) return;
  const conferir = () => {
    // Sem controlador, é a primeira instalação, e não uma troca.
    if (novo.state !== "installed" || !navigator.serviceWorker.controller) return;
    versaoNova = novo;
    avisar();
  };
  conferir();
  novo.addEventListener("statechange", conferir);
}

/** Guarda as páginas no aparelho, para abrirem sem internet e continuarem inteiras quando sair versão nova. */
export function prepararInstalacao() {
  if (!NO_SITE) return;
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    pedido = e as PedidoDeInstalar;
    avisar();
  });
  window.addEventListener("appinstalled", () => {
    pedido = null;
    avisar();
  });
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
  navigator.serviceWorker
    .register("/sw.js", { updateViaCache: "none" })
    .then((pronto) => {
      registro = pronto;
      acompanhar(pronto.waiting);
      pronto.addEventListener("updatefound", () => acompanhar(pronto.installing));
    })
    .catch(() => {});
}

export function procurarVersaoNova() {
  if (!registro || Date.now() - procurouEm < PROCURAR_MS) return;
  procurouEm = Date.now();
  registro.update().catch(() => {});
}

export function useVersaoNova(): boolean {
  return useSyncExternalStore(ouvir, () => versaoNova !== null);
}

export function atualizarAgora() {
  // Outra aba já trocou a versão: aqui só falta recarregar.
  if (versaoNova?.state !== "installed") {
    window.location.reload();
    return;
  }
  navigator.serviceWorker.addEventListener("controllerchange", () => window.location.reload(), { once: true });
  versaoNova?.postMessage("atualizar");
}

export type JeitoDeInstalar = "instalado" | "botao" | "iphone" | "menu";

function jeito(): JeitoDeInstalar {
  const instalado = window.matchMedia("(display-mode: standalone)").matches || "standalone" in navigator && navigator.standalone === true;
  if (instalado) return "instalado";
  if (pedido) return "botao";
  // O iPad se apresenta como Mac, mas tem toque.
  const daApple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  return daApple ? "iphone" : "menu";
}

export function useJeitoDeInstalar(): JeitoDeInstalar {
  return useSyncExternalStore(ouvir, jeito);
}

export async function instalar() {
  const atual = pedido;
  pedido = null;
  avisar();
  await atual?.prompt();
}
