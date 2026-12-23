const DURACAO_MS = 200;

export function animarSaida(camada: HTMLElement, rolagem: number) {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const copia = camada.cloneNode(true) as HTMLElement;
  const janela = copia.querySelector<HTMLElement>("[role=dialog]");
  if (!janela) return;
  const escolhas = copia.querySelectorAll("select");
  camada.querySelectorAll("select").forEach((original, i) => {
    escolhas[i].value = original.value;
  });
  copia.querySelectorAll("[id]").forEach((el) => el.removeAttribute("id"));
  janela.removeAttribute("role");
  janela.removeAttribute("aria-modal");
  copia.inert = true;
  copia.ariaHidden = "true";
  copia.classList.remove("anim-fade");
  copia.classList.add("camada-saindo");
  document.body.append(copia);
  janela.scrollTop = rolagem;
  window.setTimeout(() => copia.remove(), DURACAO_MS);
}
