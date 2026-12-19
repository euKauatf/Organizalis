import React, { useState, useEffect } from "react";
import {
  ArrowLeft,
  Plus,
  FolderHeart,
  FileText,
  Folder,
  Trash2,
  Save,
  Bold,
  Italic,
  Heading1,
  Heading2,
  List,
  ListOrdered,
  Minus,
} from "lucide-react";
import { useNavigate, useParams } from "react-router-dom";
import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";

interface ItemAnotacao {
  id: number;
  titulo: string;
  emoji: string;
  cor: string;
  parent_id: number | null;
  tipo: "pasta" | "arquivo";
  conteudo: string;
}

export function Anotacao() {
  const navigate = useNavigate();
  const { parentId } = useParams();

  const [itens, setItems] = useState<ItemAnotacao[]>([]);
  const [itemAtual, setItemAtual] = useState<ItemAnotacao | null>(null);
  const [salvando, setSalvando] = useState(false);

  const [modalAberto, setModalAberto] = useState(false);
  const [novoItem, setNovoItem] = useState<{
    titulo: string;
    emoji: string;
    cor: string;
    tipo: "pasta" | "arquivo";
  }>({
    titulo: "",
    emoji: "📝",
    cor: "#EAF1EE",
    tipo: "pasta",
  });

  const paletaCores = [
    { nome: "Verde Pastel", hex: "#EAF1EE" },
    { nome: "Rosa Pastel", hex: "#FCE8E8" },
    { nome: "Bege", hex: "#E8DED5" },
    { nome: "Laranja Claro", hex: "#F7EFE8" },
    { nome: "Azul Claro", hex: "#E8F0FE" },
    { nome: "Cinza", hex: "#F0F0F0" },
  ];

  const editor = useEditor({
    extensions: [StarterKit],
    content: "",
    editorProps: {
      attributes: {
        class:
          "focus:outline-none min-h-[60vh] text-[#2C2420] text-lg leading-relaxed",
      },
    },
  });

  const buscarDados = async () => {
    const url = parentId
      ? `http://localhost:8000/api/anotacoes?parent_id=${parentId}`
      : `http://localhost:8000/api/anotacoes`;

    fetch(url)
      .then((res) => res.json())
      .then((dados) => setItems(dados));

    if (parentId) {
      fetch(`http://localhost:8000/api/anotacoes/${parentId}`)
        .then((res) => res.json())
        .then((dados) => {
          setItemAtual(dados);
          if (dados.tipo === "arquivo" && editor) {
            editor.commands.setContent(dados.conteudo || "");
          }
        });
    } else {
      setItemAtual(null);
    }
  };

  useEffect(() => {
    buscarDados();
  }, [parentId]);

  useEffect(() => {
    if (itemAtual && itemAtual.tipo === "arquivo" && editor) {
      editor.commands.setContent(itemAtual.conteudo || "");
    }
  }, [itemAtual, editor]);

  const criarItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!novoItem.titulo) return;

    try {
      await fetch("http://localhost:8000/api/anotacoes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...novoItem,
          parent_id: parentId ? parseInt(parentId) : null,
        }),
      });
      setModalAberto(false);
      setNovoItem({ titulo: "", emoji: "📝", cor: "#EAF1EE", tipo: "pasta" });
      buscarDados();
    } catch (err) {
      console.error(err);
    }
  };

  const deletarItem = async (e: React.MouseEvent, id: number) => {
    e.stopPropagation();
    try {
      await fetch(`http://localhost:8000/api/anotacoes/${id}`, {
        method: "DELETE",
      });
      buscarDados();
    } catch (err) {
      console.error(err);
    }
  };

  const salvarArquivo = async () => {
    if (!itemAtual || itemAtual.tipo !== "arquivo" || !editor) return;
    setSalvando(true);
    const htmlContent = editor.getHTML();

    try {
      await fetch(`http://localhost:8000/api/anotacoes/${itemAtual.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ conteudo: htmlContent }),
      });
    } catch (err) {
      console.error(err);
    } finally {
      setTimeout(() => setSalvando(false), 800);
    }
  };

  const lidarComVoltar = () => {
    if (itemAtual && itemAtual.tipo === "arquivo") {
      salvarArquivo();
    }
    if (!itemAtual || !itemAtual.parent_id) {
      navigate(parentId ? "/anotacao" : "/");
    } else {
      navigate(`/anotacao/${itemAtual.parent_id}`);
    }
  };

  return (
    <div className="min-h-screen p-8 md:p-16 font-sans relative flex justify-center">
      <style>{`
        .ProseMirror h1 { font-family: ui-serif, Georgia, serif; font-size: 2.25rem; font-weight: bold; margin-top: 1rem; margin-bottom: 1rem; color: #2C2420; }
        .ProseMirror h2 { font-family: ui-serif, Georgia, serif; font-size: 1.5rem; font-weight: bold; margin-top: 1.5rem; margin-bottom: 0.75rem; color: #4A3E36; }
        .ProseMirror p { margin-bottom: 1rem; }
        .ProseMirror ul { list-style-type: disc; padding-left: 1.5rem; margin-bottom: 1rem; }
        .ProseMirror ol { list-style-type: decimal; padding-left: 1.5rem; margin-bottom: 1rem; }
        .ProseMirror hr { border: none; border-top: 2px solid #E8DED5; margin: 2rem 0; }
        .ProseMirror blockquote { border-left: 4px solid #C49363; padding-left: 1rem; font-style: italic; color: #7A6B5E; margin: 1rem 0; }
      `}</style>

      <div className="max-w-5xl w-full space-y-8">
        <header className="flex items-center justify-between border-b border-[#E8DED5] pb-6">
          <div className="flex items-center gap-4">
            <div
              onClick={lidarComVoltar}
              className="p-3 bg-white rounded-xl shadow-sm border border-[#E8DED5] cursor-pointer hover:bg-[#F7EFE8] transition-colors"
            >
              <ArrowLeft size={24} className="text-[#7A6B5E]" />
            </div>
            <div>
              <h1 className="text-4xl font-serif font-extrabold text-[#2C2420]">
                {itemAtual
                  ? `${itemAtual.emoji} ${itemAtual.titulo}`
                  : "Anotações"}
              </h1>
              <p className="text-[#7A6B5E] font-medium mt-1">
                {itemAtual?.tipo === "arquivo"
                  ? "Escreva usando Markdown ou a barra de ferramentas"
                  : "Seu espaço flexível para organizar a mente."}
              </p>
            </div>
          </div>

          {itemAtual?.tipo === "arquivo" && (
            <button
              onClick={salvarArquivo}
              className={`px-6 py-3 rounded-xl font-bold flex items-center gap-2 transition-all ${salvando ? "bg-[#EAF1EE] text-[#8CAC9E]" : "bg-[#C49363] text-white hover:bg-[#A87B51] shadow-sm"}`}
            >
              <Save size={20} />
              {salvando ? "Salvo!" : "Salvar Arquivo"}
            </button>
          )}
        </header>

        {itemAtual?.tipo === "arquivo" ? (
          <div className="space-y-4 animate-in fade-in slide-in-from-bottom-4">
            {editor && (
              <div className="bg-white p-2 rounded-2xl border border-[#E8DED5] shadow-sm flex flex-wrap gap-1 items-center">
                <button
                  onClick={() =>
                    editor.chain().focus().toggleHeading({ level: 1 }).run()
                  }
                  className={`p-2.5 rounded-xl hover:bg-[#FAF7F2] transition-colors ${editor.isActive("heading", { level: 1 }) ? "bg-[#F7EFE8] text-[#C49363]" : "text-[#7A6B5E]"}`}
                  title="Título 1 (#)"
                >
                  <Heading1 size={20} />
                </button>
                <button
                  onClick={() =>
                    editor.chain().focus().toggleHeading({ level: 2 }).run()
                  }
                  className={`p-2.5 rounded-xl hover:bg-[#FAF7F2] transition-colors ${editor.isActive("heading", { level: 2 }) ? "bg-[#F7EFE8] text-[#C49363]" : "text-[#7A6B5E]"}`}
                  title="Título 2 (##)"
                >
                  <Heading2 size={20} />
                </button>
                <div className="w-[1px] h-6 bg-[#E8DED5] mx-1"></div>
                <button
                  onClick={() => editor.chain().focus().toggleBold().run()}
                  className={`p-2.5 rounded-xl hover:bg-[#FAF7F2] transition-colors ${editor.isActive("bold") ? "bg-[#F7EFE8] text-[#C49363]" : "text-[#7A6B5E]"}`}
                  title="Negrito (**)"
                >
                  <Bold size={20} />
                </button>
                <button
                  onClick={() => editor.chain().focus().toggleItalic().run()}
                  className={`p-2.5 rounded-xl hover:bg-[#FAF7F2] transition-colors ${editor.isActive("italic") ? "bg-[#F7EFE8] text-[#C49363]" : "text-[#7A6B5E]"}`}
                  title="Itálico (*)"
                >
                  <Italic size={20} />
                </button>
                <div className="w-[1px] h-6 bg-[#E8DED5] mx-1"></div>
                <button
                  onClick={() =>
                    editor.chain().focus().toggleBulletList().run()
                  }
                  className={`p-2.5 rounded-xl hover:bg-[#FAF7F2] transition-colors ${editor.isActive("bulletList") ? "bg-[#F7EFE8] text-[#C49363]" : "text-[#7A6B5E]"}`}
                  title="Lista com marcadores (-)"
                >
                  <List size={20} />
                </button>
                <button
                  onClick={() =>
                    editor.chain().focus().toggleOrderedList().run()
                  }
                  className={`p-2.5 rounded-xl hover:bg-[#FAF7F2] transition-colors ${editor.isActive("orderedList") ? "bg-[#F7EFE8] text-[#C49363]" : "text-[#7A6B5E]"}`}
                  title="Lista numerada (1.)"
                >
                  <ListOrdered size={20} />
                </button>
                <div className="w-[1px] h-6 bg-[#E8DED5] mx-1"></div>
                <button
                  onClick={() =>
                    editor.chain().focus().setHorizontalRule().run()
                  }
                  className="p-2.5 rounded-xl hover:bg-[#FAF7F2] text-[#7A6B5E] transition-colors"
                  title="Linha Divisória (---)"
                >
                  <Minus size={20} />
                </button>
              </div>
            )}

            <div className="bg-white p-8 md:p-12 rounded-3xl border border-[#E8DED5] shadow-sm">
              <EditorContent editor={editor} />
            </div>

            <p className="text-xs text-[#A09388] text-center font-medium">
              💡 Dica: Você também pode usar atalhos de Markdown direto no texto
              (ex: digite{" "}
              <code className="bg-[#E8DED5]/40 px-1.5 py-0.5 rounded">#</code>{" "}
              seguido de espaço para título, ou{" "}
              <code className="bg-[#E8DED5]/40 px-1.5 py-0.5 rounded">---</code>{" "}
              para divisória).
            </p>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-6 animate-in fade-in slide-in-from-bottom-4">
              {itens.map((item) => (
                <div
                  key={item.id}
                  onClick={() => navigate(`/anotacao/${item.id}`)}
                  className="bg-white p-8 rounded-3xl border border-[#E8DED5] flex flex-col items-center justify-center gap-4 cursor-pointer hover:shadow-md transition-all group relative"
                >
                  <button
                    onClick={(e) => deletarItem(e, item.id)}
                    className="absolute top-4 right-4 text-[#D5A5A5] opacity-0 group-hover:opacity-100 hover:bg-[#FCE8E8] p-2 rounded-lg transition-all"
                  >
                    <Trash2 size={18} />
                  </button>

                  <div
                    className="w-24 h-24 rounded-full flex items-center justify-center text-4xl transition-transform group-hover:scale-110"
                    style={{ backgroundColor: item.cor }}
                  >
                    {item.emoji}
                  </div>
                  <div className="text-center">
                    <h3 className="text-xl font-bold text-[#2C2420]">
                      {item.titulo}
                    </h3>
                    <p className="text-xs text-[#A09388] font-medium mt-1 uppercase tracking-widest flex items-center justify-center gap-1">
                      {item.tipo === "pasta" ? (
                        <>
                          <Folder size={12} /> Pasta
                        </>
                      ) : (
                        <>
                          <FileText size={12} /> Arquivo
                        </>
                      )}
                    </p>
                  </div>
                </div>
              ))}

              <div
                onClick={() => setModalAberto(true)}
                className="bg-white p-8 rounded-3xl border border-dashed border-[#E8DED5] flex flex-col items-center justify-center gap-4 cursor-pointer hover:border-[#C49363] hover:bg-[#FAF7F2] transition-all group"
              >
                <div className="w-24 h-24 rounded-full flex items-center justify-center text-[#A09388] group-hover:text-[#C49363] transition-colors bg-[#FAF7F2] group-hover:bg-white border border-transparent group-hover:border-[#C49363]/30">
                  <Plus size={36} />
                </div>
                <div className="text-center mt-2">
                  <h3 className="text-xl font-bold text-[#A09388] group-hover:text-[#C49363]">
                    Novo Item
                  </h3>
                </div>
              </div>
            </div>

            {itens.length === 0 && parentId && (
              <div className="flex flex-col items-center justify-center py-10 opacity-50">
                <FolderHeart size={48} className="text-[#A09388] mb-4" />
                <p className="text-[#7A6B5E] font-medium">
                  Esta pasta está vazia.
                </p>
              </div>
            )}
          </>
        )}

        {modalAberto && (
          <div className="fixed inset-0 bg-[#4A3E36]/40 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-in fade-in">
            <div className="bg-[#FAF7F2] p-8 rounded-3xl shadow-xl w-full max-w-md border border-[#E8DED5] animate-in zoom-in-95">
              <h3 className="text-2xl font-serif font-bold text-[#2C2420] mb-6">
                Criar Novo
              </h3>

              <form onSubmit={criarItem} className="space-y-6">
                <div className="flex gap-4 p-1 bg-white rounded-xl border border-[#E8DED5]">
                  <button
                    type="button"
                    onClick={() => setNovoItem({ ...novoItem, tipo: "pasta" })}
                    className={`flex-1 py-2 rounded-lg font-bold flex items-center justify-center gap-2 transition-all ${novoItem.tipo === "pasta" ? "bg-[#F7EFE8] text-[#C49363] shadow-sm" : "text-[#A09388] hover:bg-[#FAF7F2]"}`}
                  >
                    <Folder size={18} /> Pasta
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setNovoItem({ ...novoItem, tipo: "arquivo" })
                    }
                    className={`flex-1 py-2 rounded-lg font-bold flex items-center justify-center gap-2 transition-all ${novoItem.tipo === "arquivo" ? "bg-[#F7EFE8] text-[#C49363] shadow-sm" : "text-[#A09388] hover:bg-[#FAF7F2]"}`}
                  >
                    <FileText size={18} /> Arquivo
                  </button>
                </div>

                <div className="flex gap-4">
                  <div className="w-1/4">
                    <label className="text-sm font-bold text-[#7A6B5E]">
                      Emoji
                    </label>
                    <input
                      required
                      type="text"
                      maxLength={2}
                      value={novoItem.emoji}
                      onChange={(e) =>
                        setNovoItem({ ...novoItem, emoji: e.target.value })
                      }
                      className="w-full mt-1 p-3 text-center text-2xl rounded-xl border border-[#E8DED5] bg-white focus:outline-none focus:border-[#C49363]"
                    />
                  </div>
                  <div className="flex-1">
                    <label className="text-sm font-bold text-[#7A6B5E]">
                      Título
                    </label>
                    <input
                      required
                      autoFocus
                      type="text"
                      value={novoItem.titulo}
                      onChange={(e) =>
                        setNovoItem({ ...novoItem, titulo: e.target.value })
                      }
                      className="w-full mt-1 p-4 rounded-xl border border-[#E8DED5] bg-white text-[#2C2420] focus:outline-none focus:border-[#C49363]"
                      placeholder={
                        novoItem.tipo === "pasta"
                          ? "Ex: Faculdade"
                          : "Ex: Resumo de História"
                      }
                    />
                  </div>
                </div>

                <div>
                  <label className="text-sm font-bold text-[#7A6B5E] mb-3 block">
                    Cor do Ícone
                  </label>
                  <div className="flex justify-between">
                    {paletaCores.map((cor) => (
                      <button
                        key={cor.hex}
                        type="button"
                        onClick={() =>
                          setNovoItem({ ...novoItem, cor: cor.hex })
                        }
                        style={{ backgroundColor: cor.hex }}
                        className={`w-10 h-10 rounded-full transition-transform ${novoItem.cor === cor.hex ? "ring-4 ring-[#4A3E36]/20 scale-110" : "hover:scale-110 border border-[#E8DED5]"}`}
                        title={cor.nome}
                      />
                    ))}
                  </div>
                </div>

                <div className="flex gap-3 pt-4">
                  <button
                    type="button"
                    onClick={() => setModalAberto(false)}
                    className="flex-1 py-3 rounded-xl font-bold text-[#7A6B5E] hover:bg-[#E8DED5] transition-colors"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="flex-1 py-3 rounded-xl font-bold bg-[#C49363] text-white hover:bg-[#A87B51] shadow-sm transition-colors"
                  >
                    Criar {novoItem.tipo === "pasta" ? "Pasta" : "Arquivo"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
