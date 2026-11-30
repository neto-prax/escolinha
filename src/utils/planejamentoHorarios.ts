import { INTERVALOS_PADRAO, PlanejamentoAulaItem, TurmaPedagogica } from '@/types/pedagogico';

export type TurnoHorarioGrupo =
  | 'Horários da Turma'
  | 'Personalizado'
  | 'Matutino'
  | 'Vespertino'
  | 'Noturno';

export interface HorarioOpcao {
  value: string;
  label: string;
  grupo: TurnoHorarioGrupo;
  materiaSugerida?: string;
  professorSugerido?: string;
}

export interface GrupoHorarioOpcoes {
  grupo: TurnoHorarioGrupo;
  opcoes: HorarioOpcao[];
}

export const HORARIOS_POR_TURNO: Record<'Matutino' | 'Vespertino' | 'Noturno', string[]> = {
  Matutino: [...INTERVALOS_PADRAO],
  Vespertino: [
    '13:00 - 13:50',
    '13:50 - 14:40',
    '14:40 - 15:00',
    '15:00 - 15:50',
    '15:50 - 16:40',
    '16:40 - 17:30',
  ],
  Noturno: [
    '18:30 - 19:20',
    '19:20 - 20:10',
    '20:20 - 21:10',
    '21:10 - 22:00',
  ],
};

const DIAS_SEMANA_MAP: Record<number, string> = {
  0: 'Domingo',
  1: 'Segunda',
  2: 'Terça',
  3: 'Quarta',
  4: 'Quinta',
  5: 'Sexta',
  6: 'Sábado',
};

/**
 * Converte o horário inicial de uma string (ex: "07:30 - 08:20") em minutos desde 00:00
 * para permitir ordenação cronológica confiável.
 */
export function parseHorarioStartMinutes(horario?: string | null): number {
  if (!horario) return Number.MAX_SAFE_INTEGER;
  const match = horario.trim().match(/^(\d{1,2}):(\d{2})/);
  if (!match) return Number.MAX_SAFE_INTEGER;
  const horas = parseInt(match[1], 10);
  const minutos = parseInt(match[2], 10);
  if (Number.isNaN(horas) || Number.isNaN(minutos)) return Number.MAX_SAFE_INTEGER;
  return horas * 60 + minutos;
}

/**
 * Retorna o nome do dia da semana usado nas chaves da gradeHoraria (ex: "Segunda", "Terça")
 * a partir de uma data ISO (YYYY-MM-DD).
 */
export function getDiaSemanaFromIso(dataIso?: string | null): string | null {
  if (!dataIso || !/^\d{4}-\d{2}-\d{2}$/.test(dataIso)) return null;
  const date = new Date(`${dataIso}T12:00:00`);
  if (Number.isNaN(date.getTime())) return null;
  return DIAS_SEMANA_MAP[date.getDay()] || null;
}

/**
 * Retorna apenas os horários pertencentes à turma selecionada:
 * 1) Se a turma possuir `gradeHoraria.intervalos`, retorna todos os horários configurados nela
 *    (exibindo a disciplina agendada para aquele dia da semana quando houver);
 * 2) Caso contrário, retorna os horários padrão do turno da turma (Matutino, Vespertino, Noturno ou Integral);
 * 3) Preserva um horário customizado/legado caso esteja sendo editado.
 */
export function getHorariosDisponiveisParaPlano(
  turma?: TurmaPedagogica | null,
  dataPrevista?: string | null,
  horarioAtual?: string | null
): HorarioOpcao[] {
  const seen = new Set<string>();
  const opcoes: HorarioOpcao[] = [];

  const diaSemana = getDiaSemanaFromIso(dataPrevista);
  const intervalosTurma = (turma?.gradeHoraria?.intervalos || [])
    .map((i) => i.trim())
    .filter(Boolean);
  const slotsTurma = turma?.gradeHoraria?.slots || {};

  if (intervalosTurma.length > 0) {
    for (const intervalo of intervalosTurma) {
      if (seen.has(intervalo)) continue;
      seen.add(intervalo);

      let materiaSugerida: string | undefined;
      let professorSugerido: string | undefined;

      if (diaSemana) {
        const slot = slotsTurma[`${diaSemana}_${intervalo}`];
        if (slot) {
          if (slot.isSubdivided && slot.subSlots) {
            const nomes = slot.subSlots
              .map((s) => s?.materiaNome?.trim())
              .filter((n): n is string => Boolean(n));
            if (nomes.length > 0) materiaSugerida = nomes.join(' / ');
          } else {
            if (slot.materiaNome?.trim()) materiaSugerida = slot.materiaNome.trim();
            if (slot.professorNome?.trim()) professorSugerido = slot.professorNome.trim();
          }
        }
      }

      opcoes.push({
        value: intervalo,
        label: materiaSugerida ? `${intervalo} • ${materiaSugerida}` : intervalo,
        grupo: 'Horários da Turma',
        materiaSugerida,
        professorSugerido,
      });
    }
  } else {
    const turno = turma?.turno || 'Matutino';
    const turnosAplicaveis: Array<'Matutino' | 'Vespertino' | 'Noturno'> =
      turno === 'Integral'
        ? ['Matutino', 'Vespertino']
        : turno === 'Vespertino'
        ? ['Vespertino']
        : turno === 'Noturno'
        ? ['Noturno']
        : ['Matutino'];

    for (const t of turnosAplicaveis) {
      for (const intervalo of HORARIOS_POR_TURNO[t]) {
        if (seen.has(intervalo)) continue;
        seen.add(intervalo);
        opcoes.push({
          value: intervalo,
          label: intervalo,
          grupo: t,
        });
      }
    }
  }

  // Preservar horário legado/personalizado durante edição
  const atualLimpo = horarioAtual?.trim();
  if (atualLimpo && !seen.has(atualLimpo)) {
    seen.add(atualLimpo);
    opcoes.unshift({
      value: atualLimpo,
      label: `${atualLimpo} (Atual)`,
      grupo: 'Personalizado',
    });
  }

  return opcoes;
}

/**
 * Agrupa as opções de horário preservando a ordem visual dos grupos no Select.
 */
export function agruparOpcoesHorario(opcoes: HorarioOpcao[]): GrupoHorarioOpcoes[] {
  const ordemGrupos: TurnoHorarioGrupo[] = [
    'Horários da Turma',
    'Personalizado',
    'Matutino',
    'Vespertino',
    'Noturno',
  ];

  const grupos: GrupoHorarioOpcoes[] = [];
  for (const grupo of ordemGrupos) {
    const itens = opcoes.filter((o) => o.grupo === grupo);
    if (itens.length > 0) {
      grupos.push({ grupo, opcoes: itens });
    }
  }
  return grupos;
}

/**
 * Ordena planos de aula cronologicamente pelo horário inicial.
 */
export function ordenarPlanosPorHorario(planos: PlanejamentoAulaItem[]): PlanejamentoAulaItem[] {
  return [...planos].sort((a, b) => {
    const diff = parseHorarioStartMinutes(a.horario) - parseHorarioStartMinutes(b.horario);
    if (diff !== 0) return diff;
    return a.titulo.localeCompare(b.titulo, 'pt-BR');
  });
}

/**
 * Agrupa planos de aula por data prevista (YYYY-MM-DD), ordenando os planos de cada dia por horário.
 */
export function agruparPlanosPorData(
  planos: PlanejamentoAulaItem[]
): Record<string, PlanejamentoAulaItem[]> {
  const mapa: Record<string, PlanejamentoAulaItem[]> = {};
  for (const plano of planos) {
    const key = plano.dataPrevista;
    if (!key) continue;
    if (!mapa[key]) mapa[key] = [];
    mapa[key].push(plano);
  }
  for (const key of Object.keys(mapa)) {
    mapa[key] = ordenarPlanosPorHorario(mapa[key]);
  }
  return mapa;
}
