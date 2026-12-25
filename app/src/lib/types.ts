export type Frequencia = "diaria" | "semanal" | "mensal" | "anual";

export type CorCategoria = "azul" | "verde" | "roxo" | "rosa" | "laranja" | "amarelo" | "vermelho" | "cinza";

export interface Tarefa {
  id: number;
  titulo: string;
  descricao: string | null;
  data_tarefa: string;
  concluida: boolean;
  /** "14:30:00"; null = dia inteiro */
  hora_inicio: string | null;
  hora_fim: string | null;
  categoria_id: number | null;
  serie_id: number | null;
  /** A data que a série deu, mesmo que o compromisso tenha sido movido. */
  serie_data: string | null;
  /** Mudado à parte: não é mais igual ao resto da série. */
  alterada: boolean;
  /** null = não repete */
  repeticao: Repeticao | null;
}

export interface Repeticao {
  frequencia: Frequencia;
  intervalo: number;
  /** Domingo é 0; só na semanal. */
  dias_semana: number[];
  dia_mes: number;
  inicio: string;
  fim: string | null;
}

/** O que a tela manda: o dia do mês e o começo saem da data do compromisso. */
export type RepeticaoPedida = Pick<Repeticao, "frequencia" | "intervalo" | "dias_semana" | "fim">;

/** Uma série com as datas que ainda não entraram na agenda. */
export interface SeriePrevista {
  serie_id: number;
  titulo: string;
  descricao: string | null;
  hora_inicio: string | null;
  hora_fim: string | null;
  categoria_id: number | null;
  repeticao: Repeticao;
  datas: string[];
}

export interface Categoria {
  id: number;
  nome: string;
  cor: CorCategoria;
}

export interface Habito {
  id: number;
  nome: string;
  cor: CorCategoria;
  /** Domingo é 0. */
  dias_semana: number[];
  inicio: string;
  arquivado: boolean;
  /** Só os dias do período pedido. */
  feitos: string[];
}

export interface Transacao {
  id: number;
  tipo: "entrada" | "saida";
  descricao: string;
  categoria: string;
  metodo_pgto: string;
  valor: number;
  data: string;
}

export interface Meta {
  id: number;
  tipo: string;
  titulo: string;
  valor_alvo: number;
  valor_atual: number;
}

export interface GastoFixo {
  id: number;
  mes_referencia: string;
  descricao: string;
  valor_estimado: number;
  valor_pago: number;
  pago: boolean;
  data_vencimento: string;
}

export interface ResumoMensal {
  salario_mes: number;
  salario_investido: number;
  reserva_meta: number;
  reserva_emergencial: number;
}

export interface RegraDinheiro {
  id: number;
  titulo: string;
  porcentagem: number;
  tipo_alvo: string;
}

export interface ItemAnotacao {
  id: number;
  titulo: string;
  emoji: string;
  cor: string;
  parent_id: number | null;
  tipo: TipoAnotacao;
  conteudo: string | null;
  total_itens?: number;
  data_criacao?: string;
  ordem?: number | null;
  largura?: number | null;
  altura?: number | null;
  capa?: string | null;
  enquadre_x?: number | null;
  enquadre_y?: number | null;
  editado_em?: string;
  fixado_em?: string | null;
  versao?: number;
  caminho?: string[];
}

export interface VersaoAnotacao {
  id: number;
  palavras: number;
  motivo: "comum" | "corte" | "volta";
  escrita_em: string;
}

export interface InicioAnotacoes {
  fixados: ItemAnotacao[];
  recentes: ItemAnotacao[];
}

export interface AchadoAnotacao extends ItemAnotacao {
  trecho: string;
}

export interface ResultadoBusca {
  itens: AchadoAnotacao[];
  total: number;
}

export interface ItemLixeira extends ItemAnotacao {
  pasta: string | null;
  dias_restantes: number;
}

export type TipoAnotacao = "pasta" | "arquivo" | "texto" | "imagem";

export interface Palavra {
  id: number;
  palavra: string;
  genero: string | null;
  traducao: string;
  classe_gramatical: string | null;
  plural?: string | null;
  pronuncia?: string | null;
  proxima_revisao?: string | null;
  repeticoes?: number;
}

export interface RegraGramatical {
  id: number;
  titulo: string;
  categoria: string;
  conteudo: string;
}

export interface ArquivoResumo {
  id: number;
  titulo: string;
  emoji: string;
  cor: string;
  parent_id: number | null;
}

export interface CaminhoAnotacao {
  id: number;
  titulo: string;
  emoji: string;
}
