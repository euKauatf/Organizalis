export type Recorrencia = "diaria" | "semanal" | "mensal" | "anual";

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
  /** null = não repete */
  recorrencia: Recorrencia | null;
  /** true quando a próxima repetição já foi criada */
  recorrencia_gerada: boolean;
  categoria_id: number | null;
}

export interface Categoria {
  id: number;
  nome: string;
  cor: CorCategoria;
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
