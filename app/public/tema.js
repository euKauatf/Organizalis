// Tema antes da primeira pintura, para não piscar
(function () {
  try {
    var conta = JSON.parse(localStorage.getItem("organizalis-conta") || "null");
    var chave = (conta ? "conta-" + conta.id + ":" : "") + "brain-prefs";
    var p = JSON.parse(localStorage.getItem(chave) || "null");
    var t = p && p.tema;
    if (t === "system") t = window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    document.documentElement.dataset.theme = t === "dark" ? "dark" : "light";
  } catch (e) {}
})();
