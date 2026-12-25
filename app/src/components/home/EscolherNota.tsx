import { useEffect, useState } from "react";
import { Search } from "lucide-react";
import { ondeFica } from "../anotacoes/achar";
import { SeloItem } from "../anotacoes/SeloItem";
import { MoldeLinhas } from "../layout/Moldes";
import { AvisoErro } from "../ui";
import { api } from "../../lib/api";
import { useCarregar } from "../../lib/hooks";
import type { ArquivoResumo, ItemAnotacao, ResultadoBusca } from "../../lib/types";

const ESPERA = 160;

async function listar(comPastas: boolean): Promise<ItemAnotacao[]> {
  const [raiz, arquivos] = await Promise.all([
    comPastas ? api<ItemAnotacao[]>("/api/anotacoes") : [],
    api<ArquivoResumo[]>("/api/arquivos"),
  ]);
  return [
    ...raiz.filter((i) => i.tipo === "pasta"),
    ...arquivos.map((a) => ({ ...a, tipo: "arquivo" as const, conteudo: null })),
  ];
}

async function procurar(consulta: string, comPastas: boolean): Promise<ItemAnotacao[]> {
  const { itens } = await api<ResultadoBusca>(`/api/anotacoes/busca?q=${encodeURIComponent(consulta)}`);
  return itens.filter((i) => i.tipo === "arquivo" || (comPastas && i.tipo === "pasta"));
}

export function EscolherNota({
  comPastas = false,
  aoEscolher,
}: {
  comPastas?: boolean;
  aoEscolher: (item: ItemAnotacao) => void;
}) {
  const [texto, setTexto] = useState("");
  const [consulta, setConsulta] = useState("");
  const digitado = texto.trim();

  useEffect(() => {
    const espera = setTimeout(() => setConsulta(digitado), digitado ? ESPERA : 0);
    return () => clearTimeout(espera);
  }, [digitado]);

  const lista = useCarregar<ItemAnotacao[]>(
    () => (consulta ? procurar(consulta, comPastas) : listar(comPastas)),
    [consulta, comPastas],
    [],
  );
  const itens = lista.dados;
  const vazia = lista.pronto && itens.length === 0;
  const semNada = comPastas ? "Você ainda não tem notas nem pastas." : "Você ainda não tem notas.";

  return (
    <div>
      <label className="relative block">
        <span className="sr-only">{comPastas ? "Buscar nota ou pasta" : "Buscar nota"}</span>
        <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-3" />
        <input
          type="search"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          maxLength={200}
          autoComplete="off"
          placeholder="Título ou palavra do texto"
          className="field pl-9!"
        />
      </label>
      <p role="status" className="sr-only">
        {consulta && lista.pronto ? `${itens.length} ${itens.length === 1 ? "resultado" : "resultados"}` : ""}
      </p>
      <div className="-mx-2 mt-2 h-64 overflow-y-auto px-2">
        {lista.erro ? (
          <AvisoErro texto={lista.erro} aoTentar={lista.recarregar} />
        ) : !lista.pronto && itens.length === 0 ? (
          <MoldeLinhas quantas={3} />
        ) : vazia ? (
          <p className="py-3 text-sm text-ink-3">
            {consulta ? `Nada encontrado para "${consulta}".` : `${semNada} Crie uma em Anotações.`}
          </p>
        ) : (
          <ul>
            {itens.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => aoEscolher(item)}
                  className="-mx-2 flex min-h-12 w-[calc(100%+1rem)] items-center gap-3 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-surface-2"
                >
                  <SeloItem item={item} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-ink">{item.titulo}</span>
                    {(item.caminho || item.tipo === "pasta") && (
                      <span className="block truncate text-xs text-ink-3">
                        {[item.tipo === "pasta" && "Pasta", item.caminho && ondeFica(item)].filter(Boolean).join(", em ")}
                      </span>
                    )}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
