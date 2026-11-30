import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  createInitialBulkTurmasDraft,
  toggleSegmentSelection,
  applyBulkEditToSelected,
  countTurmasToCreate,
  buildBulkTurmasResult,
  parseLetrasInput,
} from '../utils/bulkTurmas';
import { TurmaPedagogica } from '../types/pedagogico';
import { getChavePadraoSegmento } from '../utils/horariosSegmento';

describe('Criação e Edição em Massa de Turmas', () => {
  it('deve inicializar catálogo padrão cobrindo todos os segmentos', () => {
    const drafts = createInitialBulkTurmasDraft('2026');
    assert.ok(drafts.length >= 18);
    const setores = new Set(drafts.map((d) => d.setor));
    assert.ok(setores.has('Educação Infantil'));
    assert.ok(setores.has('Ensino Fundamental 1'));
    assert.ok(setores.has('Ensino Fundamental 2'));
    assert.ok(setores.has('Ensino Médio'));
    assert.equal(drafts.every((d) => d.anoLetivo === '2026' && d.selected), true);
  });

  it('deve selecionar/desmarcar segmentos inteiros e aplicar edição em massa somente nos selecionados', () => {
    let drafts = createInitialBulkTurmasDraft('2026');
    drafts = toggleSegmentSelection(drafts, 'todos', false);
    drafts = toggleSegmentSelection(drafts, 'Ensino Fundamental 1', true);

    assert.equal(countTurmasToCreate(drafts), 5); // 1º ao 5º Ano (letra A)

    drafts = applyBulkEditToSelected(drafts, {
      turno: 'Vespertino',
      letras: parseLetrasInput('A, B'),
      maxAlunos: 30,
    });

    assert.equal(countTurmasToCreate(drafts), 10); // 5 séries x 2 letras

    const fund1 = drafts.filter((d) => d.setor === 'Ensino Fundamental 1');
    const infantil = drafts.filter((d) => d.setor === 'Educação Infantil');

    assert.equal(fund1.every((d) => d.turno === 'Vespertino' && d.maxAlunos === 30), true);
    assert.deepEqual(fund1[0].letras, ['A', 'B']);
    // Não selecionados permanecem intactos
    assert.equal(infantil.every((d) => d.turno === 'Matutino' && d.maxAlunos === 25), true);
  });

  it('deve expandir turmas selecionadas, pular duplicatas e sincronizar turmasGlobais e horários do segmento', () => {
    let drafts = createInitialBulkTurmasDraft('2026');
    drafts = toggleSegmentSelection(drafts, 'todos', false);
    drafts = toggleSegmentSelection(drafts, 'Ensino Médio', true);
    drafts = applyBulkEditToSelected(drafts, {
      letras: ['A', 'B'],
      turno: 'Matutino',
      maxAlunos: 32,
    });

    const existente: TurmaPedagogica = {
      id: 'existing-1',
      nome: '1º Ano Médio A',
      setor: 'Ensino Médio',
      anoLetivo: '2026',
      turno: 'Matutino',
      valorMensalidade: 950,
      maxAlunos: 30,
      status: 'Ativa',
      sala: '',
      gradeHoraria: { dias: [], intervalos: [], slots: {} },
    };

    const chaveHorario = getChavePadraoSegmento('Ensino Médio', 'Matutino', '2026');
    const result = buildBulkTurmasResult(
      drafts,
      [existente],
      [],
      ['1º ano médio b'],
      {
        [chaveHorario]: {
          chave: chaveHorario,
          dias: [],
          setor: 'Ensino Médio',
          turno: 'Matutino',
          anoLetivo: '2026',
          intervalos: ['07:00 - 07:50', '07:50 - 08:40'],
          atualizadoEm: '2026-01-01T00:00:00.000Z',
        },
      }
    );

    // 3 séries x 2 letras = 6, menos 1 duplicata (1º Ano Médio A) = 5 novas
    assert.equal(result.createdCount, 5);
    assert.equal(result.skippedCount, 1);
    assert.equal(result.updatedTurmasPedagogico.length, 6);
    assert.equal(result.updatedTurmasGlobais.length, 3);
    assert.deepEqual(result.updatedTurmasGlobais[0].letras, ['A', 'B']);
    assert.equal(result.updatedTurmasExcluidas.includes('1º ano médio b'), false);
    assert.deepEqual(result.createdTurmas[0].gradeHoraria.intervalos, [
      '07:00 - 07:50',
      '07:50 - 08:40',
    ]);
  });
});
