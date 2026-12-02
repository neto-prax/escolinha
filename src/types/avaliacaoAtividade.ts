export type CategoriaDocumentoPedagogico = 'avaliacao' | 'atividade';

export type TipoQuestaoForm =
  | 'multipla_escolha'
  | 'caixas_selecao'
  | 'verdadeiro_falso'
  | 'resposta_curta'
  | 'paragrafo'
  | 'texto_apoio';

export interface QuestaoOpcao {
  id: string;
  texto: string;
  correta?: boolean;
  imagemUrl?: string;
  imagemLarguraPx?: number;
}

export interface QuestaoItem {
  id: string;
  tipo: TipoQuestaoForm;
  enunciado: string;
  pontos?: number;
  opcoes?: QuestaoOpcao[];
  linhasResposta?: number;
  obrigatoria?: boolean;
  imagemUrl?: string;
  imagemLegenda?: string;
  imagemLarguraPct?: number;
}

export interface AvaliacaoAtividadeDocumento {
  id: string;
  categoria: CategoriaDocumentoPedagogico;
  titulo: string;
  instrucoes?: string;
  paginaInteira: boolean;
  turma: string;
  disciplina: string;
  bimestre: string;
  dataAplicacao: string;
  questoes: QuestaoItem[];
  criadoEm: string;
  atualizadoEm: string;
}

export interface FormatacaoAvaliacaoAtividadeConfig {
  mostrarCabecalho: boolean;
  nomeEscola: string;
  subtituloEscola: string;
  logoUrl?: string;
  nomeEducadorPadrao?: string;
  alinhamentoCabecalho: 'esquerda' | 'centro';
  camposAluno: {
    nome: boolean;
    turma: boolean;
    data: boolean;
    professor: boolean;
    nota: boolean;
  };
  mostrarOrientacoes: boolean;
  tituloOrientacoes: string;
  orientacoesTexto: string;
  mostrarTabelaRespostas: boolean;
  alternativasEmDuasColunas: boolean;
  mostrarBorda: boolean;
  estiloBorda: 'solid' | 'double' | 'dashed' | 'none';
  espessuraBordaPx: number;
  corBorda: string;
  corSecundaria: string;
  bordaArredondada: boolean;
  fonte: 'Arial, sans-serif' | '"Times New Roman", serif' | 'Georgia, serif' | 'Verdana, sans-serif';
  tamanhoFontePx: number;
  espacamentoLinhas: number;
  colunas: 1 | 2;
  margemMm: number;
  numeracaoQuestoes: 'Questão 01 -' | '1.' | '1)' | 'Questão 1:';
  numeracaoAlternativas: 'a)' | 'A)' | '(A)';
  mostrarRodape: boolean;
  textoRodape: string;
}

export const STORAGE_KEY_AVALIACOES_ATIVIDADES_DOCS = 'escolinha_avaliacoes_atividades_docs_v1';
export const STORAGE_KEY_FORMATACAO_AVALIACOES = 'escolinha_formatacao_avaliacoes_v2';
export const STORAGE_KEY_FORMATACAO_ATIVIDADES = 'escolinha_formatacao_atividades_v2';

export const TIPO_QUESTAO_LABELS: Record<TipoQuestaoForm, string> = {
  multipla_escolha: 'Múltipla Escolha',
  caixas_selecao: 'Caixas de Seleção',
  verdadeiro_falso: 'Verdadeiro ou Falso',
  resposta_curta: 'Resposta Curta',
  paragrafo: 'Parágrafo (Dissertativa)',
  texto_apoio: 'Texto / Bloco de Apoio',
};

export const DEFAULT_ORIENTACOES_METODOLOGICAS = [
  'Tenha em mãos todos os materiais necessários para a realização da avaliativa;',
  'Use apenas caneta a tinta azul ou preta;',
  'Leia toda a prova antes de respondê-la;',
  'Responda primeiro as questões que você não tenha dúvida;',
  'Questões objetivas rasuradas serão anuladas. Não é permitido o uso de líquido corretor;',
  'Esta avaliação não é de consulta, caso necessite, levante a mão que o professor irá atendê-lo(la);',
  'Será eliminado da avaliação o educando que for encontrado portando qualquer aparelho eletrônico, conversando ou solicitando material emprestado a algum colega.',
].join('\n');

export const DEFAULT_FORMATACAO_AVALIACAO_ATIVIDADE: FormatacaoAvaliacaoAtividadeConfig = {
  mostrarCabecalho: true,
  nomeEscola: 'Colégio Interagir',
  subtituloEscola: '',
  logoUrl: '',
  nomeEducadorPadrao: '',
  alinhamentoCabecalho: 'esquerda',
  camposAluno: {
    nome: true,
    turma: true,
    data: true,
    professor: true,
    nota: true,
  },
  mostrarOrientacoes: true,
  tituloOrientacoes: 'ORIENTAÇÕES METODOLÓGICAS:',
  orientacoesTexto: DEFAULT_ORIENTACOES_METODOLOGICAS,
  mostrarTabelaRespostas: true,
  alternativasEmDuasColunas: true,
  mostrarBorda: true,
  estiloBorda: 'solid',
  espessuraBordaPx: 2,
  corBorda: '#16a34a',
  corSecundaria: '#86c166',
  bordaArredondada: false,
  fonte: 'Arial, sans-serif',
  tamanhoFontePx: 12,
  espacamentoLinhas: 1.45,
  colunas: 1,
  margemMm: 10,
  numeracaoQuestoes: 'Questão 01 -',
  numeracaoAlternativas: 'a)',
  mostrarRodape: false,
  textoRodape: '',
};

export const DEFAULT_FORMATACAO_ATIVIDADE: FormatacaoAvaliacaoAtividadeConfig = {
  ...DEFAULT_FORMATACAO_AVALIACAO_ATIVIDADE,
  camposAluno: {
    nome: true,
    turma: true,
    data: true,
    professor: true,
    nota: false,
  },
  mostrarOrientacoes: false,
  mostrarTabelaRespostas: false,
  alternativasEmDuasColunas: false,
};
