import { DEFAULT_SEDES, Sede } from '@/types/sede';

/**
 * Chaves de dados operacionais apagadas na limpeza operacional da escola
 * (alunos, turmas, valores recebidos/lançamentos, mensalidades, notas, planos, estoque, comercial).
 */
export const OPERATIONAL_DATA_KEYS = [
  'escolinha_alunos',
  'escolinha_mensalidades',
  'escolinha_turmas_v3',
  'escolinha_turmas_pedagogico_v1',
  'escolinha_turmas_excluidas_v1',
  'escolinha_lancamentos',
  'escolinha_lancamentos_v2',
  'escolinha_caixas',
  'escolinha_orcamentos',
  'escolinha_salarios',
  'escolinha_cartoes',
  'escolinha_avaliacoes_v1',
  'escolinha_pareceres_v1',
  'escolinha_notas_alunos',
  'escolinha_planos_aula_v1',
  'escolinha_professor_atividades_v1',
  'escolinha_avaliacoes_atividades_docs_v1',
  'escolinha_presencas_v1',
  'escolinha_ocorrencias_v1',
  'escolinha_ocorrencias_pedagogicas_v2',
  'escolinha_admin_responsaveis',
  'escolinha_employees',
  'escolinha_employees_v2',
  'escolinha_funcionarios',
  'escolinha_colaboradores',
  'escolinha_estoque_produtos',
  'escolinha_estoque_movimentacoes',
  'escolinha_estoque_vendas',
  'escolinha_comercial_leads_v1',
  'escolinha_comercial_metas_v1',
  'escolinha_ordens_servico',
] as const;

/**
 * Chaves operacionais cujo formato armazenado é um objeto/mapa ({}), não array ([]).
 */
export const OPERATIONAL_OBJECT_KEYS = [
  'escolinha_diario_presencas_v2',
] as const;

/**
 * Chaves de configuração do sistema que DEVEM ser preservadas na limpeza operacional.
 */
export const PRESERVED_CONFIG_KEYS = [
  'escolinha_sedes',
  'escolinha_materias_v1',
  'escolinha_config_academica_v1',
  'escolinha_documentos_escolares',
  'escolinha_formatacao_avaliacoes_v2',
  'escolinha_formatacao_atividades_v2',
  'escolinha_horarios_segmento_v1',
  'escolinha_calendario_escolar_v1',
  'escolinha_user_permissions_v2',
  'escolinha_admin_relatorio_template',
  'escolinha_school_mode_v1',
] as const;

const LEGACY_TEST_SEDE_NAMES = new Set([
  'sede principal (papagaio)',
  'sede senador',
  'papagaio',
  'senador',
]);

/**
 * Garante que sedes padrão não fiquem com nomes da escola teste ("Papagaio" / "Senador"),
 * convertendo-as para "Sede 1" e "Sede 2", enquanto preserva nomes personalizados pelo usuário.
 */
export function sanitizeDefaultSedes(sedes: Sede[] | null | undefined): Sede[] {
  if (!Array.isArray(sedes) || sedes.length === 0) {
    return DEFAULT_SEDES.map((s) => ({ ...s }));
  }

  return sedes.map((sede, idx) => {
    const lower = (sede.nome || '').trim().toLowerCase();
    if (LEGACY_TEST_SEDE_NAMES.has(lower)) {
      const numero = idx + 1;
      return {
        ...sede,
        id: sede.id === 'sede-matriz' ? 'sede-1' : sede.id === 'sede-senador' ? 'sede-2' : sede.id,
        nome: `Sede ${numero}`,
        codigo: `S${numero}`,
        endereco: '',
        cidade: '',
        estado: '',
        telefone: '',
        responsavel: '',
      };
    }
    return sede;
  });
}
