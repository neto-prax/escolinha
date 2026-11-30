import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  getChavePadraoSegmento,
  gerarIntervalosAutomaticos,
  resolverIntervalosPadraoParaTurma,
  migrarSlotsParaNovosIntervalos,
  verificarAlinhamentoTurma,
  aplicarHorariosGlobalmenteNoSegmento,
  replicarPadroesParaAnoSeguinte,
  MapaPadroesHorarioSegmento,
} from '../utils/horariosSegmento';
import { INTERVALOS_PADRAO, TurmaPedagogica } from '../types/pedagogico';

const makeTurma = (overrides: Partial<TurmaPedagogica>): TurmaPedagogica => ({
  id: 't-1',
  nome: '1º Ano A',
  setor: 'Ensino Fundamental 1',
  anoLetivo: '2026',
  turno: 'Matutino',
  valorMensalidade: 750,
  maxAlunos: 25,
  sala: 'Sala 01',
  status: 'Ativa',
  ...overrides,
});

describe('Gerenciamento Global de Horários por Segmento e Turno', () => {
  it('deve gerar intervalos automáticos com recreio corretamente', () => {
    const ints = gerarIntervalosAutomaticos({
      inicio: '07:00',
      duracaoAula: 50,
      qtdAulas: 3,
      temRecreio: true,
      recreioAposAula: 2,
      duracaoRecreio: 20,
    });
    assert.deepEqual(ints, [
      '07:00 - 07:50',
      '07:50 - 08:40',
      '08:40 - 09:00 (Recreio)',
      '09:00 - 09:50',
    ]);
  });

  it('deve resolver padrão por Ano+Segmento+Turno com fallback para Segmento+Todos e INTERVALOS_PADRAO', () => {
    const padroes: MapaPadroesHorarioSegmento = {
      [getChavePadraoSegmento('Ensino Fundamental 1', 'Matutino', '2026')]: {
        chave: getChavePadraoSegmento('Ensino Fundamental 1', 'Matutino', '2026'),
        anoLetivo: '2026',
        setor: 'Ensino Fundamental 1',
        turno: 'Matutino',
        dias: ['Segunda', 'Terça'],
        intervalos: ['07:00 - 07:50', '07:50 - 08:40'],
        atualizadoEm: '2026-11-26',
      },
      [getChavePadraoSegmento('Educação Infantil', 'Todos', '2026')]: {
        chave: getChavePadraoSegmento('Educação Infantil', 'Todos', '2026'),
        anoLetivo: '2026',
        setor: 'Educação Infantil',
        turno: 'Todos',
        dias: ['Segunda'],
        intervalos: ['08:00 - 09:00'],
        atualizadoEm: '2026-11-26',
      },
    };

    assert.deepEqual(
      resolverIntervalosPadraoParaTurma('Ensino Fundamental 1', 'Matutino', padroes, '2026'),
      ['07:00 - 07:50', '07:50 - 08:40']
    );
    assert.deepEqual(
      resolverIntervalosPadraoParaTurma('Educação Infantil', 'Vespertino', padroes, '2026'),
      ['08:00 - 09:00']
    );
    assert.deepEqual(
      resolverIntervalosPadraoParaTurma('Ensino Médio', 'Noturno', padroes, '2026'),
      INTERVALOS_PADRAO
    );

    // Replicação anual de 2026 para 2027 sem sobrescrever 2026
    const { padroesAtualizados, totalReplicados } = replicarPadroesParaAnoSeguinte({
      padroes,
      anoOrigem: '2026',
      anoDestino: '2027',
    });
    assert.equal(totalReplicados, 2);
    assert.deepEqual(
      resolverIntervalosPadraoParaTurma('Ensino Fundamental 1', 'Matutino', padroesAtualizados, '2027'),
      ['07:00 - 07:50', '07:50 - 08:40']
    );
    assert.deepEqual(
      resolverIntervalosPadraoParaTurma('Educação Infantil', 'Matutino', padroesAtualizados, '2027'),
      ['08:00 - 09:00']
    );
  });

  it('deve aplicar horários globalmente apenas ao Segmento + Turno selecionado preservando matérias existentes', () => {
    const t1 = makeTurma({
      id: 't1',
      nome: '1º Ano A',
      setor: 'Ensino Fundamental 1',
      turno: 'Matutino',
      gradeHoraria: {
        dias: ['Segunda'],
        intervalos: ['07:30 - 08:20', '08:20 - 09:10'],
        slots: { 'Segunda_07:30 - 08:20': { materiaNome: 'Português' } },
      },
    });
    const t2 = makeTurma({
      id: 't2',
      nome: '2º Ano B',
      setor: 'Ensino Fundamental 1',
      turno: 'Vespertino',
    });
    const t3 = makeTurma({
      id: 't3',
      nome: '6º Ano A',
      setor: 'Ensino Fundamental 2',
      turno: 'Matutino',
    });

    const novos = ['07:00 - 07:50', '07:50 - 08:40'];
    const { turmasAtualizadas, totalAfetadas } = aplicarHorariosGlobalmenteNoSegmento({
      turmas: [t1, t2, t3],
      setor: 'Ensino Fundamental 1',
      turno: 'Matutino',
      novosIntervalos: novos,
    });

    assert.equal(totalAfetadas, 1);
    assert.deepEqual(turmasAtualizadas[0].gradeHoraria?.intervalos, novos);
    assert.equal(turmasAtualizadas[0].gradeHoraria?.slots['Segunda_07:00 - 07:50']?.materiaNome, 'Português');
    assert.equal(turmasAtualizadas[1].gradeHoraria, undefined);
    assert.equal(turmasAtualizadas[2].gradeHoraria, undefined);
    assert.equal(verificarAlinhamentoTurma(turmasAtualizadas[0], novos), 'no_padrao');
    assert.equal(verificarAlinhamentoTurma(turmasAtualizadas[1], novos), 'divergente');
  });

  it('deve copiar grade completa de matérias quando copiarGradeDeTurmaId for informado e aplicar a Todos os turnos', () => {
    const modelo = makeTurma({
      id: 'm1',
      nome: '1º Ano A',
      setor: 'Ensino Fundamental 1',
      turno: 'Matutino',
      gradeHoraria: {
        dias: ['Segunda'],
        intervalos: ['07:30 - 08:20'],
        slots: { 'Segunda_07:30 - 08:20': { materiaNome: 'Matemática', professorNome: 'Ana' } },
      },
    });
    const destino = makeTurma({
      id: 'd1',
      nome: '2º Ano B',
      setor: 'Ensino Fundamental 1',
      turno: 'Vespertino',
    });

    const novos = ['07:30 - 08:20', '08:20 - 09:10'];
    const { turmasAtualizadas, totalAfetadas } = aplicarHorariosGlobalmenteNoSegmento({
      turmas: [modelo, destino],
      setor: 'Ensino Fundamental 1',
      turno: 'Todos',
      novosIntervalos: novos,
      copiarGradeDeTurmaId: 'm1',
    });

    assert.equal(totalAfetadas, 2);
    assert.equal(turmasAtualizadas[1].gradeHoraria?.slots['Segunda_07:30 - 08:20']?.materiaNome, 'Matemática');
    assert.equal(migrarSlotsParaNovosIntervalos(modelo.gradeHoraria, ['08:00 - 08:50'], ['Segunda'])['Segunda_08:00 - 08:50']?.materiaNome, 'Matemática');
  });
});
