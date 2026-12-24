import { useEffect, useId, useRef, useState } from "react";
import { ChevronDown, ImagePlus, Link2 } from "lucide-react";
import { Botao, Campo } from "../ui";
import { useToast } from "../ui/Toast";
import { useSalvo } from "../../lib/armazenamento";
import { VERSO_CHAVE, VERSO_PADRAO, type Verso } from "../../lib/verso";
import { comprimirImagem } from "../../lib/imagem";
import { mensagemDeErro } from "../../lib/api";
import { guardarFoto } from "../../lib/fotos";
import { enviarFotosDaHome } from "../../lib/fotosDaHome";
import { FotoVerso } from "../home/FotoVerso";
import { Linha } from "./Pecas";

interface Guardado {
  rascunho: Verso;
  base: Verso;
}

// O que ainda não foi salvo, para continuar aqui depois de passar por outra página.
let guardado: Guardado | null = null;
const guardar = (novo: Guardado | null) => {
  guardado = novo;
};

export function EditorVerso() {
  const toast = useToast();
  const [versoSalvo, setVerso] = useSalvo<Verso>(VERSO_CHAVE, VERSO_PADRAO);
  const [rascunho, setRascunho] = useState<Verso>(() => guardado?.rascunho ?? versoSalvo);
  const [base, setBase] = useState<Verso>(() => guardado?.base ?? versoSalvo);
  if (base !== versoSalvo) {
    setBase(versoSalvo);
    setRascunho({
      texto: rascunho.texto === base.texto ? versoSalvo.texto : rascunho.texto,
      referencia: rascunho.referencia === base.referencia ? versoSalvo.referencia : rascunho.referencia,
      imagem: rascunho.imagem === base.imagem ? versoSalvo.imagem : rascunho.imagem,
    });
  }
  const [aberto, setAberto] = useState(() => guardado !== null);
  const [urlImg, setUrlImg] = useState("");
  const [carregandoImg, setCarregandoImg] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const idEditor = useId();
  const inputArquivo = useRef<HTMLInputElement>(null);

  const salvar = async () => {
    setSalvando(true);
    try {
      const trocou = rascunho.imagem !== versoSalvo.imagem;
      const imagem = rascunho.imagem && trocou ? await guardarFoto(rascunho.imagem) : rascunho.imagem;
      setRascunho((r) => (r.imagem === rascunho.imagem ? { ...r, imagem } : r));
      setVerso({ ...rascunho, imagem });
      guardar(null);
      toast("Verso atualizado.");
      enviarFotosDaHome();
    } catch (e) {
      toast(mensagemDeErro(e), "erro");
    } finally {
      setSalvando(false);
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
      const dados = await comprimirImagem(arquivo, 1600);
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

  const mudou =
    rascunho.texto !== versoSalvo.texto ||
    rascunho.referencia !== versoSalvo.referencia ||
    rascunho.imagem !== versoSalvo.imagem;

  useEffect(() => {
    guardar(mudou ? { rascunho, base } : null);
  }, [mudou, rascunho, base]);

  return (
    <div>
      <Linha
        rotulo="Verso"
        dica={
          <>
            <span className="line-clamp-2">{versoSalvo.texto}</span>
            <span className="block">{versoSalvo.referencia}</span>
            {mudou && !aberto && <span className="mt-1 block text-ink-2">Mudanças ainda não salvas.</span>}
          </>
        }
      >
        <Botao
          variante="secundario"
          tamanho="sm"
          aria-expanded={aberto}
          aria-controls={idEditor}
          aria-label={aberto ? "Fechar o editor do verso" : "Editar o verso"}
          onClick={() => setAberto((a) => !a)}
        >
          {aberto ? "Fechar" : "Editar"}
          <ChevronDown size={15} className={`transition-transform motion-reduce:transition-none ${aberto ? "rotate-180" : ""}`} />
        </Botao>
      </Linha>
      <div id={idEditor} hidden={!aberto} className="space-y-4 px-5 pb-5 sm:px-6">
        <div className="flex flex-col gap-4 @lg:flex-row @lg:items-start">
          <FotoVerso
            key={rascunho.imagem}
            src={rascunho.imagem}
            alt="Prévia da imagem do verso"
            className="aspect-[16/9] w-full max-w-sm shrink-0 rounded-xl border border-line object-cover @lg:w-44"
          />
          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex flex-wrap gap-2">
              <Botao variante="secundario" tamanho="sm" carregando={carregandoImg} onClick={() => inputArquivo.current?.click()}>
                <ImagePlus size={15} /> Trocar foto
              </Botao>
              <Botao
                variante="fantasma"
                tamanho="sm"
                disabled={!rascunho.imagem}
                onClick={() => setRascunho((r) => ({ ...r, imagem: null }))}
              >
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
                onKeyDown={(e) => {
                  if (e.key === "Enter" && urlImg.trim()) usarLink();
                }}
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
            rows={3}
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

        <div className="flex flex-wrap items-center justify-end gap-2">
          <p aria-live="polite" className="mr-auto text-sm text-ink-3 max-sm:w-full">
            {mudou && "Mudanças ainda não salvas."}
          </p>
          <Botao variante="secundario" disabled={!mudou || salvando} onClick={() => setRascunho(versoSalvo)}>
            Desfazer
          </Botao>
          <Botao disabled={!mudou || !rascunho.texto.trim()} carregando={salvando} onClick={salvar}>
            Salvar verso
          </Botao>
        </div>
      </div>
    </div>
  );
}
