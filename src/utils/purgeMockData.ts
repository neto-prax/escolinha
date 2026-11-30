import { PlanejamentoAulaItem } from '@/types/pedagogico';
import { Caixa, Cartao, Lancamento, Orcamento } from '@/types/finance';
import { MetaComercial } from '@/types/comercial';

const MOCK_AVALIACAO_TITULOS = new Set([
  'avaliação prática de posicionamento tático',
  'trabalho teórico: regras e ética desportiva',
  'simulado diagnóstico de coordenação motora',
]);

const MOCK_PEDAGOGICO_ALUNOS = new Set([
  'gabriel santos',
  'lucas oliveira',
  'matheus pereira',
]);

const MOCK_PEDAGOGICO_DISCIPLINAS = new Set([
  'futebol tático',
  'preparação física & tática',
  'desenvolvimento motor',
]);

const MOCK_PLANOS_IDS = new Set([
  'plan-1',
  'plan-2',
  'plan-demo-1',
  'plan-demo-2',
  'plan-demo-3',
]);

const MOCK_ACTIVITIES_IDS = new Set([
  'act-demo-1',
  'act-demo-2',
  'act-demo-3',
  'act-demo-4',
  'act-demo-5',
]);

const MOCK_CAIXAS_IDS = new Set(['c1', 'c2', 'c3']);
const MOCK_CAIXAS_NOMES = new Set([
  'caixa secretaria (dinheiro)',
  'conta banco do brasil',
  'conta nubank (pix)',
]);

const MOCK_CARTOES_IDS = new Set(['cc1', 'cc2']);
const MOCK_CARTOES_NOMES = new Set([
  'cartão nubank (escola)',
  'cartão itaú (diretoria)',
]);

export function filterRealAvaliacoes<T extends { id: string; titulo?: string; disciplina?: string }>(
  items: T[]
): T[] {
  return (items || []).filter((item) => {
    const titulo = (item.titulo || '').trim().toLowerCase();
    const disc = (item.disciplina || '').trim().toLowerCase();
    if (MOCK_AVALIACAO_TITULOS.has(titulo) && MOCK_PEDAGOGICO_DISCIPLINAS.has(disc)) {
      return false;
    }
    return true;
  });
}

export function filterRealPareceres<T extends { id: string; alunoNome?: string; disciplina?: string }>(
  items: T[]
): T[] {
  return (items || []).filter((item) => {
    const aluno = (item.alunoNome || '').trim().toLowerCase();
    const disc = (item.disciplina || '').trim().toLowerCase();
    if (MOCK_PEDAGOGICO_ALUNOS.has(aluno) && MOCK_PEDAGOGICO_DISCIPLINAS.has(disc)) {
      return false;
    }
    return true;
  });
}

export function filterRealNotas<T extends { id: string; alunoNome?: string; disciplina?: string }>(
  items: T[]
): T[] {
  return (items || []).filter((item) => {
    const aluno = (item.alunoNome || '').trim().toLowerCase();
    const disc = (item.disciplina || '').trim().toLowerCase();
    if (MOCK_PEDAGOGICO_ALUNOS.has(aluno) && MOCK_PEDAGOGICO_DISCIPLINAS.has(disc)) {
      return false;
    }
    return true;
  });
}

export function filterRealPlanosAula(items: PlanejamentoAulaItem[]): PlanejamentoAulaItem[] {
  return (items || []).filter((p) => !MOCK_PLANOS_IDS.has(p.id));
}

export function filterRealTeacherActivities<T extends { id: string }>(items: T[]): T[] {
  return (items || []).filter((a) => !MOCK_ACTIVITIES_IDS.has(a.id));
}

export function filterRealCaixas(items: Caixa[]): Caixa[] {
  return (items || []).filter((c) => {
    const nome = (c.nome || '').trim().toLowerCase();
    return !(MOCK_CAIXAS_IDS.has(c.id) && MOCK_CAIXAS_NOMES.has(nome));
  });
}

export function filterRealCartoes(items: Cartao[]): Cartao[] {
  return (items || []).filter((c) => {
    const nome = (c.nome || '').trim().toLowerCase();
    return !(MOCK_CARTOES_IDS.has(c.id) && MOCK_CARTOES_NOMES.has(nome));
  });
}

export function filterRealMetasComerciais(items: MetaComercial[]): MetaComercial[] {
  return (items || []).filter(
    (m) =>
      !(
        m.id === 'meta-2025' &&
        m.titulo === 'Campanha de Matrículas & Rematrículas 2025' &&
        m.observacoes === 'Meta aprovada pela diretoria para o ano letivo de 2025.'
      )
  );
}

export interface ResumoOrcamentoRow {
  categoria: string;
  valorPrevisto: number;
  valorRealizado: number;
  saldoRestante: number;
}

/**
 * Agrupa saídas reais por categoria/orçamento para o relatório PDF de Orçamentos,
 * substituindo os valores fixos fictícios (Marketing/Eventos/Manutenção).
 */
export function aggregateSaidasPorOrcamento(
  lancamentos: Lancamento[],
  orcamentos: Orcamento[] = []
): ResumoOrcamentoRow[] {
  const saidas = (lancamentos || []).filter((l) => l.tipo === 'Saída');
  const mapaRealizado = new Map<string, number>();

  for (const s of saidas) {
    const cat = (s.categoria || 'Sem Categoria').trim();
    mapaRealizado.set(cat, (mapaRealizado.get(cat) || 0) + Number(s.valor || 0));
  }

  const mapaPrevisto = new Map<string, number>();
  for (const o of orcamentos || []) {
    const cat = (o.categoria || 'Sem Categoria').trim();
    mapaPrevisto.set(cat, (mapaPrevisto.get(cat) || 0) + Number(o.valorLimite || 0));
  }

  const todasCategorias = Array.from(new Set([...mapaPrevisto.keys(), ...mapaRealizado.keys()])).sort((a, b) =>
    a.localeCompare(b, 'pt-BR')
  );

  return todasCategorias.map((categoria) => {
    const valorPrevisto = mapaPrevisto.get(categoria) || 0;
    const valorRealizado = mapaRealizado.get(categoria) || 0;
    return {
      categoria,
      valorPrevisto,
      valorRealizado,
      saldoRestante: valorPrevisto - valorRealizado,
    };
  });
}
