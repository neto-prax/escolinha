import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  createDisciplinaItem,
  getDisciplinasDaTurma,
  toggleDisciplinaNaTurma,
  updateDisciplinaAndSyncTurmas,
} from '../utils/disciplinasTurma';
import { DEFAULT_MATERIAS, TurmaPedagogica } from '../types/pedagogico';

describe('Criação, Edição e Vínculo de Disciplinas das Turmas', () => {
  it('deve criar disciplina com sigla automática quando omitida', () => {
    const nova = createDisciplinaItem({ nome: 'Robótica Educacional', cargaHorariaSemanal: 2 });
    assert.equal(nova.nome, 'Robótica Educacional');
    assert.equal(nova.sigla, 'ROBÓ');
    assert.equal(nova.cargaHorariaSemanal, 2);
  });

  it('deve retornar apenas as disciplinas vinculadas à turma quando disciplinasIds estiver definido', () => {
    const turmaComFiltro: TurmaPedagogica = {
      id: 't1',
      nome: '1º Ano A',
      setor: 'Ensino Fundamental 1',
      anoLetivo: '2026',
      turno: 'Matutino',
      valorMensalidade: 750,
      maxAlunos: 25,
      sala: 'Sala 1',
      status: 'Ativa',
      disciplinasIds: ['mat-1', 'mat-2'],
    };

    const filtradas = getDisciplinasDaTurma(turmaComFiltro, DEFAULT_MATERIAS);
    assert.equal(filtradas.length, 2);
    assert.deepEqual(
      filtradas.map((m) => m.id),
      ['mat-1', 'mat-2']
    );

    // Sem disciplinasIds definido, retorna todas
    const todas = getDisciplinasDaTurma({ disciplinasIds: undefined }, DEFAULT_MATERIAS);
    assert.equal(todas.length, DEFAULT_MATERIAS.length);
  });

  it('deve alternar vínculo de disciplina na turma corretamente', () => {
    const allIds = ['mat-1', 'mat-2', 'mat-3'];
    const removed = toggleDisciplinaNaTurma(['mat-1', 'mat-2'], 'mat-2', allIds);
    assert.deepEqual(removed, ['mat-1']);

    const added = toggleDisciplinaNaTurma(removed, 'mat-3', allIds);
    assert.deepEqual(added, ['mat-1', 'mat-3']);
  });

  it('deve atualizar nome e cor da disciplina e sincronizar slots da grade horária das turmas', () => {
    const turma: TurmaPedagogica = {
      id: 't1',
      nome: '2º Ano A',
      setor: 'Ensino Fundamental 1',
      anoLetivo: '2026',
      turno: 'Matutino',
      valorMensalidade: 750,
      maxAlunos: 25,
      sala: 'Sala 2',
      status: 'Ativa',
      gradeHoraria: {
        dias: ['Segunda'],
        intervalos: ['07:30 - 08:20'],
        slots: {
          'Segunda_07:30 - 08:20': {
            materiaId: 'mat-2',
            materiaNome: 'Matemática',
            materiaCor: '#ef4444',
          },
        },
      },
    };

    const { updatedMaterias, updatedTurmas } = updateDisciplinaAndSyncTurmas(
      DEFAULT_MATERIAS,
      [turma],
      'mat-2',
      { nome: 'Matemática Aplicada', sigla: 'MATA', cor: '#14b8a6', cargaHorariaSemanal: 6 }
    );

    const matEditada = updatedMaterias.find((m) => m.id === 'mat-2');
    assert.equal(matEditada?.nome, 'Matemática Aplicada');
    assert.equal(matEditada?.sigla, 'MATA');
    assert.equal(matEditada?.cor, '#14b8a6');

    const slotAtualizado = updatedTurmas[0].gradeHoraria?.slots['Segunda_07:30 - 08:20'];
    assert.equal(slotAtualizado?.materiaNome, 'Matemática Aplicada');
    assert.equal(slotAtualizado?.materiaCor, '#14b8a6');
  });
});
