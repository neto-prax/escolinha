import {
  EscopoItemEvento,
  OrientacaoIndividualEvento,
  PrioridadeTarefaEvento,
  TarefaEventoCalendario,
} from '@/types/calendarioEscolar';

export interface ContextoUsuarioEvento {
  isGestor: boolean;
  colaboradorIds?: string[];
  colaboradorNomes?: string[];
}

export interface NovaTarefaEventoPayload {
  titulo: string;
  descricao?: string;
  escopo: EscopoItemEvento;
  responsavelId?: string;
  responsavelNome?: string;
  prazo?: string;
  prioridade?: PrioridadeTarefaEvento;
}

export interface ProgressoTarefasEvento {
  total: number;
  concluidas: number;
  pendentes: number;
  percentual: number;
}

function normalizeStr(val?: string | null): string {
  return (val || '').trim().toLowerCase();
}

export function criarTarefaEvento(
  payload: NovaTarefaEventoPayload
): TarefaEventoCalendario {
  const escopo: EscopoItemEvento =
    payload.escopo === 'individual' ? 'individual' : 'equipe';

  return {
    id: `tarefa-ev-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    titulo: payload.titulo.trim(),
    descricao: (payload.descricao || '').trim() || undefined,
    escopo,
    responsavelId:
      escopo === 'individual' ? payload.responsavelId?.trim() || undefined : undefined,
    responsavelNome:
      escopo === 'individual' ? payload.responsavelNome?.trim() || undefined : undefined,
    prazo: payload.prazo?.trim() || undefined,
    prioridade: payload.prioridade || 'media',
    concluida: false,
  };
}

export function criarOrientacaoIndividual(
  colaboradorId: string,
  colaboradorNome: string,
  texto: string
): OrientacaoIndividualEvento {
  return {
    id: `orient-ev-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    colaboradorId: colaboradorId.trim(),
    colaboradorNome: colaboradorNome.trim(),
    texto: texto.trim(),
  };
}

export function alternarConclusaoTarefaEvento(
  tarefas: TarefaEventoCalendario[],
  tarefaId: string,
  usuarioNome?: string
): TarefaEventoCalendario[] {
  return tarefas.map((t) => {
    if (t.id !== tarefaId) return t;
    const nextConcluida = !t.concluida;
    return {
      ...t,
      concluida: nextConcluida,
      concluidaPor: nextConcluida ? usuarioNome?.trim() || 'Equipe' : undefined,
      concluidaEm: nextConcluida ? new Date().toISOString() : undefined,
    };
  });
}

function pertenceAoColaborador(
  alvoId: string | undefined,
  alvoNome: string | undefined,
  contexto: ContextoUsuarioEvento
): boolean {
  const ids = new Set((contexto.colaboradorIds || []).map(normalizeStr).filter(Boolean));
  const nomes = new Set((contexto.colaboradorNomes || []).map(normalizeStr).filter(Boolean));

  const idNorm = normalizeStr(alvoId);
  const nomeNorm = normalizeStr(alvoNome);

  if (idNorm && ids.has(idNorm)) return true;
  if (nomeNorm && nomes.has(nomeNorm)) return true;
  return false;
}

/**
 * Filtra tarefas do evento conforme o perfil do usuário:
 * - Gestores (Diretor/Admin/SuperAdmin) veem todas as tarefas (Equipe e Individuais).
 * - Colaboradores veem tarefas da Equipe + apenas suas próprias tarefas Individuais.
 */
export function filtrarTarefasParaUsuario(
  tarefas: TarefaEventoCalendario[] | undefined,
  contexto: ContextoUsuarioEvento
): TarefaEventoCalendario[] {
  if (!tarefas || tarefas.length === 0) return [];
  if (contexto.isGestor) return tarefas;

  return tarefas.filter((t) => {
    if (t.escopo === 'equipe') return true;
    return pertenceAoColaborador(t.responsavelId, t.responsavelNome, contexto);
  });
}

/**
 * Filtra orientações individuais conforme o perfil do usuário:
 * - Gestores veem todas as orientações individuais.
 * - Colaboradores veem apenas orientações direcionadas a eles.
 */
export function filtrarOrientacoesIndividuaisParaUsuario(
  orientacoes: OrientacaoIndividualEvento[] | undefined,
  contexto: ContextoUsuarioEvento
): OrientacaoIndividualEvento[] {
  if (!orientacoes || orientacoes.length === 0) return [];
  if (contexto.isGestor) return orientacoes;

  return orientacoes.filter((o) =>
    pertenceAoColaborador(o.colaboradorId, o.colaboradorNome, contexto)
  );
}

export function calcularProgressoTarefasEvento(
  tarefas: TarefaEventoCalendario[] | undefined
): ProgressoTarefasEvento {
  const lista = tarefas || [];
  const total = lista.length;
  const concluidas = lista.filter((t) => t.concluida).length;
  const pendentes = total - concluidas;
  const percentual = total > 0 ? Math.round((concluidas / total) * 100) : 0;
  return { total, concluidas, pendentes, percentual };
}
