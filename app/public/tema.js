// Tema antes da primeira pintura, para não piscar
(function () {
  try {
    var conta = JSON.parse(localStorage.getItem("organizalis-conta") || "null");
    var modo = localStorage.getItem("organizalis-modo");
    var comConta = modo ? modo === "conta" : conta;
    var chave = (comConta ? "conta-" + (conta ? conta.id : 0) + ":" : "") + "brain-prefs";
    var p = JSON.parse(localStorage.getItem(chave) || "null");
    var t = p && p.tema;
    if (t === "system") t = window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    document.documentElement.dataset.theme = t === "dark" ? "dark" : "light";
  } catch (e) {}
})();
