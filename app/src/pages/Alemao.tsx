import React, { useEffect, useState } from "react";
import {
  ArrowLeft,
  Sparkles,
  Trash2,
  Volume2,
  BookOpen,
  BrainCircuit,
  Loader2,
  Edit2,
  Check,
  Eye,
  Info,
  X,
  Search,
  Filter,
  BookText,
  Plus,
} from "lucide-react";
import { useNavigate } from "react-router-dom";

interface Palavra {
  id: number;
  palavra: string;
  genero: string | null;
  traducao: string;
  classe_gramatical: string;
  plural?: string | null;
  pronuncia?: string | null;
}

interface RegraGramatical {
  id: number;
  titulo: string;
  categoria: string;
  conteudo: string;
}

interface FraseIA {
  frase_completa_pt: string;
  isDesafio?: boolean;
  explicacao_gramatical?: string;
  palavras: {
    id?: number;
    palavra: string;
    conhecida: boolean;
    traducao?: string;
    lacuna?: boolean;
    dica?: string;
  }[];
}

interface HistoriaIA {
  titulo_pt: string;
  paragrafos: {
    palavra: string;
    conhecida: boolean;
    traducao?: string;
  }[][];
}

export function Alemao() {
  const navigate = useNavigate();
  const [modo, setModo] = useState<"vocabulario" | "gramatica" | "imersao">(
    "vocabulario",
  );

  const [vocabulario, setVocabulario] = useState<Palavra[]>([]);
  const [palavraRapida, setPalavraRapida] = useState("");
  const [carregandoIA, setCarregandoIA] = useState(false);
  const [editandoId, setEditandoId] = useState<number | null>(null);
  const [traducaoEditada, setTraducaoEditada] = useState("");
  const [busca, setBusca] = useState("");
  const [filtroClasse, setFiltroClasse] = useState("todos");
  const [palavraDetalhe, setPalavraDetalhe] = useState<Palavra | null>(null);

  const [regras, setRegras] = useState<RegraGramatical[]>([]);
  const [novaRegra, setNovaRegra] = useState({
    titulo: "",
    categoria: "Geral",
    conteudo: "",
  });

  const [fraseDados, setFraseDados] = useState<FraseIA | null>(null);
  const [historiaDados, setHistoriaDados] = useState<HistoriaIA | null>(null);
  const [carregandoFrase, setCarregandoFrase] = useState(false);

  const [palavraAtiva, setPalavraAtiva] = useState<number | null>(null);
  const [palavraAtivaHistoria, setPalavraAtivaHistoria] = useState<
    string | null
  >(null);
  const [revelado, setRevelado] = useState(false);

  const buscarDados = () => {
    fetch("http://localhost:8000/api/vocabulario")
      .then((res) => res.json())
      .then((dados) => setVocabulario(dados));

    fetch("http://localhost:8000/api/gramatica")
      .then((res) => res.json())
      .then((dados) => setRegras(dados));
  };

  useEffect(() => {
    buscarDados();
  }, []);

  const adicionarComIA = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!palavraRapida) return;
    setCarregandoIA(true);
    try {
      await fetch("http://localhost:8000/api/vocabulario/ia", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ palavra: palavraRapida }),
      });
      setPalavraRapida("");
      buscarDados();
    } catch (err) {
      console.error(err);
    } finally {
      setCarregandoIA(false);
    }
  };

  const salvarEdicao = async (id: number) => {
    try {
      await fetch(`http://localhost:8000/api/vocabulario/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ traducao: traducaoEditada }),
      });
      setEditandoId(null);
      buscarDados();
    } catch (err) {
      console.error(err);
    }
  };

  const deletarPalavra = async (id: number) => {
    await fetch(`http://localhost:8000/api/vocabulario/${id}`, {
      method: "DELETE",
    });
    buscarDados();
  };

  const salvarGramatica = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await fetch("http://localhost:8000/api/gramatica", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(novaRegra),
      });
      setNovaRegra({ titulo: "", categoria: "Geral", conteudo: "" });
      buscarDados();
    } catch (err) {
      console.error(err);
    }
  };

  const deletarGramatica = async (id: number) => {
    await fetch(`http://localhost:8000/api/gramatica/${id}`, {
      method: "DELETE",
    });
    buscarDados();
  };

  const gerarFraseIA = async () => {
    setCarregandoFrase(true);
    setFraseDados(null);
    setHistoriaDados(null);
    setRevelado(false);
    try {
      const res = await fetch(
        "http://localhost:8000/api/estudos/alemao/gerar-frase",
      );
      const dados = await res.json();
      if (dados.erro) alert(dados.erro);
      else setFraseDados(dados);
    } catch (err) {
      console.error(err);
    } finally {
      setCarregandoFrase(false);
    }
  };

  const gerarHistoriaIA = async () => {
    setCarregandoFrase(true);
    setFraseDados(null);
    setHistoriaDados(null);
    setRevelado(false);
    try {
      const res = await fetch(
        "http://localhost:8000/api/estudos/alemao/gerar-historia",
      );
      const dados = await res.json();
      if (dados.erro) alert(dados.erro);
      else setHistoriaDados(dados);
    } catch (err) {
      console.error(err);
    } finally {
      setCarregandoFrase(false);
    }
  };

  const lerTexto = (texto: string) => {
    const utterance = new SpeechSynthesisUtterance(texto);
    utterance.lang = "de-DE";
    window.speechSynthesis.speak(utterance);
  };

  const computarRevisao = async (qualidade: number) => {
    if (!fraseDados) return;
    const idsConhecidos = fraseDados.palavras
      .filter((p) => p.id)
      .map((p) => p.id as number);

    if (idsConhecidos.length > 0) {
      await fetch("http://localhost:8000/api/vocabulario/revisar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids_palavras: idsConhecidos, qualidade }),
      });
    }

    if (fraseDados.isDesafio) {
      setCarregandoFrase(true);
      setFraseDados(null);
      setHistoriaDados(null);
      setRevelado(false);
      try {
        const res = await fetch(
          "http://localhost:8000/api/estudos/alemao/gerar-lacuna",
        );
        const dados = await res.json();
        if (dados.erro) alert(dados.erro);
        else {
          dados.isDesafio = true;
          setFraseDados(dados);
        }
      } catch (e) {
        console.error(e);
      } finally {
        setCarregandoFrase(false);
      }
    } else {
      gerarFraseIA();
    }
  };

  const corGenero = (genero: string | null) => {
    const genLimp = genero?.toLowerCase().trim();
    if (genLimp === "der")
      return "text-[#4285F4] bg-[#4285F4]/10 border-[#4285F4]/20";
    if (genLimp === "die")
      return "text-[#D5A5A5] bg-[#FCE8E8] border-[#D5A5A5]/20";
    if (genLimp === "das")
      return "text-[#8CAC9E] bg-[#EAF1EE] border-[#8CAC9E]/20";
    return "text-[#7A6B5E] bg-[#F7EFE8] border-[#E8DED5]";
  };

  const vocabularioFiltrado = vocabulario.filter((item) => {
    const textoBusca = busca.toLowerCase();
    const matchBusca =
      item.palavra.toLowerCase().includes(textoBusca) ||
      item.traducao.toLowerCase().includes(textoBusca);
    const matchClasse =
      filtroClasse === "todos" ||
      item.classe_gramatical?.toLowerCase() === filtroClasse;
    return matchBusca && matchClasse;
  });

  return (
    <div className="min-h-screen p-8 md:p-16 font-sans relative">
      <div className="max-w-5xl mx-auto space-y-8">
        <header className="flex items-center justify-between border-b border-[#E8DED5] pb-6 flex-wrap gap-4">
          <div className="flex items-center gap-4">
            <div
              onClick={() => navigate("/estudos")}
              className="p-3 bg-white rounded-xl shadow-sm border border-[#E8DED5] cursor-pointer hover:bg-[#F7EFE8] transition-colors"
            >
              <ArrowLeft size={24} className="text-[#7A6B5E]" />
            </div>
            <div>
              <h1 className="text-4xl font-serif font-extrabold text-[#2C2420]">
                Alemão
              </h1>
              <p className="text-[#7A6B5E] font-medium mt-1">
                Imersão Inteligente
              </p>
            </div>
          </div>
        </header>

        <div className="flex gap-6 border-b border-[#E8DED5] overflow-x-auto">
          <button
            onClick={() => setModo("vocabulario")}
            className={`pb-3 whitespace-nowrap text-lg font-bold transition-colors border-b-2 flex items-center gap-2 ${modo === "vocabulario" ? "border-[#4A3E36] text-[#2C2420]" : "border-transparent text-[#A09388] hover:text-[#7A6B5E]"}`}
          >
            <BookOpen size={20} /> Banco de Palavras
          </button>
          <button
            onClick={() => setModo("gramatica")}
            className={`pb-3 whitespace-nowrap text-lg font-bold transition-colors border-b-2 flex items-center gap-2 ${modo === "gramatica" ? "border-[#8CAC9E] text-[#8CAC9E]" : "border-transparent text-[#A09388] hover:text-[#7A6B5E]"}`}
          >
            <BookText size={20} /> Gramática
          </button>
          <button
            onClick={() => setModo("imersao")}
            className={`pb-3 whitespace-nowrap text-lg font-bold transition-colors border-b-2 flex items-center gap-2 ${modo === "imersao" ? "border-[#C49363] text-[#C49363]" : "border-transparent text-[#A09388] hover:text-[#7A6B5E]"}`}
          >
            <BrainCircuit size={20} /> Imersão & Revisão
          </button>
        </div>

        {modo === "vocabulario" && (
          <div className="space-y-8 animate-in fade-in slide-in-from-bottom-2">
            <form
              onSubmit={adicionarComIA}
              className="cozy-card p-8 rounded-3xl border border-[#E8DED5] bg-gradient-to-r from-white to-[#FAF7F2] flex flex-col md:flex-row gap-4 items-center shadow-sm"
            >
              <div className="flex-1 w-full">
                <label className="text-sm font-bold text-[#7A6B5E]">
                  Escreva a palavra ou expressão em alemão
                </label>
                <input
                  type="text"
                  value={palavraRapida}
                  onChange={(e) => setPalavraRapida(e.target.value)}
                  disabled={carregandoIA}
                  className="w-full mt-2 p-4 text-lg rounded-2xl border border-[#E8DED5] bg-white text-[#2C2420] focus:outline-none focus:border-[#C49363] shadow-inner"
                  placeholder="Ex: Wie geht es Ihnen?"
                />
              </div>
              <button
                type="submit"
                disabled={carregandoIA}
                className="px-8 py-4 bg-[#4A3E36] text-[#FAF7F2] font-bold rounded-2xl hover:bg-[#2C2420] transition-all shadow-md flex items-center gap-2 w-full md:w-auto mt-6 md:mt-0 disabled:opacity-70"
              >
                {carregandoIA ? (
                  <Loader2 className="animate-spin" size={20} />
                ) : (
                  <Sparkles size={20} className="text-[#C49363]" />
                )}
                {carregandoIA ? "Desmembrando..." : "Extrair com IA"}
              </button>
            </form>

            <div className="flex flex-col md:flex-row gap-4 items-center justify-between">
              <div className="relative w-full md:w-1/2">
                <Search
                  size={20}
                  className="absolute left-4 top-1/2 -translate-y-1/2 text-[#A09388]"
                />
                <input
                  type="text"
                  value={busca}
                  onChange={(e) => setBusca(e.target.value)}
                  placeholder="Pesquisar palavra ou tradução..."
                  className="w-full pl-12 pr-4 py-3 rounded-xl border border-[#E8DED5] bg-white text-[#2C2420] focus:outline-none focus:border-[#C49363]"
                />
              </div>
              <div className="relative w-full md:w-auto">
                <Filter
                  size={20}
                  className="absolute left-4 top-1/2 -translate-y-1/2 text-[#A09388]"
                />
                <select
                  value={filtroClasse}
                  onChange={(e) => setFiltroClasse(e.target.value)}
                  className="w-full md:w-auto pl-12 pr-8 py-3 rounded-xl border border-[#E8DED5] bg-white text-[#4A3E36] font-bold focus:outline-none focus:border-[#C49363] cursor-pointer"
                >
                  <option value="todos">Todas as Classes</option>
                  <option value="substantivo">Substantivos</option>
                  <option value="verbo">Verbos</option>
                  <option value="adjetivo">Adjetivos</option>
                  <option value="expressão">Expressões</option>
                </select>
              </div>
            </div>

            {vocabularioFiltrado.length === 0 ? (
              <div className="text-center py-10 text-[#A09388] font-medium">
                Nenhum resultado encontrado.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                {vocabularioFiltrado.map((item) => (
                  <div
                    key={item.id}
                    className={`cozy-card p-5 rounded-2xl bg-white border flex justify-between items-center group transition-colors ${editandoId === item.id ? "border-[#C49363] shadow-md" : "border-[#E8DED5] hover:border-[#D8C18F]"}`}
                  >
                    <div className="flex-1 overflow-hidden">
                      <div className="flex items-center gap-2 mb-1">
                        {item.genero && (
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded border ${corGenero(item.genero)} uppercase tracking-wider`}
                          >
                            {item.genero}
                          </span>
                        )}
                        {item.classe_gramatical === "expressão" && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded border bg-[#F7EFE8] border-[#E8DED5] text-[#7A6B5E] uppercase tracking-wider">
                            EXP
                          </span>
                        )}
                        <h3
                          className="font-bold text-[#2C2420] text-lg cursor-pointer hover:text-[#C49363] transition-colors truncate"
                          onClick={() => setPalavraDetalhe(item)}
                        >
                          {item.palavra}
                        </h3>
                      </div>

                      {editandoId === item.id ? (
                        <div className="flex items-center gap-2 mt-2">
                          <input
                            autoFocus
                            type="text"
                            value={traducaoEditada}
                            onChange={(e) => setTraducaoEditada(e.target.value)}
                            onKeyDown={(e) =>
                              e.key === "Enter" && salvarEdicao(item.id)
                            }
                            className="w-full p-1 text-sm border-b-2 border-[#C49363] bg-transparent outline-none text-[#4A3E36]"
                          />
                          <button
                            onClick={() => salvarEdicao(item.id)}
                            className="text-[#8CAC9E] hover:scale-110"
                          >
                            <Check size={18} />
                          </button>
                        </div>
                      ) : (
                        <div
                          className="flex items-center gap-2 group/edit cursor-pointer mt-1"
                          onClick={() => {
                            setEditandoId(item.id);
                            setTraducaoEditada(item.traducao);
                          }}
                        >
                          <p className="text-sm text-[#7A6B5E] font-medium border-b border-transparent group-hover/edit:border-dashed group-hover/edit:border-[#7A6B5E] truncate">
                            {item.traducao}
                          </p>
                          <Edit2
                            size={12}
                            className="text-[#A09388] opacity-0 group-hover/edit:opacity-100 transition-opacity flex-shrink-0"
                          />
                        </div>
                      )}
                    </div>

                    {editandoId !== item.id && (
                      <div className="flex flex-col gap-1 ml-2 opacity-0 group-hover:opacity-100 transition-all flex-shrink-0">
                        <button
                          onClick={() => setPalavraDetalhe(item)}
                          className="p-2 text-[#8CAC9E] hover:bg-[#EAF1EE] rounded-lg"
                          title="Ver Detalhes"
                        >
                          <Info size={16} />
                        </button>
                        <button
                          onClick={() => deletarPalavra(item.id)}
                          className="p-2 text-[#D5A5A5] hover:bg-[#FCE8E8] rounded-lg"
                          title="Apagar"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {modo === "gramatica" && (
          <div className="space-y-8 animate-in fade-in slide-in-from-bottom-2">
            <form
              onSubmit={salvarGramatica}
              className="cozy-card p-8 rounded-3xl border border-[#E8DED5] bg-white shadow-sm flex flex-col gap-4"
            >
              <div className="flex flex-col md:flex-row gap-4">
                <div className="flex-1">
                  <label className="text-sm font-bold text-[#7A6B5E]">
                    Título da Regra
                  </label>
                  <input
                    required
                    type="text"
                    value={novaRegra.titulo}
                    onChange={(e) =>
                      setNovaRegra({ ...novaRegra, titulo: e.target.value })
                    }
                    className="w-full mt-1 p-3 rounded-xl border border-[#E8DED5] bg-[#FAF7F2] text-[#2C2420] focus:outline-none focus:border-[#8CAC9E]"
                    placeholder="Ex: Plural de Masculinos"
                  />
                </div>
                <div className="w-full md:w-1/3">
                  <label className="text-sm font-bold text-[#7A6B5E]">
                    Categoria
                  </label>
                  <input
                    required
                    type="text"
                    value={novaRegra.categoria}
                    onChange={(e) =>
                      setNovaRegra({ ...novaRegra, categoria: e.target.value })
                    }
                    className="w-full mt-1 p-3 rounded-xl border border-[#E8DED5] bg-[#FAF7F2] text-[#2C2420] focus:outline-none focus:border-[#8CAC9E]"
                    placeholder="Ex: Plurais, Casos..."
                  />
                </div>
              </div>
              <div>
                <label className="text-sm font-bold text-[#7A6B5E]">
                  Anotação
                </label>
                <textarea
                  required
                  rows={4}
                  value={novaRegra.conteudo}
                  onChange={(e) =>
                    setNovaRegra({ ...novaRegra, conteudo: e.target.value })
                  }
                  className="w-full mt-1 p-3 rounded-xl border border-[#E8DED5] bg-[#FAF7F2] text-[#2C2420] focus:outline-none focus:border-[#8CAC9E] resize-y"
                  placeholder="pode só adicionar 'e'&#10;der Hund, der Hunde"
                ></textarea>
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  className="px-6 py-3 bg-[#8CAC9E] text-white font-bold rounded-xl hover:bg-[#7BA192] transition-colors shadow-sm flex items-center gap-2"
                >
                  <Plus size={20} /> Salvar Regra
                </button>
              </div>
            </form>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {regras.map((regra) => (
                <div
                  key={regra.id}
                  className="cozy-card p-6 rounded-3xl bg-white border border-[#E8DED5] relative group"
                >
                  <button
                    onClick={() => deletarGramatica(regra.id)}
                    className="absolute top-4 right-4 opacity-0 group-hover:opacity-100 p-2 text-[#D5A5A5] hover:bg-[#FCE8E8] rounded-lg transition-all"
                    title="Apagar regra"
                  >
                    <Trash2 size={18} />
                  </button>
                  <span className="text-xs font-bold px-3 py-1 rounded-full bg-[#EAF1EE] text-[#8CAC9E] uppercase tracking-wider">
                    {regra.categoria}
                  </span>
                  <h3 className="font-bold text-[#2C2420] text-xl mt-3 mb-2">
                    {regra.titulo}
                  </h3>
                  <p className="text-[#7A6B5E] whitespace-pre-wrap font-medium">
                    {regra.conteudo}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

        {modo === "imersao" && (
          <div className="animate-in fade-in slide-in-from-bottom-2 flex flex-col items-center justify-center py-10">
            {!fraseDados && !historiaDados && (
              <div className="flex flex-col md:flex-row gap-4 w-full max-w-3xl justify-center flex-wrap">
                <button
                  onClick={gerarFraseIA}
                  disabled={carregandoFrase}
                  className="flex-1 px-6 py-4 bg-[#C49363] text-white font-bold rounded-2xl shadow-lg hover:bg-[#A87B51] hover:-translate-y-1 transition-all disabled:opacity-70 flex items-center justify-center gap-3"
                >
                  {carregandoFrase ? (
                    <Loader2 className="animate-spin" size={24} />
                  ) : (
                    <BookOpen size={24} />
                  )}
                  Revisão Normal
                </button>

                <button
                  onClick={async () => {
                    setCarregandoFrase(true);
                    setFraseDados(null);
                    setHistoriaDados(null);
                    setRevelado(false);
                    try {
                      const res = await fetch(
                        "http://localhost:8000/api/estudos/alemao/gerar-lacuna",
                      );
                      const dados = await res.json();
                      if (dados.erro) alert(dados.erro);
                      else {
                        dados.isDesafio = true;
                        setFraseDados(dados);
                      }
                    } catch (e) {
                      console.error(e);
                    } finally {
                      setCarregandoFrase(false);
                    }
                  }}
                  disabled={carregandoFrase}
                  className="flex-1 px-6 py-4 bg-[#4A3E36] text-[#FAF7F2] font-bold rounded-2xl shadow-lg hover:bg-[#2C2420] hover:-translate-y-1 transition-all disabled:opacity-70 flex items-center justify-center gap-3"
                >
                  {carregandoFrase ? (
                    <Loader2 className="animate-spin" size={24} />
                  ) : (
                    <BrainCircuit size={24} className="text-[#C49363]" />
                  )}
                  Desafio de Lacunas
                </button>

                <button
                  onClick={gerarHistoriaIA}
                  disabled={carregandoFrase}
                  className="flex-1 px-6 py-4 bg-[#8CAC9E] text-white font-bold rounded-2xl shadow-lg hover:bg-[#7BA192] hover:-translate-y-1 transition-all disabled:opacity-70 flex items-center justify-center gap-3"
                >
                  {carregandoFrase ? (
                    <Loader2 className="animate-spin" size={24} />
                  ) : (
                    <BookText size={24} />
                  )}
                  História Curta
                </button>
              </div>
            )}

            {historiaDados && (
              <div className="w-full max-w-3xl mt-8 cozy-card p-8 md:p-12 rounded-3xl bg-white border border-[#E8DED5] shadow-xl relative animate-in zoom-in-95 duration-300 flex flex-col">
                <div className="absolute -top-6 left-1/2 -translate-x-1/2">
                  <button
                    onClick={() => {
                      const textoBase = historiaDados.paragrafos
                        .map((p) => p.map((w) => w.palavra).join(" "))
                        .join(". ");
                      lerTexto(textoBase.replace(/ \./g, "."));
                    }}
                    className="p-4 bg-[#4A3E36] rounded-full shadow-lg text-[#FAF7F2] hover:scale-110 hover:bg-[#2C2420] transition-all ring-4 ring-[#FAF7F2]"
                  >
                    <Volume2 size={28} />
                  </button>
                </div>

                <span className="bg-[#EAF1EE] text-[#8CAC9E] px-4 py-1 rounded-full text-xs font-bold uppercase tracking-widest mb-8 self-center">
                  Leitura Guiada
                </span>

                <div className="space-y-6 text-xl md:text-2xl font-serif text-[#2C2420] leading-relaxed">
                  {historiaDados.paragrafos.map((paragrafo, pIndex) => (
                    <p key={pIndex} className="flex flex-wrap gap-x-2 gap-y-2">
                      {paragrafo.map((item, wIndex) => {
                        const idUnico = `${pIndex}-${wIndex}`;

                        if (item.conhecida)
                          return <span key={idUnico}>{item.palavra}</span>;

                        return (
                          <div
                            key={idUnico}
                            className="relative inline-block group"
                          >
                            <span
                              className="text-[#C49363] border-b-2 border-dashed border-[#C49363] cursor-help relative z-10 font-bold"
                              onClick={() =>
                                setPalavraAtivaHistoria(
                                  palavraAtivaHistoria === idUnico
                                    ? null
                                    : idUnico,
                                )
                              }
                              onMouseEnter={() =>
                                setPalavraAtivaHistoria(idUnico)
                              }
                              onMouseLeave={() => setPalavraAtivaHistoria(null)}
                            >
                              {item.palavra}
                            </span>
                            <div
                              className={`absolute bottom-full left-1/2 -translate-x-1/2 mb-3 w-max max-w-[200px] px-4 py-2 bg-[#4A3E36] text-[#FAF7F2] text-sm font-sans font-bold rounded-xl transition-all duration-200 pointer-events-none z-20 whitespace-normal ${palavraAtivaHistoria === idUnico ? "opacity-100 translate-y-0" : "opacity-0 translate-y-2"}`}
                            >
                              {item.traducao}
                              <div className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-[#4A3E36]"></div>
                            </div>
                          </div>
                        );
                      })}
                    </p>
                  ))}
                </div>

                {!revelado ? (
                  <button
                    onClick={() => setRevelado(true)}
                    className="mt-12 self-center px-6 py-3 bg-[#FAF7F2] text-[#7A6B5E] font-bold rounded-xl border border-[#E8DED5] hover:bg-[#EEDDCC] transition-colors flex items-center gap-2"
                  >
                    <Eye size={20} /> Revelar Título
                  </button>
                ) : (
                  <div className="mt-8 w-full animate-in fade-in slide-in-from-top-4 flex flex-col items-center">
                    <p className="text-2xl text-[#7A6B5E] font-bold text-center border-t border-dashed border-[#E8DED5] pt-8 w-full">
                      "{historiaDados.titulo_pt}"
                    </p>
                    <button
                      onClick={() => setHistoriaDados(null)}
                      className="mt-8 px-8 py-4 bg-[#8CAC9E] text-white font-bold rounded-2xl shadow-md hover:bg-[#7BA192] hover:-translate-y-1 transition-all"
                    >
                      Concluir Leitura
                    </button>
                  </div>
                )}
              </div>
            )}

            {fraseDados && (
              <div className="w-full max-w-2xl mt-8 cozy-card p-8 md:p-12 rounded-3xl bg-white border border-[#E8DED5] shadow-xl relative animate-in zoom-in-95 duration-300 flex flex-col items-center">
                <div className="absolute -top-6 left-1/2 -translate-x-1/2">
                  <button
                    onClick={() =>
                      lerTexto(
                        fraseDados.palavras
                          .map((p) => p.palavra)
                          .join(" ")
                          .replace(" .", "."),
                      )
                    }
                    className="p-4 bg-[#4A3E36] rounded-full shadow-lg text-[#FAF7F2] hover:scale-110 hover:bg-[#2C2420] transition-all ring-4 ring-[#FAF7F2]"
                  >
                    <Volume2 size={28} />
                  </button>
                </div>

                {fraseDados.isDesafio && (
                  <span className="bg-[#EAF1EE] text-[#8CAC9E] px-4 py-1 rounded-full text-xs font-bold uppercase tracking-widest mb-6">
                    Preencha as Lacunas
                  </span>
                )}

                <div className="mt-4 text-3xl md:text-4xl font-serif text-[#2C2420] text-center flex flex-wrap justify-center items-center gap-x-3 gap-y-6 leading-relaxed">
                  {fraseDados.palavras.map((item, index) => {
                    if (fraseDados.isDesafio && item.lacuna) {
                      return (
                        <div
                          key={index}
                          className="relative group inline-block"
                        >
                          {revelado ? (
                            <span className="text-[#8CAC9E] border-b-2 border-[#8CAC9E] font-bold px-2">
                              {item.palavra}
                            </span>
                          ) : (
                            <input
                              type="text"
                              placeholder="?"
                              className="w-24 md:w-32 bg-[#F7EFE8] border-b-4 border-[#C49363] text-center text-2xl font-bold text-[#4A3E36] focus:outline-none focus:border-[#4A3E36] pb-1 px-2 mx-1 transition-colors rounded-t-lg"
                            />
                          )}
                          {!revelado && item.dica && (
                            <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-max max-w-[200px] px-3 py-1 bg-[#EEDDCC] text-[#4A3E36] text-xs font-sans font-bold rounded-lg opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
                              Dica: {item.dica}
                              <div className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-[#EEDDCC]"></div>
                            </div>
                          )}
                        </div>
                      );
                    }

                    if (!fraseDados.isDesafio && !item.conhecida) {
                      return (
                        <div
                          key={index}
                          className="relative inline-block group"
                        >
                          <span
                            className="text-[#C49363] border-b-2 border-dashed border-[#C49363] cursor-help relative z-10 font-bold"
                            onClick={() =>
                              setPalavraAtiva(
                                palavraAtiva === index ? null : index,
                              )
                            }
                            onMouseEnter={() => setPalavraAtiva(index)}
                            onMouseLeave={() => setPalavraAtiva(null)}
                          >
                            {item.palavra}
                          </span>
                          <div
                            className={`absolute bottom-full left-1/2 -translate-x-1/2 mb-3 w-max max-w-[200px] px-4 py-2 bg-[#4A3E36] text-[#FAF7F2] text-lg font-sans font-bold rounded-xl transition-all duration-200 pointer-events-none z-20 whitespace-normal ${palavraAtiva === index ? "opacity-100 translate-y-0" : "opacity-0 translate-y-2"}`}
                          >
                            {item.traducao}
                            <div className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-[#4A3E36]"></div>
                          </div>
                        </div>
                      );
                    }

                    return <span key={index}>{item.palavra}</span>;
                  })}
                </div>

                {!revelado ? (
                  <button
                    onClick={() => setRevelado(true)}
                    className="mt-12 px-6 py-3 bg-[#FAF7F2] text-[#7A6B5E] font-bold rounded-xl border border-[#E8DED5] hover:bg-[#EEDDCC] transition-colors flex items-center gap-2"
                  >
                    <Eye size={20} />{" "}
                    {fraseDados.isDesafio
                      ? "Verificar Respostas"
                      : "Revelar Significado"}
                  </button>
                ) : (
                  <div className="mt-8 w-full animate-in fade-in slide-in-from-top-4 flex flex-col items-center">
                    {fraseDados.isDesafio &&
                      fraseDados.explicacao_gramatical && (
                        <div className="bg-[#F7EFE8] border border-[#E8DED5] p-5 rounded-2xl w-full mb-6 relative">
                          <Sparkles
                            size={20}
                            className="text-[#C49363] absolute top-5 left-5"
                          />
                          <p className="pl-8 text-[#4A3E36] font-medium leading-relaxed">
                            {fraseDados.explicacao_gramatical}
                          </p>
                        </div>
                      )}

                    <p className="text-xl text-[#7A6B5E] font-medium text-center border-t border-dashed border-[#E8DED5] pt-8 w-full">
                      "{fraseDados.frase_completa_pt}"
                    </p>

                    {!fraseDados.isDesafio ? (
                      <>
                        <p className="text-sm font-bold text-[#A09388] mt-8 mb-4 uppercase tracking-widest">
                          Como você se saiu?
                        </p>
                        <div className="grid grid-cols-3 gap-4 w-full">
                          <button
                            onClick={() => computarRevisao(1)}
                            className="py-4 rounded-2xl font-bold bg-[#FCE8E8] text-[#D5A5A5] border border-[#D5A5A5]/30 hover:brightness-95 hover:-translate-y-1 transition-all"
                          >
                            Errei
                          </button>
                          <button
                            onClick={() => computarRevisao(3)}
                            className="py-4 rounded-2xl font-bold bg-[#E8DED5] text-[#7A6B5E] border border-[#A09388]/30 hover:brightness-95 hover:-translate-y-1 transition-all"
                          >
                            Foi Bom
                          </button>
                          <button
                            onClick={() => computarRevisao(5)}
                            className="py-4 rounded-2xl font-bold bg-[#EAF1EE] text-[#8CAC9E] border border-[#8CAC9E]/30 hover:brightness-95 hover:-translate-y-1 transition-all shadow-sm"
                          >
                            Fácil
                          </button>
                        </div>
                      </>
                    ) : (
                      <button
                        onClick={() => {
                          setFraseDados(null);
                        }}
                        className="mt-8 px-8 py-4 bg-[#8CAC9E] text-white font-bold rounded-2xl shadow-md hover:bg-[#7BA192] hover:-translate-y-1 transition-all"
                      >
                        Continuar
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {palavraDetalhe && (
        <div className="fixed inset-0 bg-[#4A3E36]/40 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-in fade-in">
          <div className="bg-[#FAF7F2] p-8 rounded-3xl shadow-xl w-full max-w-sm border border-[#E8DED5] relative flex flex-col items-center text-center animate-in zoom-in-95">
            <button
              onClick={() => setPalavraDetalhe(null)}
              className="absolute top-4 right-4 text-[#A09388] hover:text-[#4A3E36] transition-colors"
            >
              <X size={24} />
            </button>
            <div className="mt-4 mb-2 flex items-center justify-center gap-2 flex-wrap">
              {palavraDetalhe.genero && (
                <span
                  className={`text-sm font-bold px-3 py-1 rounded border ${corGenero(palavraDetalhe.genero)} uppercase tracking-wider`}
                >
                  {palavraDetalhe.genero}
                </span>
              )}
              {palavraDetalhe.classe_gramatical === "expressão" && (
                <span className="text-sm font-bold px-3 py-1 rounded border bg-[#F7EFE8] border-[#E8DED5] text-[#7A6B5E] uppercase tracking-wider">
                  Expressão
                </span>
              )}
              <h2 className="text-3xl font-serif font-bold text-[#2C2420]">
                {palavraDetalhe.palavra}
              </h2>
            </div>
            {palavraDetalhe.pronuncia && (
              <p className="text-[#8CAC9E] font-medium font-mono text-sm mb-6 bg-[#EAF1EE] px-3 py-1 rounded-full">
                {palavraDetalhe.pronuncia}
              </p>
            )}
            <div className="w-full border-t border-dashed border-[#E8DED5] my-4"></div>
            {palavraDetalhe.plural && (
              <div className="w-full bg-white p-4 rounded-xl border border-[#E8DED5] mb-4">
                <p className="text-xs font-bold text-[#A09388] uppercase tracking-widest mb-1">
                  Plural
                </p>
                <p className="text-lg font-bold text-[#4A3E36]">
                  {palavraDetalhe.plural}
                </p>
              </div>
            )}
            <div className="w-full">
              <p className="text-xs font-bold text-[#A09388] uppercase tracking-widest mb-1">
                Significado
              </p>
              <p className="text-xl text-[#7A6B5E] font-medium">
                {palavraDetalhe.traducao}
              </p>
            </div>
            <button
              onClick={() =>
                lerTexto(
                  `${palavraDetalhe.genero ? palavraDetalhe.genero + " " : ""}${palavraDetalhe.palavra}`,
                )
              }
              className="mt-8 p-4 bg-[#EEDDCC] rounded-full text-[#4A3E36] hover:bg-[#E8DED5] transition-colors shadow-sm"
            >
              <Volume2 size={24} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
