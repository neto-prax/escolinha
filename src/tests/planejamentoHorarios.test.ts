import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  HORARIOS_POR_TURNO,
  parseHorarioStartMinutes,
  getDiaSemanaFromIso,
  getHorariosDisponiveisParaPlano,
  agruparOpcoesHorario,
  ordenarPlanosPorHorario,
  agruparPlanosPorData,
} from '../utils/planejamentoHorarios';
import { INTERVALOS_PADRAO, PlanejamentoAulaItem, TurmaPedagogica } from '../types/pedagogico';

describe('Utilitários de Horários e Calendário de Planejamento de Aulas', () => {
  describe('parseHorarioStartMinutes', () => {
    it('deve converter horários válidos em minutos corretamente', () => {
      assert.equal(parseHorarioStartMinutes('07:30 - 08:20'), 450);
      assert.equal(parseHorarioStartMinutes('13:00 - 13:50'), 780);
      assert.equal(parseHorarioStartMinutes('19:20 - 20:10'), 1160);
    });

    it('deve enviar horários inválidos ou vazios para o final da ordenação', () => {
      assert.equal(parseHorarioStartMinutes(''), Number.MAX_SAFE_INTEGER);
      assert.equal(parseHorarioStartMinutes(undefined), Number.MAX_SAFE_INTEGER);
      assert.equal(parseHorarioStartMinutes('Horário livre'), Number.MAX_SAFE_INTEGER);
    });
  });

  describe('getDiaSemanaFromIso', () => {
    it('deve mapear datas ISO para o dia da semana em português', () => {
      // 2026-11-23 é Segunda-feira, 2026-11-24 é Terça-feira
      assert.equal(getDiaSemanaFromIso('2026-11-23'), 'Segunda');
      assert.equal(getDiaSemanaFromIso('2026-11-24'), 'Terça');
      assert.equal(getDiaSemanaFromIso('invalido'), null);
    });
  });

  describe('getHorariosDisponiveisParaPlano & agruparOpcoesHorario', () => {
    it('deve retornar apenas os horários do turno da turma quando ela não possuir gradeHoraria personalizada', () => {
      const turmaMatutina: TurmaPedagogica = {
        id: 't-mat',
        nome: 'Grupo 2 A',
        setor: 'Educação Infantil',
        anoLetivo: '2026',
        turno: 'Matutino',
        valorMensalidade: 650,
        maxAlunos: 15,
        sala: 'Sala 01',
        status: 'Ativa',
      };

      const opcoes = getHorariosDisponiveisParaPlano(turmaMatutina, '2026-11-24');
      assert.deepEqual(
        opcoes.map((o) => o.value),
        INTERVALOS_PADRAO
      );
      assert.deepEqual(
        agruparOpcoesHorario(opcoes).map((g) => g.grupo),
        ['Matutino']
      );

      const turmaVespertina: TurmaPedagogica = { ...turmaMatutina, id: 't-vesp', turno: 'Vespertino' };
      const opcoesVesp = getHorariosDisponiveisParaPlano(turmaVespertina, '2026-11-24');
      assert.deepEqual(
        opcoesVesp.map((o) => o.value),
        HORARIOS_POR_TURNO.Vespertino
      );

      const turmaIntegral: TurmaPedagogica = { ...turmaMatutina, id: 't-int', turno: 'Integral' };
      const opcoesInt = getHorariosDisponiveisParaPlano(turmaIntegral, '2026-11-24');
      assert.deepEqual(
        agruparOpcoesHorario(opcoesInt).map((g) => g.grupo),
        ['Matutino', 'Vespertino']
      );
    });

    it('deve retornar exclusivamente os horários da gradeHoraria da turma e sugerir a matéria do dia da semana', () => {
      const turmaComGrade: TurmaPedagogica = {
        id: 'turma-1',
        nome: '1º Ano A',
        setor: 'Ensino Fundamental 1',
        anoLetivo: '2026',
        turno: 'Matutino',
        valorMensalidade: 750,
        maxAlunos: 25,
        sala: 'Sala 05',
        status: 'Ativa',
        gradeHoraria: {
          dias: ['Segunda', 'Terça'],
          intervalos: ['07:30 - 08:20', '08:20 - 09:10'],
          slots: {
            'Terça_07:30 - 08:20': {
              materiaNome: 'Matemática',
            },
          },
        },
      };

      const opcoes = getHorariosDisponiveisParaPlano(turmaComGrade, '2026-11-24');
      assert.equal(opcoes.length, 2);
      assert.equal(opcoes[0].grupo, 'Horários da Turma');
      assert.equal(opcoes[0].value, '07:30 - 08:20');
      assert.equal(opcoes[0].materiaSugerida, 'Matemática');
      assert.equal(opcoes[0].label, '07:30 - 08:20 • Matemática');
      assert.equal(opcoes[1].value, '08:20 - 09:10');
    });

    it('deve preservar horário personalizado/legado durante edição de um plano existente', () => {
      const opcoes = getHorariosDisponiveisParaPlano(null, '2026-11-24', '07:15 - 08:05');
      assert.equal(opcoes[0].grupo, 'Personalizado');
      assert.equal(opcoes[0].value, '07:15 - 08:05');
    });
  });

  describe('ordenarPlanosPorHorario & agruparPlanosPorData', () => {
    const basePlano: Omit<PlanejamentoAulaItem, 'id' | 'dataPrevista' | 'horario' | 'titulo'> = {
      turmaId: 't1',
      turmaNome: '1º Ano A',
      disciplinaId: 'm1',
      disciplinaNome: 'Matemática',
      cicloId: 'b1',
      cicloNome: '1º Bimestre',
      conteudoProgramatico: 'Conteúdo',
      status: 'Planejada',
    };

    it('deve agrupar planos por data e ordená-los cronologicamente por horário', () => {
      const planos: PlanejamentoAulaItem[] = [
        { ...basePlano, id: 'p3', dataPrevista: '2026-11-24', horario: '13:00 - 13:50', titulo: 'Tarde' },
        { ...basePlano, id: 'p1', dataPrevista: '2026-11-24', horario: '07:30 - 08:20', titulo: 'Manhã 1' },
        { ...basePlano, id: 'p2', dataPrevista: '2026-11-24', horario: '08:20 - 09:10', titulo: 'Manhã 2' },
        { ...basePlano, id: 'p4', dataPrevista: '2026-11-25', horario: '09:30 - 10:20', titulo: 'Outro dia' },
      ];

      const agrupado = agruparPlanosPorData(planos);
      assert.equal(agrupado['2026-11-24'].length, 3);
      assert.deepEqual(
        agrupado['2026-11-24'].map((p) => p.id),
        ['p1', 'p2', 'p3']
      );
      assert.equal(agrupado['2026-11-25'].length, 1);
      assert.deepEqual(
        ordenarPlanosPorHorario([planos[0], planos[1]]).map((p) => p.id),
        ['p1', 'p3']
      );
    });
  });
});
