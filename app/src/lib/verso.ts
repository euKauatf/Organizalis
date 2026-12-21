export interface Verso {
  texto: string;
  referencia: string;
  imagem: string | null;
}

export const VERSO_CHAVE = "brain-verso";

export type OrientacaoVerso = "vertical" | "horizontal";
export const ORIENTACAO_VERSO_CHAVE = "brain-verso-orientacao";

export const VERSO_PADRAO: Verso = {
  texto:
    "Porque eis que passou o inverno; a chuva cessou, e se foi.\nAparecem as flores na terra, o tempo de cantar chega, e a voz da rola ouve-se em nossa terra.",
  referencia: "Cantares 2:11–12 (ACF)",
  imagem: null,
};
