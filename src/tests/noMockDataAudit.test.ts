import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  mockExpenses,
  mockEmployees,
  mockCaixas,
  mockCartoes,
} from '../data/mockData';
import { INITIAL_LEADS, INITIAL_METAS } from '../types/comercial';
import {
  filterRealAvaliacoes,
  filterRealPareceres,
  filterRealNotas,
  filterRealPlanosAula,
  filterRealTeacherActivities,
  filterRealCaixas,
  filterRealCartoes,
  filterRealMetasComerciais,
  aggregateSaidasPorOrcamento,
} from '../utils/purgeMockData';

describe('Auditoria de Remoção de Mockups & Dados Reais', () => {
  it('deve garantir que todas as coleções legadas de mockup estejam vazias', () => {
    assert.deepEqual(mockExpenses, []);
    assert.deepEqual(mockEmployees, []);
    assert.deepEqual(mockCaixas, []);
    assert.deepEqual(mockCartoes, []);
    assert.deepEqual(INITIAL_LEADS, []);
    assert.deepEqual(INITIAL_METAS, []);
  });

  it('deve filtrar registros mockup legados preservando estritamente registros reais cadastrados pelo usuário', () => {
    const avaliacoes = filterRealAvaliacoes([
      { id: '1', titulo: 'Avaliação Prática de Posicionamento Tático', disciplina: 'Futebol Tático' },
      { id: 'real-1', titulo: 'Prova Bimestral de Português', disciplina: 'Língua Portuguesa' },
    ]);
    assert.deepEqual(avaliacoes.map((a) => a.id), ['real-1']);

    const pareceres = filterRealPareceres([
      { id: '1', alunoNome: 'Gabriel Santos', disciplina: 'Futebol Tático' },
      { id: 'real-p', alunoNome: 'Ana Clara', disciplina: 'Matemática' },
    ]);
    assert.deepEqual(pareceres.map((p) => p.id), ['real-p']);

    const notas = filterRealNotas([
      { id: '2', alunoNome: 'Lucas Oliveira', disciplina: 'Futebol Tático' },
      { id: 'real-n', alunoNome: 'Pedro Henrique', disciplina: 'Ciências' },
    ]);
    assert.deepEqual(notas.map((n) => n.id), ['real-n']);

    const planos = filterRealPlanosAula([
      {
        id: 'plan-1',
        turmaId: 't1',
        turmaNome: '1º Ano A',
        disciplinaId: 'm1',
        disciplinaNome: 'Língua Portuguesa',
        cicloId: 'b1',
        cicloNome: '1º Bimestre',
        dataPrevista: '2026-09-22',
        horario: '07:30 - 08:20',
        titulo: 'Mock',
        conteudoProgramatico: 'Mock',
        status: 'Planejada',
      },
      {
        id: 'plan-179999',
        turmaId: 't1',
        turmaNome: '1º Ano A',
        disciplinaId: 'm1',
        disciplinaNome: 'Matemática',
        cicloId: 'b1',
        cicloNome: '1º Bimestre',
        dataPrevista: '2026-11-27',
        horario: '07:30 - 08:20',
        titulo: 'Aula Real',
        conteudoProgramatico: 'Real',
        status: 'Planejada',
      },
    ]);
    assert.deepEqual(planos.map((p) => p.id), ['plan-179999']);

    const atividades = filterRealTeacherActivities([
      { id: 'act-demo-1' },
      { id: 'act-real-1' },
    ]);
    assert.deepEqual(atividades.map((a) => a.id), ['act-real-1']);

    const caixas = filterRealCaixas([
      { id: 'c1', nome: 'Caixa Secretaria (Dinheiro)', saldoInicial: 500 },
      { id: 'cx-real', nome: 'Conta Corrente Escola', saldoInicial: 1200 },
    ]);
    assert.deepEqual(caixas.map((c) => c.id), ['cx-real']);

    const cartoes = filterRealCartoes([
      { id: 'cc1', nome: 'Cartão Nubank (Escola)', limite: 10000, diaFechamento: 5, diaVencimento: 12 },
      { id: 'cc-real', nome: 'Cartão Corporativo Real', limite: 5000, diaFechamento: 10, diaVencimento: 20 },
    ]);
    assert.deepEqual(cartoes.map((c) => c.id), ['cc-real']);

    const metas = filterRealMetasComerciais([
      {
        id: 'meta-2025',
        anoLetivo: '2025',
        titulo: 'Campanha de Matrículas & Rematrículas 2025',
        dataInicio: '01/10/2024',
        dataFim: '28/02/2025',
        metaMatriculasGlobal: 60,
        metaRematriculasGlobal: 140,
        ativo: true,
        observacoes: 'Meta aprovada pela diretoria para o ano letivo de 2025.',
        metasPorTurma: [],
      },
      {
        id: 'meta-real-2026',
        anoLetivo: '2026',
        titulo: 'Meta Real 2026',
        dataInicio: '01/01/2026',
        dataFim: '31/12/2026',
        metaMatriculasGlobal: 80,
        metaRematriculasGlobal: 120,
        ativo: true,
        metasPorTurma: [],
      },
    ]);
    assert.deepEqual(metas.map((m) => m.id), ['meta-real-2026']);
  });

  it('deve calcular o relatório de saídas por orçamento a partir de lançamentos e orçamentos reais', () => {
    const vazio = aggregateSaidasPorOrcamento([], []);
    assert.deepEqual(vazio, []);

    const resumo = aggregateSaidasPorOrcamento(
      [
        {
          id: 'l1',
          data: new Date('2026-11-10'),
          descricao: 'Compra papel',
          categoria: 'Pedagógico',
          valor: 350,
          tipo: 'Saída',
          status: 'Pago',
          formaPagamento: 'PIX',
          unidade: 'Matriz',
          tipoCusto: 'Variável',
        },
        {
          id: 'l2',
          data: new Date('2026-11-11'),
          descricao: 'Mensalidade recebida',
          categoria: 'Mensalidades',
          valor: 900,
          tipo: 'Entrada',
          status: 'Pago',
          formaPagamento: 'PIX',
          unidade: 'Matriz',
          tipoCusto: 'Fixo',
        },
      ],
      [
        {
          id: 'o1',
          nome: 'Teste',
          categoria: 'Pedagógico',
          valorOrcado: 0,
          valorLimite: 1000,
          mesAno: '2026-11',
        },
      ]
    );

    assert.equal(resumo.length, 1);
    assert.deepEqual(resumo[0], {
      categoria: 'Pedagógico',
      valorPrevisto: 1000,
      valorRealizado: 350,
      saldoRestante: 650,
    });
  });

  it('auditoria estática: nenhum componente de tela deve conter sementes mockup removidas', () => {
    const arquivosAuditados = [
      'src/components/pedagogico/AvaliacoesTab.tsx',
      'src/components/pedagogico/NotasTab.tsx',
      'src/components/pedagogico/PlanejamentoTab.tsx',
      'src/components/dashboard/TeacherDashboard.tsx',
      'src/pages/Financeiro.tsx',
      'src/pages/Alunos.tsx',
      'src/pages/Relatorios.tsx',
      'src/components/comercial/MetasTab.tsx',
    ];

    const padroesProibidos = [
      'const mockAvaliacoes',
      'const mockPareceres',
      'const mockNotas',
      'const DEFAULT_PLANOS',
      'const DEFAULT_INITIAL_PLANOS',
      'const DEFAULT_INITIAL_ACTIVITIES',
      'mockCaixas',
      'mockCartoes',
      'INITIAL_METAS',
      'formatCurrency(10000)',
    ];

    for (const relPath of arquivosAuditados) {
      const fullPath = path.resolve(process.cwd(), relPath);
      const content = fs.readFileSync(fullPath, 'utf-8');
      for (const padrao of padroesProibidos) {
        assert.equal(
          content.includes(padrao),
          false,
          `Encontrado resquício de mockup "${padrao}" em ${relPath}`
        );
      }
    }
  });
});
