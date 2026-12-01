import { Materia, TurmaPedagogica } from '@/types/pedagogico';

export const DISCIPLINA_PRESET_COLORS = [
  '#3b82f6',
  '#ef4444',
  '#10b981',
  '#f59e0b',
  '#8b5cf6',
  '#ec4899',
  '#06b6d4',
  '#14b8a6',
  '#6366f1',
  '#84cc16',
] as const;

export interface DisciplinaFormPayload {
  nome: string;
  sigla?: string;
  cor?: string;
  cargaHorariaSemanal?: number;
  professorPadraoId?: string;
  professorPadraoNome?: string;
  ementa?: string;
}

/**
 * Retorna as disciplinas disponíveis para uma turma específica.
 * Se a turma tiver `disciplinasIds` configurado (não vazio), retorna essas disciplinas
 * (preservando a ordem do catálogo); caso contrário, retorna todas as disciplinas da escola.
 */
export function getDisciplinasDaTurma(
  turma: Pick<TurmaPedagogica, 'disciplinasIds'> | null | undefined,
  todasMaterias: Materia[]
): Materia[] {
  if (!turma?.disciplinasIds || turma.disciplinasIds.length === 0) {
    return todasMaterias;
  }
  const allowed = new Set(turma.disciplinasIds);
  const filtradas = todasMaterias.filter((m) => allowed.has(m.id));
  return filtradas.length > 0 ? filtradas : todasMaterias;
}

/**
 * Alterna o vínculo de uma disciplina na lista `disciplinasIds` de uma turma.
 */
export function toggleDisciplinaNaTurma(
  currentIds: string[] | undefined,
  materiaId: string,
  allMateriaIds: string[]
): string[] {
  const base =
    currentIds && currentIds.length > 0 ? [...currentIds] : [...allMateriaIds];
  if (base.includes(materiaId)) {
    return base.filter((id) => id !== materiaId);
  }
  return [...base, materiaId];
}

/**
 * Cria uma nova disciplina com sigla automática se omitida.
 */
export function createDisciplinaItem(payload: DisciplinaFormPayload): Materia {
  const nomeLimpo = payload.nome.trim();
  const siglaLimpa =
    (payload.sigla || '').trim().toUpperCase() ||
    nomeLimpo
      .replace(/[^A-Za-zÀ-ÿ0-9]/g, '')
      .slice(0, 4)
      .toUpperCase() ||
    'DISC';

  return {
    id: `mat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    nome: nomeLimpo,
    sigla: siglaLimpa,
    cor: payload.cor || DISCIPLINA_PRESET_COLORS[0],
    cargaHorariaSemanal: Math.max(1, Number(payload.cargaHorariaSemanal) || 2),
    professorPadraoId: payload.professorPadraoId || undefined,
    professorPadraoNome: payload.professorPadraoNome || undefined,
    ementa: (payload.ementa || '').trim() || undefined,
  };
}

/**
 * Atualiza uma disciplina existente no catálogo e propaga o novo nome/cor nos slots
 * da grade horária das turmas que referenciam essa disciplina.
 */
export function updateDisciplinaAndSyncTurmas(
  materias: Materia[],
  turmas: TurmaPedagogica[],
  materiaId: string,
  payload: DisciplinaFormPayload
): { updatedMaterias: Materia[]; updatedTurmas: TurmaPedagogica[] } {
  const nomeLimpo = payload.nome.trim();
  const siglaLimpa =
    (payload.sigla || '').trim().toUpperCase() ||
    nomeLimpo
      .replace(/[^A-Za-zÀ-ÿ0-9]/g, '')
      .slice(0, 4)
      .toUpperCase() ||
    'DISC';
  const novaCor = payload.cor || '#3b82f6';

  const updatedMaterias = materias.map((m) =>
    m.id === materiaId
      ? {
          ...m,
          nome: nomeLimpo,
          sigla: siglaLimpa,
          cor: novaCor,
          cargaHorariaSemanal: Math.max(1, Number(payload.cargaHorariaSemanal) || 1),
          professorPadraoId: payload.professorPadraoId || undefined,
          professorPadraoNome: payload.professorPadraoNome || undefined,
          ementa: (payload.ementa || '').trim() || undefined,
        }
      : m
  );

  const updatedTurmas = turmas.map((turma) => {
    if (!turma.gradeHoraria?.slots) return turma;
    let changed = false;
    const nextSlots = { ...turma.gradeHoraria.slots };

    for (const [key, slot] of Object.entries(nextSlots)) {
      if (!slot) continue;
      if (slot.isSubdivided && slot.subSlots) {
        const nextSubs = slot.subSlots.map((sub) => {
          if (sub.materiaId === materiaId) {
            changed = true;
            return { ...sub, materiaNome: nomeLimpo, materiaCor: novaCor };
          }
          return sub;
        }) as [typeof slot.subSlots[0], typeof slot.subSlots[1]];
        if (changed) {
          nextSlots[key] = { ...slot, subSlots: nextSubs };
        }
      } else if (slot.materiaId === materiaId) {
        changed = true;
        nextSlots[key] = { ...slot, materiaNome: nomeLimpo, materiaCor: novaCor };
      }
    }

    return changed
      ? {
          ...turma,
          gradeHoraria: {
            ...turma.gradeHoraria,
            slots: nextSlots,
          },
        }
      : turma;
  });

  return { updatedMaterias, updatedTurmas };
}
