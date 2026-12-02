import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  alternarConclusaoTarefaEvento,
  calcularProgressoTarefasEvento,
  criarOrientacaoIndividual,
  criarTarefaEvento,
  filtrarOrientacoesIndividuaisParaUsuario,
  filtrarTarefasParaUsuario,
} from '../utils/eventosEquipeTarefas';

describe('Orientações e Tarefas (Equipe / Individual) nos Eventos do Calendário Escolar', () => {
  it('deve criar tarefas de equipe e individuais limpando responsável quando o escopo for equipe', () => {
    const tarefaEquipe = criarTarefaEvento({
      titulo: 'Organizar som do pátio',
      escopo: 'equipe',
      responsavelId: 'emp-1',
      responsavelNome: 'Maria Silva',
      prioridade: 'alta',
    });

    assert.equal(tarefaEquipe.escopo, 'equipe');
    assert.equal(tarefaEquipe.responsavelId, undefined);
    assert.equal(tarefaEquipe.responsavelNome, undefined);
    assert.equal(tarefaEquipe.concluida, false);

    const tarefaInd = criarTarefaEvento({
      titulo: 'Conferir lista de presença dos pais',
      escopo: 'individual',
      responsavelId: 'emp-2',
      responsavelNome: 'João Souza',
      prazo: '2026-12-10',
    });

    assert.equal(tarefaInd.escopo, 'individual');
    assert.equal(tarefaInd.responsavelId, 'emp-2');
    assert.equal(tarefaInd.responsavelNome, 'João Souza');
    assert.equal(tarefaInd.prazo, '2026-12-10');
  });

  it('deve alternar conclusão de tarefa gravando autor e timestamp, e calcular progresso corretamente', () => {
    const t1 = criarTarefaEvento({ titulo: 'Tarefa 1', escopo: 'equipe' });
    const t2 = criarTarefaEvento({ titulo: 'Tarefa 2', escopo: 'equipe' });

    const aposConcluir = alternarConclusaoTarefaEvento([t1, t2], t1.id, 'Prof. Maria');
    assert.equal(aposConcluir[0].concluida, true);
    assert.equal(aposConcluir[0].concluidaPor, 'Prof. Maria');
    assert.ok(aposConcluir[0].concluidaEm);

    const prog = calcularProgressoTarefasEvento(aposConcluir);
    assert.deepEqual(prog, { total: 2, concluidas: 1, pendentes: 1, percentual: 50 });

    const aposReabrir = alternarConclusaoTarefaEvento(aposConcluir, t1.id, 'Prof. Maria');
    assert.equal(aposReabrir[0].concluida, false);
    assert.equal(aposReabrir[0].concluidaPor, undefined);
    assert.equal(aposReabrir[0].concluidaEm, undefined);
  });

  it('deve restringir tarefas e orientações individuais ao destinatário enquanto gestores veem tudo', () => {
    const tEquipe = criarTarefaEvento({ titulo: 'Decorar entrada', escopo: 'equipe' });
    const tMaria = criarTarefaEvento({
      titulo: 'Preparar microfones',
      escopo: 'individual',
      responsavelId: 'emp-maria',
      responsavelNome: 'Maria Silva',
    });
    const tJoao = criarTarefaEvento({
      titulo: 'Recepcionar convidados',
      escopo: 'individual',
      responsavelId: 'emp-joao',
      responsavelNome: 'João Souza',
    });

    const oMaria = criarOrientacaoIndividual('emp-maria', 'Maria Silva', 'Chegar 30 min antes');
    const oJoao = criarOrientacaoIndividual('emp-joao', 'João Souza', 'Trazer lista impressa');

    // Gestor vê tudo
    assert.equal(filtrarTarefasParaUsuario([tEquipe, tMaria, tJoao], { isGestor: true }).length, 3);
    assert.equal(
      filtrarOrientacoesIndividuaisParaUsuario([oMaria, oJoao], { isGestor: true }).length,
      2
    );

    // Maria vê equipe + apenas sua individual
    const tarefasMaria = filtrarTarefasParaUsuario([tEquipe, tMaria, tJoao], {
      isGestor: false,
      colaboradorIds: ['emp-maria'],
      colaboradorNomes: ['Maria Silva'],
    });
    assert.deepEqual(
      tarefasMaria.map((t) => t.titulo),
      ['Decorar entrada', 'Preparar microfones']
    );

    const orientMaria = filtrarOrientacoesIndividuaisParaUsuario([oMaria, oJoao], {
      isGestor: false,
      colaboradorIds: ['emp-maria'],
      colaboradorNomes: ['Maria Silva'],
    });
    assert.equal(orientMaria.length, 1);
    assert.equal(orientMaria[0].colaboradorNome, 'Maria Silva');
  });
});
