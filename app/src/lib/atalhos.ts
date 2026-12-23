export interface Atalho {
  ctrl: boolean;
  alt: boolean;
  shift: boolean;
  codigo: string;
}

export const ATALHO_NOTAS_PADRAO: Atalho = { ctrl: true, alt: false, shift: true, codigo: "Space" };

const SO_MODIFICADOR = /^(Control|Shift|Alt|Meta|OS)(Left|Right)?$/;

const RESERVADOS: { atalho: string; motivo: string }[] = [
  { atalho: "Ctrl+S", motivo: "salvar" },
  { atalho: "Ctrl+K", motivo: "buscar nas anotações e inserir link" },
  { atalho: "Ctrl+C", motivo: "copiar" },
  { atalho: "Ctrl+V", motivo: "colar" },
  { atalho: "Ctrl+X", motivo: "recortar" },
  { atalho: "Ctrl+Z", motivo: "desfazer" },
  { atalho: "Ctrl+Y", motivo: "refazer" },
  { atalho: "Ctrl+A", motivo: "selecionar tudo" },
  { atalho: "Ctrl+B", motivo: "negrito" },
  { atalho: "Ctrl+I", motivo: "itálico" },
  { atalho: "Ctrl+U", motivo: "sublinhado" },
  { atalho: "Ctrl+F", motivo: "buscar na página" },
  { atalho: "Ctrl+P", motivo: "imprimir" },
  { atalho: "Ctrl+R", motivo: "recarregar" },
  { atalho: "Ctrl+T", motivo: "nova aba do navegador" },
  { atalho: "Ctrl+W", motivo: "fechar a aba" },
  { atalho: "Ctrl+N", motivo: "nova janela do navegador" },
  { atalho: "Ctrl+L", motivo: "barra de endereço" },
  { atalho: "Ctrl+Tab", motivo: "trocar de aba" },
  { atalho: "Alt+F4", motivo: "fechar a janela" },
  { atalho: "Alt+Tab", motivo: "trocar de janela" },
];

export function nomeTecla(codigo: string): string {
  if (codigo === "Space") return "Espaço";
  if (/^Key[A-Z]$/.test(codigo)) return codigo.slice(3);
  if (/^Digit\d$/.test(codigo)) return codigo.slice(5);
  if (/^Numpad\d$/.test(codigo)) return `Num ${codigo.slice(6)}`;
  const setas: Record<string, string> = { ArrowLeft: "←", ArrowRight: "→", ArrowUp: "↑", ArrowDown: "↓" };
  if (setas[codigo]) return setas[codigo];
  const nomes: Record<string, string> = {
    Enter: "Enter",
    Backspace: "Backspace",
    Period: ".",
    Comma: ",",
    Slash: "/",
    Semicolon: ";",
    Quote: "'",
    BracketLeft: "[",
    BracketRight: "]",
    Backslash: "\\",
    Minus: "-",
    Equal: "=",
    Backquote: "`",
  };
  return nomes[codigo] ?? codigo;
}

export function teclasDoAtalho(a: Atalho): string[] {
  return [...(a.ctrl ? ["Ctrl"] : []), ...(a.alt ? ["Alt"] : []), ...(a.shift ? ["Shift"] : []), nomeTecla(a.codigo)];
}

export function textoAtalho(a: Atalho): string {
  return teclasDoAtalho(a).join("+");
}

export function paraAcelerador(a: Atalho): string {
  return [...(a.ctrl ? ["Control"] : []), ...(a.alt ? ["Alt"] : []), ...(a.shift ? ["Shift"] : []), a.codigo].join("+");
}

export function atalhoValido(a: unknown): a is Atalho {
  if (!a || typeof a !== "object") return false;
  const x = a as Record<string, unknown>;
  return (
    typeof x.ctrl === "boolean" &&
    typeof x.alt === "boolean" &&
    typeof x.shift === "boolean" &&
    typeof x.codigo === "string" &&
    /^[A-Za-z0-9]+$/.test(x.codigo) &&
    !SO_MODIFICADOR.test(x.codigo) &&
    (x.ctrl || x.alt)
  );
}

export function combina(e: KeyboardEvent, a: Atalho): boolean {
  return (
    (e.ctrlKey || e.metaKey) === a.ctrl && e.altKey === a.alt && e.shiftKey === a.shift && e.code === a.codigo
  );
}

export function atalhoReservado(a: Atalho): string | null {
  const texto = textoAtalho(a);
  return RESERVADOS.find((r) => r.atalho === texto)?.motivo ?? null;
}

export type Captura = { tipo: "incompleto" } | { tipo: "erro"; mensagem: string } | { tipo: "ok"; atalho: Atalho };

export function capturarAtalho(e: KeyboardEvent): Captura {
  if (SO_MODIFICADOR.test(e.code) || !e.code) return { tipo: "incompleto" };
  const atalho: Atalho = { ctrl: e.ctrlKey || e.metaKey, alt: e.altKey, shift: e.shiftKey, codigo: e.code };
  if (!atalho.ctrl && !atalho.alt) {
    return { tipo: "erro", mensagem: "Use Ctrl ou Alt junto com outra tecla." };
  }
  const motivo = atalhoReservado(atalho);
  if (motivo) return { tipo: "erro", mensagem: `${textoAtalho(atalho)} já é usado para ${motivo}.` };
  return { tipo: "ok", atalho };
}
