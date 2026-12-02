import {
  DIAS_SEMANA_PADRAO,
  GradeHoraria,
  INTERVALOS_PADRAO,
  Materia,
  TurmaPedagogica,
} from '@/types/pedagogico';
import { parseHorarioStartMinutes } from '@/utils/planejamentoHorarios';

export type TipoVinculoProfessor = 'regente' | 'horista';

export interface ProfessorHorarioConfig {
  professorId: string;
  professorNome: string;
  tipoVinculo: TipoVinculoProfessor;
  /** Usado quando tipoVinculo === 'horista': mapa diaSemana -> intervalos permitidos */
  disponibilidade: Record<string, string[]>;
}

export interface AlocacaoDemandaTurma {
  id: string;
  turmaId: string;
  materiaId: string;
  professorId: string;
  aulasPorSemana: number;
  preferirAglutinadas?: boolean;
}

export interface PendenciaAlocacao {
  turmaId: string;
  turmaNome: string;
  materiaNome: string;
  professorNome: string;
  faltantes: number;
  motivo: string;
}

export interface RelatorioGeracaoHorarios {
  turmasAtualizadas: TurmaPedagogica[];
  totalAulasSolicitadas: number;
  totalAulasAlocadas: number;
  naoAlocadas: PendenciaAlocacao[];
  janelasDetectadas: number;
  blocosAglutinados: number;
}

export const STORAGE_KEY_PROFESSORES_HORARIO_CONFIG = 'escolinha_professores_horario_config_v1';
export const STORAGE_KEY_DEMANDAS_HORARIO_TURMAS = 'escolinha_demandas_horario_turmas_v1';

/**
 * Identifica se um intervalo representa recreio/intervalo (duração <= 25 min ou palavra-chave).
 */
export function isIntervaloRecreio(intervalo: string): boolean {
  const lower = intervalo.trim().toLowerCase();
  if (lower.includes('recreio') || lower.includes('intervalo') || lower.includes('lanche')) {
    return true;
  }
  const match = intervalo.match(/(\d{1,2}):(\d{2})\s*[-–àa]\s*(\d{1,2}):(\d{2})/);
  if (!match) return false;
  const start = parseInt(match[1], 10) * 60 + parseInt(match[2], 10);
  const end = parseInt(match[3], 10) * 60 + parseInt(match[4], 10);
  const duracao = end - start;
  return duracao > 0 && duracao <= 25;
}

/**
 * Retorna apenas os intervalos letivos (excluindo recreio/intervalo) em ordem cronológica.
 */
export function getIntervalosLetivos(intervalos: string[]): string[] {
  return [...intervalos]
    .filter((i) => i.trim().length > 0 && !isIntervaloRecreio(i))
    .sort((a, b) => parseHorarioStartMinutes(a) - parseHorarioStartMinutes(b));
}

/**
 * Verifica se o conjunto de índices letivos ocupados por um professor em um dia é estritamente contíguo
 * (sem nenhum horário livre / janela entre a primeira e a última aula do dia).
 */
export function isContiguoSemJanela(indices: Set<number>): boolean {
  if (indices.size <= 1) return true;
  let min = Infinity;
  let max = -Infinity;
  for (const idx of indices) {
    if (idx < min) min = idx;
    if (idx > max) max = idx;
  }
  return max - min + 1 === indices.size;
}

/**
 * Audita quantas janelas (horários livres entre aulas) existem para todos os professores
 * em um conjunto de turmas.
 */
export function contarJanelasProfessores(
  turmas: TurmaPedagogica[],
  dias: string[] = DIAS_SEMANA_PADRAO
): number {
  let totalJanelas = 0;

  // Coleta todos os intervalos letivos globais ordenados
  const intervalosSet = new Set<string>();
  turmas.forEach((t) => {
    const lista =
      t.gradeHoraria?.intervalos && t.gradeHoraria.intervalos.length > 0
        ? t.gradeHoraria.intervalos
        : INTERVALOS_PADRAO;
    getIntervalosLetivos(lista).forEach((i) => intervalosSet.add(i));
  });
  const intervalosGlobais = Array.from(intervalosSet).sort(
    (a, b) => parseHorarioStartMinutes(a) - parseHorarioStartMinutes(b)
  );
  const idxMap = new Map<string, number>(intervalosGlobais.map((i, idx) => [i, idx]));

  for (const dia of dias) {
    const porProfessor = new Map<string, Set<number>>();

    for (const turma of turmas) {
      const slots = turma.gradeHoraria?.slots || {};
      for (const [intervalo, idx] of idxMap.entries()) {
        const slot = slots[`${dia}_${intervalo}`];
        if (!slot) continue;
        const profIds: string[] = [];
        if (slot.isSubdivided && slot.subSlots) {
          slot.subSlots.forEach((s) => {
            if (s?.professorId) profIds.push(String(s.professorId));
          });
        } else if (slot.professorId) {
          profIds.push(String(slot.professorId));
        }

        for (const pId of profIds) {
          if (!porProfessor.has(pId)) porProfessor.set(pId, new Set());
          porProfessor.get(pId)!.add(idx);
        }
      }
    }

    for (const indices of porProfessor.values()) {
      if (indices.size <= 1) continue;
      const arr = Array.from(indices);
      const min = Math.min(...arr);
      const max = Math.max(...arr);
      const span = max - min + 1;
      totalJanelas += Math.max(0, span - indices.size);
    }
  }

  return totalJanelas;
}

/**
 * Conta quantos pares consecutivos (aulas aglutinadas) da mesma turma + disciplina + professor
 * existem na grade gerada.
 */
export function contarBlocosAglutinados(
  turmas: TurmaPedagogica[],
  dias: string[] = DIAS_SEMANA_PADRAO
): number {
  let paresAglutinados = 0;

  for (const turma of turmas) {
    const intervalos = getIntervalosLetivos(
      turma.gradeHoraria?.intervalos && turma.gradeHoraria.intervalos.length > 0
        ? turma.gradeHoraria.intervalos
        : INTERVALOS_PADRAO
    );
    const slots = turma.gradeHoraria?.slots || {};

    for (const dia of dias) {
      for (let i = 0; i < intervalos.length - 1; i++) {
        const s1 = slots[`${dia}_${intervalos[i]}`];
        const s2 = slots[`${dia}_${intervalos[i + 1]}`];
        if (
          s1 &&
          s2 &&
          s1.materiaId &&
          s1.materiaId === s2.materiaId &&
          s1.professorId &&
          s1.professorId === s2.professorId
        ) {
          paresAglutinados += 1;
        }
      }
    }
  }

  return paresAglutinados;
}

/**
 * Gera automaticamente a grade horária das turmas selecionadas respeitando:
 * 1. Disponibilidade estrita de dias e horários para professores horistas (regentes podem qualquer horário letivo);
 * 2. Zero conflitos de professor ou turma no mesmo dia/horário;
 * 3. REGRA ESTRITA: nenhum professor pode ter horário livre (janela) entre suas aulas no mesmo dia;
 * 4. PREFERÊNCIA: aglutinar (geminar) aulas da mesma disciplina/professor em blocos consecutivos sempre que possível.
 */
export function gerarHorariosAutomatico(params: {
  turmas: TurmaPedagogica[];
  turmaIdsAlvo: string[];
  materias: Materia[];
  professoresConfig: ProfessorHorarioConfig[];
  demandas: AlocacaoDemandaTurma[];
  preservarHorariosExistentes?: boolean;
}): RelatorioGeracaoHorarios {
  const {
    turmas,
    turmaIdsAlvo,
    materias,
    professoresConfig,
    demandas,
    preservarHorariosExistentes = false,
  } = params;

  const alvoSet = new Set(turmaIdsAlvo);
  const profConfigMap = new Map<string, ProfessorHorarioConfig>(
    professoresConfig.map((p) => [String(p.professorId), p])
  );
  const materiaMap = new Map<string, Materia>(materias.map((m) => [m.id, m]));

  // Clona turmas e prepara grade limpa para as turmas alvo (se não preservar)
  const turmasClone: TurmaPedagogica[] = turmas.map((t) => {
    const dias =
      t.gradeHoraria?.dias && t.gradeHoraria.dias.length > 0
        ? [...t.gradeHoraria.dias]
        : [...DIAS_SEMANA_PADRAO];
    const intervalos =
      t.gradeHoraria?.intervalos && t.gradeHoraria.intervalos.length > 0
        ? [...t.gradeHoraria.intervalos]
        : [...INTERVALOS_PADRAO];

    const gradeBase: GradeHoraria = {
      dias,
      intervalos,
      slots: alvoSet.has(t.id) && !preservarHorariosExistentes
        ? {}
        : { ...(t.gradeHoraria?.slots || {}) },
    };

    return {
      ...t,
      gradeHoraria: gradeBase,
    };
  });

  const turmaMap = new Map<string, TurmaPedagogica>(turmasClone.map((t) => [t.id, t]));

  // Constrói índice global de intervalos letivos para garantir contiguidade entre turmas
  const allLetivosSet = new Set<string>();
  turmasClone.forEach((t) => {
    getIntervalosLetivos(t.gradeHoraria?.intervalos || INTERVALOS_PADRAO).forEach((i) =>
      allLetivosSet.add(i)
    );
  });
  const globalLetivos = Array.from(allLetivosSet).sort(
    (a, b) => parseHorarioStartMinutes(a) - parseHorarioStartMinutes(b)
  );
  const globalIdxMap = new Map<string, number>(globalLetivos.map((i, idx) => [i, idx]));

  // Ocupação de professor por dia: profId -> dia -> Set<globalIdx>
  const profOcupado = new Map<string, Map<string, Set<number>>>();

  const getProfDaySet = (profId: string, dia: string): Set<number> => {
    if (!profOcupado.has(profId)) profOcupado.set(profId, new Map());
    const dMap = profOcupado.get(profId)!;
    if (!dMap.has(dia)) dMap.set(dia, new Set());
    return dMap.get(dia)!;
  };

  // Inicializa ocupação com slots já existentes (de turmas não-alvo ou preservados)
  for (const t of turmasClone) {
    const dias = t.gradeHoraria?.dias || DIAS_SEMANA_PADRAO;
    const slots = t.gradeHoraria?.slots || {};
    for (const dia of dias) {
      for (const [intervalo, gIdx] of globalIdxMap.entries()) {
        const slot = slots[`${dia}_${intervalo}`];
        if (!slot) continue;
        if (slot.isSubdivided && slot.subSlots) {
          slot.subSlots.forEach((s) => {
            if (s?.professorId) getProfDaySet(String(s.professorId), dia).add(gIdx);
          });
        } else if (slot.professorId) {
          getProfDaySet(String(slot.professorId), dia).add(gIdx);
        }
      }
    }
  }

  // Verifica se o professor pode trabalhar no (dia, intervalo)
  const isProfDisponivel = (profId: string, dia: string, intervalo: string): boolean => {
    const cfg = profConfigMap.get(profId);
    if (!cfg || cfg.tipoVinculo === 'regente') {
      return !isIntervaloRecreio(intervalo);
    }
    const permitidos = cfg.disponibilidade[dia] || [];
    return permitidos.includes(intervalo);
  };

  const countDisponibilidadeSemanal = (profId: string): number => {
    const cfg = profConfigMap.get(profId);
    if (!cfg || cfg.tipoVinculo === 'regente') return 9999;
    return Object.values(cfg.disponibilidade).reduce((acc, arr) => acc + arr.length, 0);
  };

  // Filtra demandas válidas para as turmas alvo e ordena: horistas mais restritos primeiro, depois maior carga
  const demandasValidas = demandas
    .filter((d) => alvoSet.has(d.turmaId) && d.aulasPorSemana > 0 && turmaMap.has(d.turmaId))
    .sort((a, b) => {
      const dispA = countDisponibilidadeSemanal(String(a.professorId));
      const dispB = countDisponibilidadeSemanal(String(b.professorId));
      if (dispA !== dispB) return dispA - dispB;
      return b.aulasPorSemana - a.aulasPorSemana;
    });

  let totalAulasSolicitadas = 0;
  let totalAulasAlocadas = 0;
  const naoAlocadas: PendenciaAlocacao[] = [];

  for (const demanda of demandasValidas) {
    const turma = turmaMap.get(demanda.turmaId)!;
    const materia = materiaMap.get(demanda.materiaId);
    const profId = String(demanda.professorId);
    const profCfg = profConfigMap.get(profId);
    const profNome = profCfg?.professorNome || 'Professor';
    const diasTurma = turma.gradeHoraria?.dias || DIAS_SEMANA_PADRAO;
    const intervalosLetivosTurma = getIntervalosLetivos(
      turma.gradeHoraria?.intervalos || INTERVALOS_PADRAO
    );
    const slots = turma.gradeHoraria!.slots;

    totalAulasSolicitadas += demanda.aulasPorSemana;
    let restantes = demanda.aulasPorSemana;
    const preferirAglutinadas = demanda.preferirAglutinadas !== false;

    // Acompanha quantas aulas desta mesma disciplina já foram colocadas em cada dia na turma
    const aulasMesmaDisciplinaNoDia = new Map<string, number>();

    // Helper para verificar se um bloco contíguo [startPos .. startPos + size - 1] na turma é válido
    const canPlaceBlock = (dia: string, startPos: number, size: number): boolean => {
      if (startPos + size > intervalosLetivosTurma.length) return false;
      const profDaySet = getProfDaySet(profId, dia);
      const simulado = new Set<number>(profDaySet);

      for (let k = 0; k < size; k++) {
        const intervalo = intervalosLetivosTurma[startPos + k];
        const gIdx = globalIdxMap.get(intervalo)!;

        // Turma ocupada?
        if (slots[`${dia}_${intervalo}`]?.materiaNome) return false;
        // Professor ocupado em outra turma?
        if (profDaySet.has(gIdx)) return false;
        // Disponibilidade do professor (horista)?
        if (!isProfDisponivel(profId, dia, intervalo)) return false;

        simulado.add(gIdx);
      }

      // REGRA CRÍTICA: professor não pode ter horário livre (janela) entre aulas no dia!
      return isContiguoSemJanela(simulado);
    };

    // Pontuação de qualidade para escolher o melhor encaixe (prioriza aglutinação e continuidade)
    const scorePlacement = (dia: string, startPos: number, size: number): number => {
      let score = 0;
      const profDaySet = getProfDaySet(profId, dia);

      // 1. Bônus forte para blocos aglutinados (size >= 2)
      if (preferirAglutinadas && size >= 2) {
        score += 120 * size;
      }

      // 2. Bônus forte se o professor já está na escola naquele dia (concentra a carga do professor!)
      if (profDaySet.size > 0) {
        score += 90;
      }

      // 3. Bônus se encosta diretamente em uma aula já alocada da MESMA turma e MESMA disciplina
      const prevIntervalo = startPos > 0 ? intervalosLetivosTurma[startPos - 1] : null;
      const nextIntervalo =
        startPos + size < intervalosLetivosTurma.length
          ? intervalosLetivosTurma[startPos + size]
          : null;
      if (
        prevIntervalo &&
        slots[`${dia}_${prevIntervalo}`]?.materiaId === demanda.materiaId &&
        slots[`${dia}_${prevIntervalo}`]?.professorId === profId
      ) {
        score += 80;
      }
      if (
        nextIntervalo &&
        slots[`${dia}_${nextIntervalo}`]?.materiaId === demanda.materiaId &&
        slots[`${dia}_${nextIntervalo}`]?.professorId === profId
      ) {
        score += 80;
      }

      // 4. Evita concentrar TODAS as aulas da semana num único dia se houver outro dia bom (quando já tem >= 2)
      const jaNoDia = aulasMesmaDisciplinaNoDia.get(dia) || 0;
      if (jaNoDia >= 2) {
        score -= 50 * jaNoDia;
      }

      // 5. Leve preferência pelos primeiros horários do dia
      score -= startPos * 2;

      return score;
    };

    const commitBlock = (dia: string, startPos: number, size: number) => {
      const profDaySet = getProfDaySet(profId, dia);
      for (let k = 0; k < size; k++) {
        const intervalo = intervalosLetivosTurma[startPos + k];
        const gIdx = globalIdxMap.get(intervalo)!;
        slots[`${dia}_${intervalo}`] = {
          materiaId: demanda.materiaId,
          materiaNome: materia?.nome || 'Disciplina',
          materiaCor: materia?.cor || '#8b5cf6',
          professorId: profId,
          professorNome: profNome,
          sala: turma.sala || '',
        };
        profDaySet.add(gIdx);
      }
      aulasMesmaDisciplinaNoDia.set(dia, (aulasMesmaDisciplinaNoDia.get(dia) || 0) + size);
      restantes -= size;
      totalAulasAlocadas += size;
    };

    // Loop guloso com preferência por blocos aglutinados de tamanho 2 (quando restantes >= 2)
    while (restantes > 0) {
      const tamanhosTentativa =
        preferirAglutinadas && restantes >= 2 ? [2, 1] : [1];

      let bestCandidate: { dia: string; startPos: number; size: number; score: number } | null =
        null;

      for (const size of tamanhosTentativa) {
        for (const dia of diasTurma) {
          for (let pos = 0; pos <= intervalosLetivosTurma.length - size; pos++) {
            if (!canPlaceBlock(dia, pos, size)) continue;
            const score = scorePlacement(dia, pos, size);
            if (!bestCandidate || score > bestCandidate.score) {
              bestCandidate = { dia, startPos: pos, size, score };
            }
          }
        }
        // Se encontrou um encaixe aglutinado (size === 2), usa-o imediatamente
        if (bestCandidate) break;
      }

      if (!bestCandidate) {
        break;
      }

      commitBlock(bestCandidate.dia, bestCandidate.startPos, bestCandidate.size);
    }

    if (restantes > 0) {
      const dispTotal = countDisponibilidadeSemanal(profId);
      const motivo =
        profCfg?.tipoVinculo === 'horista' && dispTotal < demanda.aulasPorSemana
          ? `Disponibilidade insuficiente do horista (${dispTotal} horário(s) marcado(s) na semana).`
          : 'Sem encaixe livre que respeite disponibilidade e a regra de zero janelas entre aulas.';

      naoAlocadas.push({
        turmaId: turma.id,
        turmaNome: turma.nome,
        materiaNome: materia?.nome || 'Disciplina',
        professorNome: profNome,
        faltantes: restantes,
        motivo,
      });
    }
  }

  return {
    turmasAtualizadas: turmasClone,
    totalAulasSolicitadas,
    totalAulasAlocadas,
    naoAlocadas,
    janelasDetectadas: contarJanelasProfessores(turmasClone),
    blocosAglutinados: contarBlocosAglutinados(turmasClone),
  };
}
