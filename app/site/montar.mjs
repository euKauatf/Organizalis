// Depois do `vite build --mode site`: completa a página, monta o service worker e comprime tudo.
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { extname, join } from "node:path";
import { brotliCompressSync, gzipSync } from "node:zlib";

const PASTA = "dist-site";
const FICAM = [".html", ".js", ".css", ".svg", ".webmanifest", ".png", ".jpg", ".woff2"];
const COMPRIMIR = [".html", ".js", ".css", ".svg", ".webmanifest"];
const CABECA = `
    <link rel="manifest" href="/manifest.webmanifest" />
    <link rel="apple-touch-icon" href="/icones/icone-180.png" />
    <meta name="apple-mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-title" content="Organizalis" />
    <meta name="robots" content="noindex" />
  </head>`;

const arquivos = () =>
  readdirSync(PASTA, { recursive: true, withFileTypes: true })
    .filter((item) => item.isFile())
    .map((item) => `${item.parentPath}/${item.name}`.replaceAll("\\", "/").slice(PASTA.length));
const ler = (nome) => readFileSync(join(PASTA, nome));

for (const nome of arquivos()) {
  // As fontes das fórmulas vêm em três formatos, e todo navegador de hoje lê woff2.
  if (!FICAM.includes(extname(nome))) rmSync(join(PASTA, nome));
}

const pagina = ler("index.html").toString();
const icone = '<link rel="icon" type="image/svg+xml" href="/favicon.svg" />';
if (!pagina.includes("</head>") || !pagina.includes(icone)) throw new Error("O index.html mudou de formato.");
writeFileSync(
  join(PASTA, "index.html"),
  pagina.replace(icone, '<link rel="icon" type="image/png" href="/icones/icone-192.png" />').replace("\n  </head>", CABECA),
);
writeFileSync(join(PASTA, "manifest.webmanifest"), readFileSync("site/manifest.webmanifest"));

const guardados = arquivos().filter((nome) => !["/favicon.svg", "/icons.svg"].includes(nome)).sort();
const versao = createHash("sha256");
const modelo = readFileSync("site/sw.js").toString();
// A página guardada leva as regras (CSP) com ela: mudou a regra, muda a versão.
versao.update(modelo).update(readFileSync("../servidor/src/site.rs"));
for (const nome of guardados) versao.update(nome).update(ler(nome));
const naCaixa = guardados.map((nome) => (nome === "/index.html" ? "/" : nome));
writeFileSync(
  join(PASTA, "sw.js"),
  modelo.replace("__VERSAO__", versao.digest("hex").slice(0, 12)).replace("__ARQUIVOS__", JSON.stringify(naCaixa)),
);

let total = 0;
for (const nome of arquivos()) {
  const dados = ler(nome);
  if (!COMPRIMIR.includes(extname(nome))) {
    total += dados.length;
    continue;
  }
  const menor = brotliCompressSync(dados);
  total += menor.length;
  writeFileSync(join(PASTA, `${nome}.br`), menor);
  writeFileSync(join(PASTA, `${nome}.gz`), gzipSync(dados, { level: 9 }));
}
console.log(`site pronto: ${guardados.length} arquivos, ${Math.round(total / 1024)} KB para baixar`);
