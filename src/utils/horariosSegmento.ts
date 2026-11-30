import {
  DIAS_SEMANA_PADRAO,
  GradeHoraria,
  HorarioSlot,
  INTERVALOS_PADRAO,
  TurmaPedagogica,
} from '@/types/pedagogico';

export const STORAGE_KEY_HORARIOS_SEGMENTO = 'escolinha_horarios_segmento_v1';

export const SEGMENTOS_DISPONIVEIS = [
  'Educação Infantil',
  'Ensino Fundamental 1',
  'Ensino Fundamental 2',
  'Ensino Médio',
] as const;

export type TurnoFiltroSegmento = TurmaPedagogica['turno'] | 'Todos';

export interface PadraoHorarioSegmento {
  chave: string; // `${anoLetivo}__${setor}__${turno}`
  anoLetivo: string;
  setor: string;
  turno: TurnoFiltroSegmento;
  dias: string[];
  intervalos: string[];
  atualizadoEm: string;
}

export type MapaPadroesHorarioSegmento = Record<string, PadraoHorarioSegmento>;

export function getChavePadraoSegmento(
  setor: string,
  turno: TurnoFiltroSegmento,
  anoLetivo?: string
): string {
  const ano = anoLetivo?.trim();
  return ano ? `${ano}__${setor.trim()}__${turno}` : `${setor.trim()}__${turno}`;
}

export function addMinutesToTimeStr(timeStr: string, minutesToAdd: number): string {
  const cleaned = timeStr.replace(/[^\d:]/g, '');
  const [hStr, mStr] = cleaned.split(':');
  const h = parseInt(hStr, 10) || 0;
  const m = parseInt(mStr, 10) || 0;

  const totalMinutes = h * 60 + m + minutesToAdd;
  const newH = Math.floor(totalMinutes / 60) % 24;
  const newM = totalMinutes % 60;

  return `${String(newH).padStart(2, '0')}:${String(newM).padStart(2, '0')}`;
}

export function gerarIntervalosAutomaticos(params: {
  inicio: string;
  duracaoAula: number;
  qtdAulas: number;
  temRecreio: boolean;
  recreioAposAula: number;
  duracaoRecreio: number;
}): string[] {
  let currentStart = params.inicio.trim() || '07:30';
  const duracao = Math.max(10, Number(params.duracaoAula) || 50);
  const qtd = Math.max(1, Math.min(15, Number(params.qtdAulas) || 5));
  const novos: string[] = [];

  for (let i = 1; i <= qtd; i++) {
    const aulaEnd = addMinutesToTimeStr(currentStart, duracao);
    novos.push(`${currentStart} - ${aulaEnd}`);
    currentStart = aulaEnd;

    if (params.temRecreio && i === Number(params.recreioAposAula) && i < qtd) {
      const recreioEnd = addMinutesToTimeStr(currentStart, Math.max(5, Number(params.duracaoRecreio) || 20));
      novos.push(`${currentStart} - ${recreioEnd} (Recreio)`);
      currentStart = recreioEnd;
    }
  }

  return novos;
}

/**
 * Resolve os intervalos padrão para uma turma considerando Ano Letivo + Segmento + Turno
 * (com fallback para Segmento + Todos no mesmo ano, depois padrão legado sem ano, e INTERVALOS_PADRAO).
 */
export function resolverIntervalosPadraoParaTurma(
  setor: string,
  turno: TurmaPedagogica['turno'],
  padroes: MapaPadroesHorarioSegmento,
  anoLetivo?: string
): string[] {
  const ano = anoLetivo?.trim();
  const chavesCandidatas = [
    ...(ano
      ? [
          getChavePadraoSegmento(setor, turno, ano),
          getChavePadraoSegmento(setor, 'Todos', ano),
        ]
      : []),
    getChavePadraoSegmento(setor, turno),
    getChavePadraoSegmento(setor, 'Todos'),
  ];

  for (const chave of chavesCandidatas) {
    const item = padroes[chave];
    if (item && item.intervalos.length > 0) {
      return [...item.intervalos];
    }
  }

  return [...INTERVALOS_PADRAO];
}

/**
 * Migra slots de aulas já preenchidos de uma lista antiga de intervalos para a nova lista,
 * preservando matérias e professores por correspondência exata ou por índice.
 */
export function migrarSlotsParaNovosIntervalos(
  gradeAtual: GradeHoraria | undefined,
  novosIntervalos: string[],
  dias: string[] = DIAS_SEMANA_PADRAO
): Record<string, HorarioSlot> {
  if (!gradeAtual || !gradeAtual.slots) return {};
  const antigosIntervalos = gradeAtual.intervalos || [];
  const antigosSlots = gradeAtual.slots;
  const novosSlots: Record<string, HorarioSlot> = {};

  novosIntervalos.forEach((novoInt, idx) => {
    const antigoNaPosicao = antigosIntervalos[idx];
    dias.forEach((dia) => {
      const chaveExata = `${dia}_${novoInt}`;
      const chaveAntiga = antigoNaPosicao ? `${dia}_${antigoNaPosicao}` : '';
      if (antigosSlots[chaveExata]) {
        novosSlots[chaveExata] = { ...antigosSlots[chaveExata] };
      } else if (chaveAntiga && antigosSlots[chaveAntiga]) {
        novosSlots[chaveExata] = { ...antigosSlots[chaveAntiga] };
      }
    });
  });

  return novosSlots;
}

/**
 * Verifica se os intervalos atuais de uma turma estão alinhados com uma lista de referência.
 */
export function verificarAlinhamentoTurma(
  turma: TurmaPedagogica,
  intervalosReferencia: string[]
): 'no_padrao' | 'divergente' {
  const atuais = (turma.gradeHoraria?.intervalos || []).map((i) => i.trim()).filter(Boolean);
  const ref = intervalosReferencia.map((i) => i.trim()).filter(Boolean);
  if (atuais.length === 0 || atuais.length !== ref.length) return 'divergente';
  for (let i = 0; i < ref.length; i++) {
    if (atuais[i] !== ref[i]) return 'divergente';
  }
  return 'no_padrao';
}

export function contarSlotsPreenchidos(turma: TurmaPedagogica): number {
  const slots = turma.gradeHoraria?.slots || {};
  return Object.values(slots).filter((s) => {
    if (!s) return false;
    if (s.isSubdivided && s.subSlots) {
      return s.subSlots.some((sub) => Boolean(sub?.materiaNome || sub?.materiaId));
    }
    return Boolean(s.materiaNome || s.materiaId);
  }).length;
}

/**
 * Aplica novos intervalos (e opcionalmente clona toda a grade de matérias de uma turma modelo)
 * a todas as turmas pertencentes ao Ano Letivo + Segmento + Turno selecionados.
 */
export function aplicarHorariosGlobalmenteNoSegmento(params: {
  turmas: TurmaPedagogica[];
  setor: string;
  turno: TurnoFiltroSegmento;
  anoLetivo?: string;
  novosIntervalos: string[];
  copiarGradeDeTurmaId?: string | null;
}): { turmasAtualizadas: TurmaPedagogica[]; totalAfetadas: number } {
  const intervalosLimpos = params.novosIntervalos.map((i) => i.trim()).filter(Boolean);
  const turmaModelo = params.copiarGradeDeTurmaId
    ? params.turmas.find((t) => t.id === params.copiarGradeDeTurmaId) || null
    : null;

  let totalAfetadas = 0;

  const turmasAtualizadas = params.turmas.map((turma) => {
    const matchSetor = turma.setor.trim().toLowerCase() === params.setor.trim().toLowerCase();
    const matchTurno = params.turno === 'Todos' || turma.turno === params.turno;
    const matchAno = !params.anoLetivo || params.anoLetivo === 'todos' || turma.anoLetivo === params.anoLetivo;
    if (!matchSetor || !matchTurno || !matchAno) return turma;

    totalAfetadas += 1;
    const dias = turma.gradeHoraria?.dias?.length ? turma.gradeHoraria.dias : [...DIAS_SEMANA_PADRAO];

    const novosSlots = turmaModelo
      ? migrarSlotsParaNovosIntervalos(turmaModelo.gradeHoraria, intervalosLimpos, dias)
      : migrarSlotsParaNovosIntervalos(turma.gradeHoraria, intervalosLimpos, dias);

    return {
      ...turma,
      gradeHoraria: {
        dias,
        intervalos: [...intervalosLimpos],
        slots: novosSlots,
      },
    };
  });

  return { turmasAtualizadas, totalAfetadas };
}

/**
 * Replica os padrões de horário salvos de um ano letivo (ex: "2026") para o ano seguinte (ex: "2027").
 * Pode replicar todos os segmentos ou apenas um segmento específico.
 */
export function replicarPadroesParaAnoSeguinte(params: {
  padroes: MapaPadroesHorarioSegmento;
  anoOrigem: string;
  anoDestino: string;
  apenasSetor?: string;
}): { padroesAtualizados: MapaPadroesHorarioSegmento; totalReplicados: number } {
  const resultado: MapaPadroesHorarioSegmento = { ...params.padroes };
  let totalReplicados = 0;

  Object.values(params.padroes).forEach((padrao) => {
    const padraoAno = padrao.anoLetivo || '';
    const matchAno = padraoAno === params.anoOrigem || (!padraoAno && !padrao.chave.includes('__20'));
    const matchSetor =
      !params.apenasSetor ||
      padrao.setor.trim().toLowerCase() === params.apenasSetor.trim().toLowerCase();

    if (!matchAno || !matchSetor) return;

    const novaChave = getChavePadraoSegmento(padrao.setor, padrao.turno, params.anoDestino);
    resultado[novaChave] = {
      ...padrao,
      chave: novaChave,
      anoLetivo: params.anoDestino,
      intervalos: [...padrao.intervalos],
      dias: [...(padrao.dias || DIAS_SEMANA_PADRAO)],
      atualizadoEm: new Date().toISOString(),
    };
    totalReplicados += 1;
  });

  return { padroesAtualizados: resultado, totalReplicados };
}
