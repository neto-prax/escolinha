import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  AlocacaoDemandaTurma,
  ProfessorHorarioConfig,
  contarJanelasProfessores,
  gerarHorariosAutomatico,
  isContiguoSemJanela,
} from '../utils/geradorHorariosTurmas';
import { DEFAULT_MATERIAS, INTERVALOS_PADRAO, TurmaPedagogica } from '../types/pedagogico';

const makeTurma = (id: string, nome: string): TurmaPedagogica => ({
  id,
  nome,
  setor: 'Ensino Fundamental 1',
  anoLetivo: '2026',
  turno: 'Matutino',
  valorMensalidade: 750,
  maxAlunos: 25,
  sala: `Sala ${nome}`,
  status: 'Ativa',
  gradeHoraria: {
    dias: ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta'],
    intervalos: [...INTERVALOS_PADRAO],
    slots: {},
  },
});

describe('Gerador Inteligente de Horários (Regente / Horista, Zero Janelas e Aulas Aglutinadas)', () => {
  it('deve validar contiguidade estrita sem janelas entre horários letivos', () => {
    assert.equal(isContiguoSemJanela(new Set([0, 1, 2])), true);
    assert.equal(isContiguoSemJanela(new Set([1, 2])), true);
    assert.equal(isContiguoSemJanela(new Set([0, 2])), false); // janela no índice 1
    assert.equal(isContiguoSemJanela(new Set([0, 1, 3])), false); // janela no índice 2
  });

  it('deve alocar professor horista respeitando estritamente dias/horários disponíveis, com 0 janelas e aulas aglutinadas', () => {
    const t1 = makeTurma('t1', '5º Ano A');
    const t2 = makeTurma('t2', '5º Ano B');

    const professores: ProfessorHorarioConfig[] = [
      {
        professorId: 'prof-horista',
        professorNome: 'Prof. Carlos (Horista)',
        tipoVinculo: 'horista',
        disponibilidade: {
          Segunda: ['07:30 - 08:20', '08:20 - 09:10', '09:30 - 10:20', '10:20 - 11:10'],
          Quarta: ['07:30 - 08:20', '08:20 - 09:10'],
        },
      },
      {
        professorId: 'prof-regente',
        professorNome: 'Prof. Ana (Regente)',
        tipoVinculo: 'regente',
        disponibilidade: {},
      },
    ];

    const demandas: AlocacaoDemandaTurma[] = [
      { id: 'd1', turmaId: 't1', materiaId: 'mat-2', professorId: 'prof-horista', aulasPorSemana: 4, preferirAglutinadas: true },
      { id: 'd2', turmaId: 't2', materiaId: 'mat-2', professorId: 'prof-horista', aulasPorSemana: 2, preferirAglutinadas: true },
      { id: 'd3', turmaId: 't1', materiaId: 'mat-1', professorId: 'prof-regente', aulasPorSemana: 4, preferirAglutinadas: true },
    ];

    const rel = gerarHorariosAutomatico({
      turmas: [t1, t2],
      turmaIdsAlvo: ['t1', 't2'],
      materias: DEFAULT_MATERIAS,
      professoresConfig: professores,
      demandas,
    });

    assert.equal(rel.totalAulasSolicitadas, 10);
    assert.equal(rel.totalAulasAlocadas, 10);
    assert.equal(rel.naoAlocadas.length, 0);
    assert.equal(rel.janelasDetectadas, 0);
    assert.equal(contarJanelasProfessores(rel.turmasAtualizadas), 0);
    assert.ok(rel.blocosAglutinados >= 3, 'Deve formar blocos consecutivos aglutinados');

    // Garante que o horista SÓ foi alocado em Segunda ou Quarta nos horários permitidos
    for (const turma of rel.turmasAtualizadas) {
      for (const [key, slot] of Object.entries(turma.gradeHoraria?.slots || {})) {
        if (slot.professorId === 'prof-horista') {
          const [dia, intervalo] = key.split('_');
          assert.ok(dia === 'Segunda' || dia === 'Quarta', `Dia inválido para horista: ${dia}`);
          assert.ok(
            professores[0].disponibilidade[dia].includes(intervalo),
            `Horário não permitido para horista: ${dia} ${intervalo}`
          );
        }
      }
    }
  });

  it('deve impedir janela mesmo quando o horista marca horários separados no mesmo dia (ex: 1º e 3º horário)', () => {
    const t1 = makeTurma('t1', '6º Ano A');

    const professores: ProfessorHorarioConfig[] = [
      {
        professorId: 'prof-separado',
        professorNome: 'Prof. Lucas',
        tipoVinculo: 'horista',
        disponibilidade: {
          // 07:30 - 08:20 (idx 0) e 09:30 - 10:20 (idx 2) — falta o 08:20 - 09:10 (idx 1)!
          Terça: ['07:30 - 08:20', '09:30 - 10:20'],
        },
      },
    ];

    const demandas: AlocacaoDemandaTurma[] = [
      { id: 'd1', turmaId: 't1', materiaId: 'mat-3', professorId: 'prof-separado', aulasPorSemana: 2 },
    ];

    const rel = gerarHorariosAutomatico({
      turmas: [t1],
      turmaIdsAlvo: ['t1'],
      materias: DEFAULT_MATERIAS,
      professoresConfig: professores,
      demandas,
    });

    // Como só há 2 horários não contíguos no mesmo dia, apenas 1 aula pode ser alocada sem criar janela!
    assert.equal(rel.totalAulasAlocadas, 1);
    assert.equal(rel.janelasDetectadas, 0);
    assert.equal(rel.naoAlocadas.length, 1);
    assert.equal(rel.naoAlocadas[0].faltantes, 1);
  });
});
