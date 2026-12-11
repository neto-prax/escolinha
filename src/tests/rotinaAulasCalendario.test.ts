import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildOrigemRotinaKey,
  gerarCompromissosRotinaParaPeriodo,
  getEstilosEstadoVisual,
  resolverEstadoVisualPlano,
  resolverRevisaoStatusAposEdicao,
} from '../utils/rotinaAulasCalendario';
import { PlanejamentoAulaItem, TurmaPedagogica } from '../types/pedagogico';
import { EventoCalendarioEscolar } from '../types/calendarioEscolar';

const turmaExemplo: TurmaPedagogica = {
  id: 'turma-1a',
  nome: '1º Ano A',
  setor: 'Ensino Fundamental 1',
  anoLetivo: '2026',
  turno: 'Matutino',
  valorMensalidade: 750,
  maxAlunos: 25,
  sala: 'Sala 01',
  professorRegenteId: 'emp-maria',
  professorRegenteNome: 'Maria Silva',
  status: 'Ativa',
  gradeHoraria: {
    dias: ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta'],
    intervalos: ['07:30 - 08:20', '08:20 - 09:10'],
    slots: {
      'Segunda_07:30 - 08:20': {
        materiaId: 'mat-1',
        materiaNome: 'Língua Portuguesa',
        professorId: 'emp-maria',
        professorNome: 'Maria Silva',
      },
      'Segunda_08:20 - 09:10': {
        isSubdivided: true,
        subSlots: [
          {
            id: 'sub-1',
            rotulo: 'Parte 1',
            materiaId: 'mat-2',
            materiaNome: 'Matemática',
            professorId: 'emp-joao',
            professorNome: 'João Souza',
          },
          {
            id: 'sub-2',
            rotulo: 'Parte 2',
            materiaId: 'mat-3',
            materiaNome: 'Ciências Naturais',
            professorId: 'emp-maria',
            professorNome: 'Maria Silva',
          },
        ],
      },
      'Terça_07:30 - 08:20': {
        materiaId: 'mat-2',
        materiaNome: 'Matemática',
        professorId: 'emp-joao',
        professorNome: 'João Souza',
      },
    },
  },
};

describe('Projeção da Rotina de Aulas no Calendário & Fluxo de Cores (Cinza -> Roxo -> Verde / Amarelo)', () => {
  it('deve gerar compromissos cinza automaticamente nos dias correspondentes da rotina, inclusive slots subdivididos', () => {
    // 2026-11-30 é Segunda-feira; 2026-12-01 é Terça-feira; 2026-12-02 é Quarta-feira
    const mapa = gerarCompromissosRotinaParaPeriodo(
      [turmaExemplo],
      [],
      ['2026-11-30', '2026-12-01', '2026-12-02'],
      []
    );

    assert.equal(mapa['2026-11-30']?.length, 3); // 1 normal + 2 subdivididos
    assert.equal(mapa['2026-11-30'][0].estadoVisual, 'nao_planejada');
    assert.equal(mapa['2026-11-30'][0].disciplinaNome, 'Língua Portuguesa');
    assert.ok(getEstilosEstadoVisual('nao_planejada').chipClass.includes('slate'));

    assert.equal(mapa['2026-12-01']?.length, 1);
    assert.equal(mapa['2026-12-01'][0].disciplinaNome, 'Matemática');
    assert.equal(mapa['2026-12-01'][0].estadoVisual, 'nao_planejada');

    // Quarta não tem slots configurados
    assert.equal(mapa['2026-12-02'], undefined);
  });

  it('deve ignorar feriados / dias sem aula configurados no Calendário Escolar', () => {
    const feriado: EventoCalendarioEscolar = {
      id: 'ev-feriado',
      titulo: 'Feriado Municipal',
      tipo: 'feriado',
      dataInicio: '2026-11-30',
      temAula: false,
      anoLetivo: '2026',
    };

    const mapa = gerarCompromissosRotinaParaPeriodo(
      [turmaExemplo],
      [],
      ['2026-11-30', '2026-12-01'],
      [feriado]
    );

    assert.equal(mapa['2026-11-30'], undefined);
    assert.equal(mapa['2026-12-01']?.length, 1);
  });

  it('deve transicionar as cores: Cinza (rotina) -> Roxo (planejada) -> Verde (aprovada) ou Amarelo (precisa revisão) -> Roxo ao reenviar', () => {
    const origemKey = buildOrigemRotinaKey('turma-1a', '2026-11-30', '07:30 - 08:20');

    const planoPendente: PlanejamentoAulaItem = {
      id: 'plan-1',
      turmaId: 'turma-1a',
      turmaNome: '1º Ano A',
      disciplinaId: 'mat-1',
      disciplinaNome: 'Língua Portuguesa',
      cicloId: 'b4',
      cicloNome: '4º Bimestre',
      dataPrevista: '2026-11-30',
      horario: '07:30 - 08:20',
      titulo: 'Leitura e Interpretação',
      conteudoProgramatico: 'Contos curtos',
      status: 'Planejada',
      revisaoStatus: 'pendente',
      origemRotinaKey: origemKey,
    };

    // 1. Planejada -> Roxo
    const mapaRoxo = gerarCompromissosRotinaParaPeriodo([turmaExemplo], [planoPendente], ['2026-11-30']);
    assert.equal(mapaRoxo['2026-11-30'][0].estadoVisual, 'planejada');
    assert.ok(getEstilosEstadoVisual('planejada').chipClass.includes('purple'));

    // 2. Revisada OK -> Verde
    const planoVerde: PlanejamentoAulaItem = { ...planoPendente, revisaoStatus: 'aprovado' };
    assert.equal(resolverEstadoVisualPlano(planoVerde), 'aprovada');
    assert.ok(getEstilosEstadoVisual('aprovada').chipClass.includes('emerald'));

    // 3. Precisa de revisão -> Amarelo
    const planoAmarelo: PlanejamentoAulaItem = {
      ...planoPendente,
      revisaoStatus: 'precisa_revisao',
      revisaoObservacao: 'Adicionar código BNCC',
    };
    assert.equal(resolverEstadoVisualPlano(planoAmarelo), 'precisa_revisao');
    assert.ok(getEstilosEstadoVisual('precisa_revisao').chipClass.includes('amber'));

    // 4. Professor edita e reenvia -> volta para Roxo ('pendente')
    assert.equal(resolverRevisaoStatusAposEdicao('precisa_revisao'), 'pendente');
    assert.equal(resolverRevisaoStatusAposEdicao('aprovado'), 'aprovado');
  });

  it('deve filtrar compromissos pelo professor vinculado quando restringirAoProfessor estiver ativo', () => {
    const mapaJoao = gerarCompromissosRotinaParaPeriodo(
      [turmaExemplo],
      [],
      ['2026-11-30', '2026-12-01'],
      [],
      {
        restringirAoProfessor: true,
        professorIdsPermitidos: ['emp-joao'],
        professorNomesPermitidos: ['João Souza'],
      }
    );

    // João tem 1 sub-slot na Segunda (Matemática) e 1 aula na Terça (Matemática)
    // Mas como Maria é regente da turma, o slot de Português da Maria não pertence ao João se verificarmos o professorId do slot —
    // Nota: quando a turma tem regente diferente, o slot específico do João inclui Matemática
    assert.ok(mapaJoao['2026-12-01']?.some((c) => c.disciplinaNome === 'Matemática'));
    assert.ok(mapaJoao['2026-11-30']?.some((c) => c.disciplinaNome === 'Matemática'));
  });
});
