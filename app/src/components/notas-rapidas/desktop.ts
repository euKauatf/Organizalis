import { isTauri } from "@tauri-apps/api/core";

export const ROTULO_NOTA_SOLTA = "nota-rapida";

export function estaNoDesktop(): boolean {
  return isTauri();
}

export async function abrirNotaSolta(fixada = true): Promise<void> {
  const { WebviewWindow } = await import("@tauri-apps/api/webviewWindow");
  const { Effect } = await import("@tauri-apps/api/window");
  const existente = await WebviewWindow.getByLabel(ROTULO_NOTA_SOLTA);
  if (existente) {
    await existente.show();
    await existente.setFocus();
    return;
  }
  const janela = new WebviewWindow(ROTULO_NOTA_SOLTA, {
    url: "/nota-rapida",
    title: "Nota rápida",
    width: 420,
    height: 500,
    minWidth: 300,
    minHeight: 240,
    decorations: false,
    transparent: true,
    shadow: true,
    alwaysOnTop: fixada,
    windowEffects: { effects: [Effect.Acrylic] },
  });
  await new Promise<void>((resolve, reject) => {
    janela.once("tauri://created", () => resolve());
    janela.once("tauri://error", (e) => reject(new Error(`Não consegui abrir a nota solta: ${String(e.payload)}`)));
  });
}

export async function alternarNotaSolta(fixada: boolean): Promise<void> {
  const { WebviewWindow } = await import("@tauri-apps/api/webviewWindow");
  const existente = await WebviewWindow.getByLabel(ROTULO_NOTA_SOLTA);
  if (existente && (await existente.isVisible()) && (await existente.isFocused())) {
    await existente.close();
    return;
  }
  if (existente) await existente.unminimize();
  await abrirNotaSolta(fixada);
}

export async function ouvirAtalhoGlobal(aoApertar: () => void): Promise<() => void> {
  const { listen } = await import("@tauri-apps/api/event");
  return listen("atalho-nota-rapida", aoApertar);
}

export async function fixarEstaJanela(fixada: boolean): Promise<void> {
  const { getCurrentWindow } = await import("@tauri-apps/api/window");
  await getCurrentWindow().setAlwaysOnTop(fixada);
}

export async function arrastarEstaJanela(): Promise<void> {
  const { getCurrentWindow } = await import("@tauri-apps/api/window");
  await getCurrentWindow().startDragging();
}

export async function fecharEstaJanela(): Promise<void> {
  const { getCurrentWindow } = await import("@tauri-apps/api/window");
  await getCurrentWindow().close();
}

export async function definirAtalhoGlobal(acelerador: string): Promise<void> {
  const { invoke } = await import("@tauri-apps/api/core");
  try {
    await invoke("definir_atalho_nota", { atalho: acelerador });
  } catch (erro) {
    throw new Error(typeof erro === "string" ? erro : "Não consegui trocar o atalho no computador.", { cause: erro });
  }
}
