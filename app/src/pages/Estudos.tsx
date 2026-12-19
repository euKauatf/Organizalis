import { ArrowLeft, Code, Languages, GraduationCap } from "lucide-react";
import { useNavigate } from "react-router-dom";

export function Estudos() {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen p-8 md:p-16 font-sans relative">
      <div className="max-w-5xl mx-auto space-y-12">
        <header className="flex items-center gap-4 border-b border-[#E8DED5] pb-6">
          <div
            onClick={() => navigate("/")}
            className="p-3 bg-white rounded-xl shadow-sm border border-[#E8DED5] cursor-pointer hover:bg-[#F7EFE8] transition-colors"
          >
            <ArrowLeft size={24} className="text-[#7A6B5E]" />
          </div>
          <div>
            <h1 className="text-4xl font-serif font-extrabold text-[#2C2420]">
              Estudos
            </h1>
            <p className="text-[#7A6B5E] font-medium mt-1">
              Sua central de aprendizado e conhecimento
            </p>
          </div>
        </header>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 pt-8">
          <div
            onClick={() => navigate("/estudos/programacao")}
            className="group bg-white p-12 rounded-3xl flex flex-col items-center justify-center gap-6 cursor-pointer hover:-translate-y-2 hover:shadow-xl transition-all duration-300 border border-[#E8DED5]"
          >
            <div className="w-24 h-24 bg-[#EAF1EE] rounded-full flex items-center justify-center text-[#8CAC9E] group-hover:scale-110 transition-transform duration-300">
              <Code size={48} />
            </div>
            <div className="text-center">
              <h2 className="text-2xl font-bold text-[#3A302A]">Programação</h2>
              <p className="text-sm text-[#7A6B5E] mt-2">
                Python, Algoritmos e Lógica
              </p>
            </div>
          </div>

          <div
            onClick={() => navigate("/estudos/alemao")}
            className="group bg-white p-12 rounded-3xl flex flex-col items-center justify-center gap-6 cursor-pointer hover:-translate-y-2 hover:shadow-xl transition-all duration-300 border border-[#E8DED5]"
          >
            <div className="w-24 h-24 bg-[#FCE8E8] rounded-full flex items-center justify-center text-[#D5A5A5] group-hover:scale-110 transition-transform duration-300">
              <Languages size={48} />
            </div>
            <div className="text-center">
              <h2 className="text-2xl font-bold text-[#3A302A]">Alemão</h2>
              <p className="text-sm text-[#7A6B5E] mt-2">
                Vocabulário e Gramática
              </p>
            </div>
          </div>

          <div
            onClick={() => navigate("/estudos/faculdade")}
            className="group bg-white p-12 rounded-3xl flex flex-col items-center justify-center gap-6 cursor-pointer hover:-translate-y-2 hover:shadow-xl transition-all duration-300 border border-[#E8DED5]"
          >
            <div className="w-24 h-24 bg-[#F7EFE8] rounded-full flex items-center justify-center text-[#C49363] group-hover:scale-110 transition-transform duration-300">
              <GraduationCap size={48} />
            </div>
            <div className="text-center">
              <h2 className="text-2xl font-bold text-[#3A302A]">Faculdade</h2>
              <p className="text-sm text-[#7A6B5E] mt-2">
                Matérias e Trabalhos
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
