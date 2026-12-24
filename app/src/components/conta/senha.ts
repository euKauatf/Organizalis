export const SENHA_MINIMA = 15;

/** Diz o que falta numa senha nova. O servidor confere de novo. */
export function faltaNaSenha(senha: string): string | null {
  if ([...senha].length >= SENHA_MINIMA) return null;
  return senha ? `Use ${SENHA_MINIMA} caracteres ou mais. Essa tem ${[...senha].length}.` : "Escolha uma senha.";
}
