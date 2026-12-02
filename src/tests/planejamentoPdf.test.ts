import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  agruparPlanosPorDiaNoMes,
  criarPlanejamentoExemploParaTestePdf,
  gerarHtmlPdfPlanejamento,
  isLocalPreviewEnvironment,
  ordenarPlanosParaPdf,
} from '../utils/planejamentoPdf';
import { PlanejamentoAulaItem } from '../types/pedagogico';

const planosExemplo: PlanejamentoAulaItem[] = [
  {
    id: 'p-outro-mes',
    turmaId: 't1',
    turmaNome: '1º Ano A',
    disciplinaId: 'm1',
    disciplinaNome: 'Língua Portuguesa',
    cicloId: 'b4',
    cicloNome: '4º Bimestre',
    dataPrevista: '2026-11-28',
    horario: '07:30 - 08:20',
    titulo: 'Aula de Novembro (não deve sair no PDF de Dezembro)',
    conteudoProgramatico: 'Revisão',
    status: 'Planejada',
    revisaoStatus: 'pendente',
  },
  {
    id: 'p2',
    turmaId: 't1',
    turmaNome: '1º Ano A',
    disciplinaId: 'm2',
    disciplinaNome: 'Matemática',
    cicloId: 'b4',
    cicloNome: '4º Bimestre',
    dataPrevista: '2026-12-02',
    horario: '08:20 - 09:10',
    titulo: 'Adição e Subtração',
    objetivosBncc: 'EF01MA06',
    conteudoProgramatico: 'Problemas simples com dezenas',
    tarefaCasa: 'Pág. 20',
    status: 'Planejada',
    revisaoStatus: 'aprovado',
  },
  {
    id: 'p1',
    turmaId: 't1',
    turmaNome: '1º Ano A',
    disciplinaId: 'm1',
    disciplinaNome: 'Língua Portuguesa',
    cicloId: 'b4',
    cicloNome: '4º Bimestre',
    dataPrevista: '2026-12-01',
    horario: '07:30 - 08:20',
    titulo: 'Leitura <Contos> & Interpretação',
    conteudoProgramatico: 'Roda de leitura',
    status: 'Planejada',
    revisaoStatus: 'precisa_revisao',
    revisaoObservacao: 'Detalhar metodologia',
    revisadoPor: 'Coordenação',
  },
];

describe('Gerador de PDF A4 Mensal do Planejamento (no mínimo 1 dia por folha)', () => {
  it('deve ordenar planos cronologicamente por data e horário', () => {
    const ordenados = ordenarPlanosParaPdf(planosExemplo);
    assert.equal(ordenados[0].id, 'p-outro-mes');
    assert.equal(ordenados[1].id, 'p1');
    assert.equal(ordenados[2].id, 'p2');
  });

  it('deve filtrar estritamente pelo mês de referência e agrupar em folhas separadas por dia', () => {
    const grupos = agruparPlanosPorDiaNoMes(planosExemplo, '2026-12');
    assert.equal(grupos.length, 2);
    assert.equal(grupos[0].dataIso, '2026-12-01');
    assert.equal(grupos[1].dataIso, '2026-12-02');
  });

  it('deve gerar HTML A4 mensal com uma folha (.day-sheet) por dia, quebra de página e min-height de folha A4', () => {
    const html = gerarHtmlPdfPlanejamento(planosExemplo, {
      escolaNome: 'Escola Interagir',
      mesReferencia: '2026-12',
      mesLabel: 'Dezembro de 2026',
      filtrosResumo: 'Turma: 1º Ano A',
    });

    assert.ok(html.includes('size: A4 portrait'));
    assert.ok(html.includes('page-break-after: always'));
    assert.ok(html.includes('break-after: page'));
    assert.ok(html.includes('min-height: 265mm'));
    assert.ok(html.includes('data-day="2026-12-01"'));
    assert.ok(html.includes('data-day="2026-12-02"'));
    assert.equal(html.includes('2026-11-28'), false);
    assert.ok(html.includes('Escola Interagir'));
    assert.ok(html.includes('Leitura &lt;Contos&gt; &amp; Interpretação'));
    assert.ok(html.includes('EF01MA06'));
    assert.ok(html.includes('Detalhar metodologia'));
    assert.ok(html.includes('Assinatura da Coordenação Pedagógica'));
  });

  it('deve detectar ambiente local corretamente e gerar planejamento fictício de 3 dias no mês ativo', () => {
    assert.equal(isLocalPreviewEnvironment('localhost', false), true);
    assert.equal(isLocalPreviewEnvironment('127.0.0.1', false), true);
    assert.equal(isLocalPreviewEnvironment('app.purpleedu.com.br', false), false);
    assert.equal(isLocalPreviewEnvironment('app.purpleedu.com.br', true), true);

    const exemplos = criarPlanejamentoExemploParaTestePdf('2026-12');
    const grupos = agruparPlanosPorDiaNoMes(exemplos, '2026-12');
    assert.equal(grupos.length, 3);
    assert.ok(exemplos.some((p) => p.revisaoStatus === 'aprovado'));
    assert.ok(exemplos.some((p) => p.revisaoStatus === 'pendente'));
    assert.ok(exemplos.some((p) => p.revisaoStatus === 'precisa_revisao'));
  });
});
