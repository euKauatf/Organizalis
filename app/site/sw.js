const CAIXA = "organizalis-__VERSAO__";
const ARQUIVOS = __ARQUIVOS__;
const DADOS = ["/api/", "/arquivos/"];

self.addEventListener("install", (evento) => {
  const pedidos = ARQUIVOS.map((nome) => new Request(nome, nome.startsWith("/assets/") ? {} : { cache: "no-cache" }));
  evento.waitUntil(caches.open(CAIXA).then((caixa) => caixa.addAll(pedidos)));
});

self.addEventListener("activate", (evento) => {
  const limpar = async () => {
    const velhas = (await caches.keys()).filter((nome) => nome.startsWith("organizalis-") && nome !== CAIXA);
    await Promise.all(velhas.map((nome) => caches.delete(nome)));
    await self.clients.claim();
  };
  evento.waitUntil(limpar());
});

self.addEventListener("message", (evento) => {
  if (evento.data === "atualizar") self.skipWaiting();
});

// Só as páginas ficam guardadas. Os dados da pessoa sempre vêm do servidor.
self.addEventListener("fetch", (evento) => {
  const { request: pedido } = evento;
  const { origin, pathname } = new URL(pedido.url);
  if (pedido.method !== "GET" || origin !== self.location.origin) return;
  if (DADOS.some((inicio) => pathname.startsWith(inicio))) return;
  const responder = async () => {
    const caixa = await caches.open(CAIXA);
    return (await caixa.match(pedido.mode === "navigate" ? "/" : pathname)) ?? fetch(pedido);
  };
  evento.respondWith(responder());
});
