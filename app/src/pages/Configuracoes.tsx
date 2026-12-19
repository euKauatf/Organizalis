import { useRef, useState } from "react";
import { Check, ImagePlus, Link2, Moon, RotateCcw, Sun } from "lucide-react";
import { CabecalhoPagina, Painel, Botao, Campo } from "../components/ui";
import { useToast } from "../components/ui/Toast";
import { useSalvo } from "../lib/armazenamento";
import { CORES_SUGERIDAS, FONTES, PREFS_CHAVE, PREFS_PADRAO, type Prefs } from "../lib/prefs";
import { CAIXAS_PADRAO, LAYOUT_CHAVE, type CaixaLayout } from "../lib/layout";
import { VERSO_CHAVE, VERSO_PADRAO, type Verso } from "../lib/verso";
import { comprimirImagem } from "../lib/imagem";
import { mensagemDeErro } from "../lib/api";
import cantigasImg from "../assets/cantigas_de_peregrino.jpg";

export function Configuracoes() {
  const toast = useToast();
  const [prefs, setPrefs] = useSalvo<Prefs>(PREFS_CHAVE, PREFS_PADRAO);
  const [, setLayout] = useSalvo<CaixaLayout[]>(LAYOUT_CHAVE, CAIXAS_PADRAO);
  const [versoSalvo, setVerso] = useSalvo<Verso>(VERSO_CHAVE, VERSO_PADRAO);
  const [rascunho, setRascunho] = useState<Verso>(versoSalvo);
  const [urlImg, setUrlImg] = useState("");
  const [carregandoImg, setCarregandoImg] = useState(false);
  const inputArquivo = useRef<HTMLInputElement>(null);

  const mudar = (parcial: Partial<Prefs>) => {
    try {
      setPrefs((p) => ({ ...p, ...parcial }));
    } catch (e) {
      toast(mensagemDeErro(e), "erro");
    }
  };

  const salvarVerso = () => {
    try {
      setVerso(rascunho);
      toast("Verso atualizado.");
    } catch (e) {
      toast(mensagemDeErro(e), "erro");
    }
  };

  const escolherArquivo = async (arquivo?: File) => {
    if (!arquivo) return;
    if (!arquivo.type.startsWith("image/")) {
      toast("Escolha um arquivo de imagem.", "erro");
      return;
    }
    setCarregandoImg(true);
    try {
      const dados = await comprimirImagem(arquivo);
      setRascunho((r) => ({ ...r, imagem: dados }));
      toast("Foto carregada. Clique em Salvar verso para aplicar.");
    } catch (e) {
      toast(mensagemDeErro(e), "erro");
    } finally {
      setCarregandoImg(false);
    }
  };

  const usarLink = () => {
    const url = urlImg.trim();
    if (!/^https:\/\//.test(url)) {
      toast("Use um endereço que comece com https://", "erro");
      return;
    }
    setRascunho((r) => ({ ...r, imagem: url }));
    setUrlImg("");
    toast("Link definido. Clique em Salvar verso para aplicar.");
  };

  const restaurarLayout = () => {
    try {
      setLayout(CAIXAS_PADRAO);
      toast("Tela inicial voltou ao padrão.");
    } catch (e) {
      toast(mensagemDeErro(e), "erro");
    }
  };

  const versoMudou =
    rascunho.texto !== versoSalvo.texto ||
    rascunho.referencia !== versoSalvo.referencia ||
    rascunho.imagem !== versoSalvo.imagem;

  return (
    <>
      <CabecalhoPagina titulo="Configurações" subtitulo="Cores, fontes e o que aparece na tela inicial. Tudo fica salvo neste navegador." />

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Painel className="space-y-7 p-5 sm:p-6">
          <h2 className="section-title">Aparência</h2>

          <Bloco rotulo="Tema">
            <div className="grid max-w-xs grid-cols-2 gap-1 rounded-xl bg-surface-2 p-1" role="radiogroup" aria-label="Tema">
              {(["light", "dark"] as const).map((t) => (
                <button
                  key={t}
                  role="radio"
                  aria-checked={prefs.tema === t}
                  onClick={() => mudar({ tema: t })}
                  className={`flex items-center justify-center gap-2 rounded-lg py-2 text-sm font-semibold transition-colors ${
                    prefs.tema === t ? "bg-surface text-ink shadow-sm" : "text-ink-2 hover:text-ink"
                  }`}
                >
                  {t === "light" ? <Sun size={16} /> : <Moon size={16} />}
                  {t === "light" ? "Claro" : "Escuro"}
                </button>
              ))}
            </div>
          </Bloco>

          <Bloco rotulo="Cor de destaque" dica="Usada em botões, links e no item selecionado do menu.">
            <div className="flex flex-wrap items-center gap-2.5">
              {CORES_SUGERIDAS.map((c) => {
                const ativa = prefs.acento.toLowerCase() === c.hex;
                return (
                  <button
                    key={c.hex}
                    onClick={() => mudar({ acento: c.hex })}
                    aria-label={c.nome}
                    aria-pressed={ativa}
                    title={c.nome}
                    style={{ background: c.hex }}
                    className={`grid h-9 w-9 place-items-center rounded-full border-2 transition-transform hover:scale-105 ${
                      ativa ? "border-ink" : "border-transparent"
                    }`}
                  >
                    {ativa && <Check size={16} className="text-white" strokeWidth={3} />}
                  </button>
                );
              })}
              <label className="ml-1 flex cursor-pointer items-center gap-2 text-sm text-ink-2">
                <input
                  type="color"
                  value={prefs.acento}
                  onChange={(e) => mudar({ acento: e.target.value })}
                  aria-label="Cor personalizada"
                  className="h-9 w-9 cursor-pointer rounded-full border border-line bg-transparent p-0.5"
                />
                Outra cor
              </label>
            </div>
          </Bloco>

          <Bloco rotulo="Fonte dos títulos">
            <div className="space-y-2" role="radiogroup" aria-label="Fonte dos títulos">
              {FONTES.map((f) => {
                const ativa = prefs.fonte === f.id;
                return (
                  <button
                    key={f.id}
                    role="radio"
                    aria-checked={ativa}
                    onClick={() => mudar({ fonte: f.id })}
                    className={`flex w-full items-center justify-between gap-4 rounded-xl border px-4 py-3 text-left transition-colors ${
                      ativa ? "border-accent bg-accent-soft" : "border-line hover:bg-surface-2"
                    }`}
                  >
                    <span className="text-2xl leading-none" style={{ fontFamily: f.familia, fontWeight: f.peso }}>
                      {f.amostra}
                    </span>
                    <span className="shrink-0 text-xs text-ink-3">{f.nome}</span>
                  </button>
                );
              })}
            </div>
          </Bloco>
        </Painel>

        <div className="space-y-6">
          <Painel className="space-y-4 p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="section-title">Tela inicial</h2>
                <p className="mt-1 text-sm text-ink-3">Mova e redimensione os blocos direto na tela inicial, em Personalizar.</p>
              </div>
              <Botao variante="secundario" tamanho="sm" onClick={restaurarLayout}>
                <RotateCcw size={15} /> Restaurar blocos
              </Botao>
            </div>
          </Painel>

          <Painel className="space-y-5 p-5 sm:p-6">
            <h2 className="section-title">Verso</h2>

            <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
              <img
                src={rascunho.imagem || cantigasImg}
                alt="Prévia da imagem do verso"
                className="h-28 w-full shrink-0 rounded-xl border border-line object-cover sm:w-36"
              />
              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex flex-wrap gap-2">
                  <Botao variante="secundario" tamanho="sm" carregando={carregandoImg} onClick={() => inputArquivo.current?.click()}>
                    <ImagePlus size={15} /> Trocar foto
                  </Botao>
                  <Botao variante="fantasma" tamanho="sm" disabled={!rascunho.imagem} onClick={() => setRascunho((r) => ({ ...r, imagem: null }))}>
                    Voltar à foto original
                  </Botao>
                  <input
                    ref={inputArquivo}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      escolherArquivo(e.target.files?.[0]);
                      e.target.value = "";
                    }}
                  />
                </div>
                <div className="flex gap-2">
                  <input
                    className="field !py-2 text-sm"
                    placeholder="ou cole um link https:// de imagem"
                    value={urlImg}
                    onChange={(e) => setUrlImg(e.target.value)}
                    aria-label="Link da imagem"
                  />
                  <Botao variante="secundario" tamanho="sm" onClick={usarLink} disabled={!urlImg.trim()} aria-label="Usar link">
                    <Link2 size={15} />
                  </Botao>
                </div>
              </div>
            </div>

            <Campo rotulo="Frase">
              <textarea
                rows={4}
                className="field resize-y"
                value={rascunho.texto}
                onChange={(e) => setRascunho({ ...rascunho, texto: e.target.value })}
              />
            </Campo>
            <Campo rotulo="Referência">
              <input
                className="field"
                value={rascunho.referencia}
                onChange={(e) => setRascunho({ ...rascunho, referencia: e.target.value })}
              />
            </Campo>

            <div className="flex justify-end gap-2 pt-1">
              <Botao variante="secundario" disabled={!versoMudou} onClick={() => setRascunho(versoSalvo)}>
                Desfazer
              </Botao>
              <Botao disabled={!versoMudou || !rascunho.texto.trim()} onClick={salvarVerso}>
                Salvar verso
              </Botao>
            </div>
          </Painel>
        </div>
      </div>
    </>
  );
}

function Bloco({ rotulo, dica, children }: { rotulo: string; dica?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2.5">
      <div>
        <p className="text-sm font-semibold text-ink-2">{rotulo}</p>
        {dica && <p className="text-xs text-ink-3">{dica}</p>}
      </div>
      {children}
    </div>
  );
}
