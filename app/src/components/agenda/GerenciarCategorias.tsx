import { useState } from "react";
import { Trash2 } from "lucide-react";
import { Modal, Botao } from "../ui";
import { SeletorCor } from "../TarefaForm";
import { CORES_CATEGORIA } from "../../lib/agenda";
import type { Categoria, CorCategoria } from "../../lib/types";

type Acoes = {
  aoCriar: (nome: string, cor: CorCategoria) => Promise<Categoria | null>;
  aoAtualizar: (c: Categoria, mudancas: Partial<Pick<Categoria, "nome" | "cor">>) => Promise<void>;
  aoApagar: (c: Categoria) => Promise<boolean>;
};

/** Criar, renomear, trocar a cor e apagar categorias. */
export function GerenciarCategorias({
  aberto,
  aoFechar,
  categorias,
  ...acoes
}: { aberto: boolean; aoFechar: () => void; categorias: Categoria[] } & Acoes) {
  return (
    <Modal aberto={aberto} aoFechar={aoFechar} titulo="Categorias" largura="max-w-md">
      {aberto && (
        <div>
          {categorias.length === 0 ? (
            <p className="text-sm text-ink-3">
              Nenhuma categoria ainda. Crie uma abaixo, por exemplo Trabalho, Faculdade ou Pessoal.
            </p>
          ) : (
            <ul className="divide-y divide-line">
              {categorias.map((c) => (
                <LinhaCategoria key={c.id} categoria={c} {...acoes} />
              ))}
            </ul>
          )}
          <NovaCategoria aoCriar={acoes.aoCriar} />
        </div>
      )}
    </Modal>
  );
}

function LinhaCategoria({ categoria, aoAtualizar, aoApagar }: { categoria: Categoria } & Omit<Acoes, "aoCriar">) {
  const [rascunho, setRascunho] = useState<string | null>(null);
  const [trocandoCor, setTrocandoCor] = useState(false);
  const [confirmando, setConfirmando] = useState(false);

  const salvarNome = async () => {
    const limpo = rascunho?.trim();
    if (limpo && limpo !== categoria.nome) await aoAtualizar(categoria, { nome: limpo });
    setRascunho(null);
  };

  return (
    <li className="py-2.5">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setTrocandoCor(!trocandoCor)}
          aria-label={`Trocar a cor de ${categoria.nome}`}
          title="Trocar a cor"
          className="h-6 w-6 shrink-0 rounded-full border-2 border-surface ring-1 ring-line"
          style={{ backgroundColor: CORES_CATEGORIA[categoria.cor].hex }}
        />
        <input
          className="field !py-1.5 text-sm"
          value={rascunho ?? categoria.nome}
          maxLength={40}
          aria-label="Nome da categoria"
          onChange={(e) => setRascunho(e.target.value)}
          onBlur={salvarNome}
          onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
        />
        {confirmando ? (
          <div className="flex shrink-0 items-center gap-1">
            <Botao variante="perigo" tamanho="sm" onClick={() => aoApagar(categoria)}>
              Apagar
            </Botao>
            <Botao variante="fantasma" tamanho="sm" onClick={() => setConfirmando(false)}>
              Não
            </Botao>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmando(true)}
            aria-label={`Apagar ${categoria.nome}`}
            className="shrink-0 rounded-md p-1.5 text-ink-3 hover:bg-bad-soft hover:text-bad"
          >
            <Trash2 size={16} />
          </button>
        )}
      </div>
      {confirmando && (
        <p className="mt-1.5 text-xs text-ink-3">Os compromissos dessa categoria ficam sem categoria.</p>
      )}
      {trocandoCor && (
        <SeletorCor
          valor={categoria.cor}
          aoMudar={(cor) => {
            aoAtualizar(categoria, { cor });
            setTrocandoCor(false);
          }}
        />
      )}
    </li>
  );
}

function NovaCategoria({ aoCriar }: Pick<Acoes, "aoCriar">) {
  const [nome, setNome] = useState("");
  const [cor, setCor] = useState<CorCategoria>("azul");
  const [salvando, setSalvando] = useState(false);

  const criar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nome.trim()) return;
    setSalvando(true);
    const nova = await aoCriar(nome.trim(), cor);
    setSalvando(false);
    if (nova) setNome("");
  };

  return (
    <form onSubmit={criar} className="mt-4 rounded-xl border border-line p-3">
      <p className="text-sm font-semibold text-ink-2 mb-1.5">Nova categoria</p>
      <div className="flex gap-2">
        <input
          className="field !py-2 text-sm"
          placeholder="Nome"
          maxLength={40}
          value={nome}
          onChange={(e) => setNome(e.target.value)}
        />
        <Botao type="submit" tamanho="sm" carregando={salvando} disabled={!nome.trim()}>
          Criar
        </Botao>
      </div>
      <SeletorCor valor={cor} aoMudar={setCor} />
    </form>
  );
}
