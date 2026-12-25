import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { useNavigate } from "react-router-dom";
import { Folder, Pin, Search } from "lucide-react";
import { AvisoErro, Modal, Vazio } from "../ui";
import { SeloItem } from "./SeloItem";
import { destinoDe, ondeFica, separarAchados } from "./achar";
import { quandoEditou } from "./datas";
import { api } from "../../lib/api";
import { useCarregar } from "../../lib/hooks";
import type { AchadoAnotacao, InicioAnotacoes, ItemAnotacao, ResultadoBusca } from "../../lib/types";

const ESPERA = 160;
const SEM_ACHADOS: ResultadoBusca = { itens: [], total: 0 };

function buscar(consulta: string): Promise<ResultadoBusca> {
  return api<ResultadoBusca>(`/api/anotacoes/busca?q=${encodeURIComponent(consulta)}`);
}

function Marcado({ texto, busca }: { texto: string; busca: string }) {
  if (!busca) return texto;
  return separarAchados(texto, busca).map((parte, i) =>
    parte.achado ? (
      <mark key={i} className="rounded-[3px] bg-gold-soft text-inherit">
        {parte.texto}
      </mark>
    ) : (
      parte.texto
    ),
  );
}

function Linha({ item, busca, agora }: { item: ItemAnotacao | AchadoAnotacao; busca: string; agora: Date }) {
  const trecho = "trecho" in item ? item.trecho : "";
  const principal = item.tipo === "texto" && trecho ? trecho : item.titulo;
  return (
    <>
      <SeloItem item={item} />
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline gap-3">
          <span className="min-w-0 flex-1 truncate font-semibold text-ink">
            <Marcado texto={principal} busca={busca} />
          </span>
          {item.editado_em && (
            <span className="shrink-0 text-xs text-ink-3">{quandoEditou(item.editado_em, agora)}</span>
          )}
        </span>
        {trecho && item.tipo !== "texto" && (
          <span className="mt-0.5 line-clamp-2 text-sm leading-snug text-ink-2">
            <Marcado texto={trecho} busca={busca} />
          </span>
        )}
        <span className="mt-0.5 flex items-center gap-1.5 text-xs text-ink-3">
          {item.fixado_em ? <Pin size={11} className="shrink-0" /> : <Folder size={11} className="shrink-0" />}
          <span className="truncate">{ondeFica(item)}</span>
        </span>
      </span>
    </>
  );
}

export function BuscaAnotacoes({ agora, aoFechar }: { agora: Date; aoFechar: () => void }) {
  const navigate = useNavigate();
  const idLista = useId();
  const aberta = useRef(true);
  const textoAtual = useRef("");
  const [texto, setTexto] = useState("");
  const [consulta, setConsulta] = useState("");
  const [escolhido, setAtivo] = useState(0);
  const digitado = texto.trim();

  useEffect(() => {
    aberta.current = true;
    return () => {
      aberta.current = false;
    };
  }, []);

  useEffect(() => {
    const espera = setTimeout(() => {
      setConsulta(digitado);
      setAtivo(0);
    }, digitado ? ESPERA : 0);
    return () => clearTimeout(espera);
  }, [digitado]);

  const inicio = useCarregar<InicioAnotacoes>(() => api("/api/anotacoes/inicio"), [], { fixados: [], recentes: [] });
  const busca = useCarregar<ResultadoBusca>(
    () => (consulta ? buscar(consulta) : Promise.resolve(SEM_ACHADOS)),
    [consulta],
    SEM_ACHADOS,
  );

  const emDia = digitado === consulta && !busca.carregando;
  const { itens: achados, total } = busca.dados;
  const grupos: { titulo: string; itens: ItemAnotacao[] }[] = consulta
    ? [{ titulo: total > achados.length ? `Os ${achados.length} primeiros de ${total}` : "Resultados", itens: achados }]
    : [
        { titulo: "Fixados", itens: inicio.dados.fixados },
        { titulo: "Editados por último", itens: inicio.dados.recentes },
      ];
  const erro = consulta ? busca.erro : inicio.erro;
  const visiveis = erro ? [] : grupos.filter((g) => g.itens.length > 0);
  const itens = visiveis.flatMap((g) => g.itens);
  const ativo = escolhido < itens.length ? escolhido : 0;
  const atual = itens[ativo];
  const nadaAchado = consulta !== "" && emDia && !erro && achados.length === 0;
  const semNotas = consulta === "" && digitado === "" && inicio.pronto && itens.length === 0;

  const idOpcao = (item: ItemAnotacao) => `${idLista}-${item.id}`;

  const abrir = (item: ItemAnotacao, procurado = consulta) => {
    const { to, state } = destinoDe(item, procurado);
    aoFechar();
    navigate(to, { state });
  };

  const abrirEscolhido = async () => {
    if (emDia) {
      if (atual) abrir(atual);
      return;
    }
    const { itens: novos } = await buscar(digitado).catch(() => SEM_ACHADOS);
    if (aberta.current && textoAtual.current.trim() === digitado && novos[0]) abrir(novos[0], digitado);
  };

  const irPara = (indice: number) => {
    const alvo = itens[indice];
    if (!alvo) return;
    setAtivo(indice);
    document.getElementById(idOpcao(alvo))?.scrollIntoView({ block: "nearest" });
  };

  const aoTeclar = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      irPara(ativo + 1 < itens.length ? ativo + 1 : 0);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      irPara(ativo > 0 ? ativo - 1 : itens.length - 1);
    } else if (e.key === "Enter") {
      e.preventDefault();
      abrirEscolhido();
    }
  };

  return (
    <Modal aberto aoFechar={aoFechar} titulo="Buscar nas anotações" largura="max-w-xl">
      <div className="relative">
        <Search size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-3" />
        <input
          type="text"
          role="combobox"
          aria-label="Buscar nas anotações"
          aria-autocomplete="list"
          aria-expanded={itens.length > 0}
          aria-controls={itens.length > 0 ? idLista : undefined}
          aria-activedescendant={atual ? idOpcao(atual) : undefined}
          autoComplete="off"
          spellCheck={false}
          maxLength={200}
          placeholder="Título ou qualquer palavra do texto"
          value={texto}
          onChange={(e) => {
            textoAtual.current = e.target.value;
            setTexto(e.target.value);
          }}
          onKeyDown={aoTeclar}
          className="h-12 w-full rounded-xl border border-line bg-surface pl-11 pr-3.5 text-ink placeholder:text-ink-3 focus:border-accent focus:outline-none"
        />
      </div>

      <p role="status" className="sr-only">
        {consulta && emDia && !erro ? `${total} ${total === 1 ? "resultado" : "resultados"}` : ""}
      </p>

      <div className="-mx-3 mt-3 h-[min(50dvh,26rem)] overflow-y-auto px-1">
        {erro ? (
          <div className="px-2">
            <AvisoErro texto={erro} aoTentar={consulta ? busca.recarregar : inicio.recarregar} />
          </div>
        ) : nadaAchado ? (
          <Vazio
            icone={<Search size={32} />}
            titulo={`Nada encontrado para "${consulta}".`}
            texto="Confira se a palavra está certa ou tente só um pedaço dela."
          />
        ) : semNotas ? (
          <Vazio icone={<Search size={32} />} titulo="Digite o nome de uma pasta, nota ou imagem." />
        ) : (
          <div id={idLista} role="listbox" aria-label="Anotações">
            {visiveis.map((grupo) => (
              <div key={grupo.titulo} role="group" aria-label={grupo.titulo} className="pb-2">
                <p aria-hidden="true" className="px-2 pb-1 pt-1.5 text-xs font-semibold text-ink-3">
                  {grupo.titulo}
                </p>
                {grupo.itens.map((item) => {
                  const indice = itens.indexOf(item);
                  return (
                    <div
                      key={item.id}
                      id={idOpcao(item)}
                      role="option"
                      aria-selected={indice === ativo}
                      onMouseDown={(e) => e.preventDefault()}
                      onMouseMove={() => indice !== ativo && setAtivo(indice)}
                      onClick={() => abrir(item)}
                      className={`flex cursor-pointer items-start gap-3 rounded-xl px-2 py-2 ${
                        indice === ativo ? "bg-surface-2" : ""
                      }`}
                    >
                      <Linha item={item} busca={consulta} agora={agora} />
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        )}
      </div>

      <p aria-hidden="true" className="mt-3 border-t border-line pt-3 text-xs text-ink-3 max-sm:hidden">
        ↑ ↓ para escolher, Enter para abrir, Esc para fechar
      </p>
    </Modal>
  );
}
