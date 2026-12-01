import { PlanejamentoAulaItem, StatusRevisaoPlano, TurmaPedagogica } from '@/types/pedagogico';
import { EventoCalendarioEscolar, getDiaSemAula, getEventosNaData } from '@/types/calendarioEscolar';
import { getDiaSemanaFromIso, parseHorarioStartMinutes } from '@/utils/planejamentoHorarios';

export type EstadoVisualCompromisso =
  | 'nao_planejada'
  | 'planejada'
  | 'aprovada'
  | 'precisa_revisao';

export interface CompromissoAulaDia {
  id: string;
  origemRotinaKey?: string;
  origem: 'rotina' | 'avulso';
  dataIso: string;
  horario: string;
  turmaId: string;
  turmaNome: string;
  disciplinaId?: string;
  disciplinaNome: string;
  professorId?: string;
  professorNome?: string;
  sala?: string;
  subSlotRotulo?: string;
  estadoVisual: EstadoVisualCompromisso;
  plano?: PlanejamentoAulaItem;
}

export interface FiltroCompromissosRotina {
  turmaNome?: string;
  estadoVisual?: 'todos' | EstadoVisualCompromisso;
  searchTerm?: string;
  /** Quando preenchido (perfil apenas Professor), restringe às aulas do professor */
  professorIdsPermitidos?: string[];
  professorNomesPermitidos?: string[];
  restringirAoProfessor?: boolean;
}

export interface EstilosEstadoVisual {
  label: string;
  shortLabel: string;
  chipClass: string;
  cardBorderClass: string;
  badgeClass: string;
  dotClass: string;
}

export function buildOrigemRotinaKey(
  turmaId: string,
  dataIso: string,
  horario: string,
  subSlotIndex?: number
): string {
  const base = `${turmaId.trim()}__${dataIso.trim()}__${horario.trim()}`;
  return subSlotIndex !== undefined ? `${base}__sub${subSlotIndex}` : base;
}

/**
 * Resolve o estado visual de um plano de aula salvo:
 * - Sem plano -> Cinza ('nao_planejada')
 * - Revisado OK -> Verde ('aprovada')
 * - Precisa de revisão -> Amarelo ('precisa_revisao')
 * - Planejado / Aguardando revisão -> Roxo ('planejada')
 */
export function resolverEstadoVisualPlano(
  plano?: Pick<PlanejamentoAulaItem, 'revisaoStatus'> | null
): EstadoVisualCompromisso {
  if (!plano) return 'nao_planejada';
  if (plano.revisaoStatus === 'aprovado') return 'aprovada';
  if (plano.revisaoStatus === 'precisa_revisao') return 'precisa_revisao';
  return 'planejada';
}

export function getEstilosEstadoVisual(estado: EstadoVisualCompromisso): EstilosEstadoVisual {
  switch (estado) {
    case 'nao_planejada':
      return {
        label: 'Da rotina (Não planejada)',
        shortLabel: 'Não planejada',
        chipClass:
          'bg-slate-100 text-slate-600 border-slate-300 hover:bg-slate-200/80',
        cardBorderClass: 'border-slate-300 bg-slate-50/70 hover:border-slate-400',
        badgeClass: 'bg-slate-100 text-slate-700 border-slate-300 hover:bg-slate-200',
        dotClass: 'bg-slate-400',
      };
    case 'aprovada':
      return {
        label: 'Revisada (OK)',
        shortLabel: 'Revisada OK',
        chipClass:
          'bg-emerald-50 text-emerald-800 border-emerald-300 hover:bg-emerald-100/80',
        cardBorderClass: 'border-emerald-300 bg-emerald-50/30 hover:border-emerald-400',
        badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-300 hover:bg-emerald-200',
        dotClass: 'bg-emerald-500',
      };
    case 'precisa_revisao':
      return {
        label: 'Precisa de revisão',
        shortLabel: 'Revisar',
        chipClass:
          'bg-amber-50 text-amber-800 border-amber-300 hover:bg-amber-100/80',
        cardBorderClass: 'border-amber-300 bg-amber-50/35 hover:border-amber-400',
        badgeClass: 'bg-amber-100 text-amber-800 border-amber-300 hover:bg-amber-200',
        dotClass: 'bg-amber-500',
      };
    case 'planejada':
    default:
      return {
        label: 'Planejada (Aguardando revisão)',
        shortLabel: 'Planejada',
        chipClass:
          'bg-purple-50 text-purple-800 border-purple-300 hover:bg-purple-100/80',
        cardBorderClass: 'border-purple-300 bg-purple-50/25 hover:border-purple-400',
        badgeClass: 'bg-purple-100 text-purple-800 border-purple-300 hover:bg-purple-200',
        dotClass: 'bg-purple-600',
      };
  }
}

/**
 * Normaliza status de revisão ao salvar uma edição feita pelo professor:
 * se o plano estava em 'precisa_revisao' (amarelo), volta automaticamente para 'pendente' (roxo).
 */
export function resolverRevisaoStatusAposEdicao(
  statusAtual?: StatusRevisaoPlano
): StatusRevisaoPlano {
  if (statusAtual === 'precisa_revisao') {
    return 'pendente';
  }
  return statusAtual || 'pendente';
}

function normalizeStr(val?: string | null): string {
  return (val || '').trim().toLowerCase();
}

function isDiaLetivoParaRotina(
  dataIso: string,
  eventosCalendario: EventoCalendarioEscolar[]
): boolean {
  const diaSemAula = getDiaSemAula(dataIso, eventosCalendario);
  if (diaSemAula) return false;

  const eventosDoDia = getEventosNaData(dataIso, eventosCalendario);
  if (eventosDoDia.some((e) => e.temAula === false)) return false;

  const date = new Date(`${dataIso}T12:00:00`);
  if (Number.isNaN(date.getTime())) return false;
  const dayOfWeek = date.getDay();
  if (dayOfWeek === 0) return false; // Domingo
  if (dayOfWeek === 6) {
    // Sábado só tem aula se houver evento letivo especial
    return eventosDoDia.some((e) => e.temAula === true && e.tipo === 'letivo_especial');
  }
  return true;
}

function matchesProfessorFiltro(
  professorId: string | undefined,
  professorNome: string | undefined,
  turmaRegenteId: string | undefined,
  turmaRegenteNome: string | undefined,
  filtro?: FiltroCompromissosRotina
): boolean {
  if (!filtro?.restringirAoProfessor) return true;

  const idsPermitidos = new Set((filtro.professorIdsPermitidos || []).map(normalizeStr).filter(Boolean));
  const nomesPermitidos = new Set((filtro.professorNomesPermitidos || []).map(normalizeStr).filter(Boolean));

  // Se o usuário professor ainda não possui vínculo cadastrado, não bloqueia tudo
  if (idsPermitidos.size === 0 && nomesPermitidos.size === 0) return true;

  // Se o slot tem professor próprio definido, prioriza o professor do slot; senão usa o regente da turma
  const temProfessorNoSlot = Boolean(normalizeStr(professorId) || normalizeStr(professorNome));
  const idAlvo = temProfessorNoSlot ? normalizeStr(professorId) : normalizeStr(turmaRegenteId);
  const nomeAlvo = temProfessorNoSlot ? normalizeStr(professorNome) : normalizeStr(turmaRegenteNome);

  if (idAlvo && idsPermitidos.has(idAlvo)) return true;
  if (nomeAlvo && nomesPermitidos.has(nomeAlvo)) return true;
  return false;
}

/**
 * Projeta a rotina semanal (`gradeHoraria`) das turmas sobre uma lista de datas ISO,
 * mesclando com os planos de aula já cadastrados (`PlanejamentoAulaItem`).
 *
 * Retorna um mapa `Record<dataIso, CompromissoAulaDia[]>` ordenado cronologicamente por horário.
 */
export function gerarCompromissosRotinaParaPeriodo(
  turmas: TurmaPedagogica[],
  planos: PlanejamentoAulaItem[],
  datasIso: string[],
  eventosCalendario: EventoCalendarioEscolar[] = [],
  filtro?: FiltroCompromissosRotina
): Record<string, CompromissoAulaDia[]> {
  const resultado: Record<string, CompromissoAulaDia[]> = {};
  const datasSet = new Set(datasIso);

  // Indexa planos por data para lookup rápido
  const planosPorData = new Map<string, PlanejamentoAulaItem[]>();
  for (const plano of planos) {
    if (!plano.dataPrevista || !datasSet.has(plano.dataPrevista)) continue;
    const arr = planosPorData.get(plano.dataPrevista) || [];
    arr.push(plano);
    planosPorData.set(plano.dataPrevista, arr);
  }

  const turmasAtivas = turmas.filter((t) => t.status !== 'Concluída');

  for (const dataIso of datasIso) {
    const compromissosDia: CompromissoAulaDia[] = [];
    const planosDia = planosPorData.get(dataIso) || [];
    const planosUsados = new Set<string>();

    const diaSemana = getDiaSemanaFromIso(dataIso);
    const anoData = dataIso.slice(0, 4);
    const diaLetivo = isDiaLetivoParaRotina(dataIso, eventosCalendario);

    if (diaLetivo && diaSemana) {
      for (const turma of turmasAtivas) {
        // Respeita o ano letivo da turma quando informado
        if (turma.anoLetivo && turma.anoLetivo.trim() && turma.anoLetivo.trim() !== anoData) {
          continue;
        }
        const grade = turma.gradeHoraria;
        if (!grade || !grade.slots) continue;

        const intervalos =
          grade.intervalos && grade.intervalos.length > 0
            ? grade.intervalos
            : Object.keys(grade.slots)
                .filter((k) => k.startsWith(`${diaSemana}_`))
                .map((k) => k.slice(diaSemana.length + 1));

        for (const intervalo of intervalos) {
          const slot = grade.slots[`${diaSemana}_${intervalo}`];
          if (!slot) continue;

          if (slot.isSubdivided && slot.subSlots) {
            slot.subSlots.forEach((sub, subIdx) => {
              if (!sub?.materiaNome?.trim()) return;

              const profId = sub.professorId || turma.professorRegenteId;
              const profNome = sub.professorNome || turma.professorRegenteNome;

              if (
                !matchesProfessorFiltro(
                  profId,
                  profNome,
                  turma.professorRegenteId,
                  turma.professorRegenteNome,
                  filtro
                )
              ) {
                return;
              }

              const origemKey = buildOrigemRotinaKey(turma.id, dataIso, intervalo, subIdx);
              const planoPareado = encontrarPlanoPareado(
                planosDia,
                planosUsados,
                origemKey,
                turma.nome,
                intervalo,
                sub.materiaNome
              );

              if (planoPareado) planosUsados.add(planoPareado.id);

              compromissosDia.push({
                id: planoPareado ? planoPareado.id : `rotina-${origemKey}`,
                origemRotinaKey: origemKey,
                origem: 'rotina',
                dataIso,
                horario: intervalo,
                turmaId: turma.id,
                turmaNome: turma.nome,
                disciplinaId: sub.materiaId,
                disciplinaNome: sub.materiaNome.trim(),
                professorId: profId,
                professorNome: profNome,
                sala: sub.sala || turma.sala,
                subSlotRotulo: sub.rotulo,
                estadoVisual: resolverEstadoVisualPlano(planoPareado),
                plano: planoPareado,
              });
            });
          } else if (slot.materiaNome?.trim()) {
            const profId = slot.professorId || turma.professorRegenteId;
            const profNome = slot.professorNome || turma.professorRegenteNome;

            if (
              !matchesProfessorFiltro(
                profId,
                profNome,
                turma.professorRegenteId,
                turma.professorRegenteNome,
                filtro
              )
            ) {
              continue;
            }

            const origemKey = buildOrigemRotinaKey(turma.id, dataIso, intervalo);
            const planoPareado = encontrarPlanoPareado(
              planosDia,
              planosUsados,
              origemKey,
              turma.nome,
              intervalo,
              slot.materiaNome
            );

            if (planoPareado) planosUsados.add(planoPareado.id);

            compromissosDia.push({
              id: planoPareado ? planoPareado.id : `rotina-${origemKey}`,
              origemRotinaKey: origemKey,
              origem: 'rotina',
              dataIso,
              horario: intervalo,
              turmaId: turma.id,
              turmaNome: turma.nome,
              disciplinaId: slot.materiaId,
              disciplinaNome: slot.materiaNome.trim(),
              professorId: profId,
              professorNome: profNome,
              sala: slot.sala || turma.sala,
              estadoVisual: resolverEstadoVisualPlano(planoPareado),
              plano: planoPareado,
            });
          }
        }
      }
    }

    // Adiciona planos avulsos (que não casaram com nenhum slot da rotina)
    for (const plano of planosDia) {
      if (planosUsados.has(plano.id)) continue;

      const turmaRef = turmas.find((t) => t.id === plano.turmaId || t.nome === plano.turmaNome);
      if (
        !matchesProfessorFiltro(
          undefined,
          undefined,
          turmaRef?.professorRegenteId,
          turmaRef?.professorRegenteNome,
          filtro
        )
      ) {
        continue;
      }

      compromissosDia.push({
        id: plano.id,
        origemRotinaKey: plano.origemRotinaKey,
        origem: 'avulso',
        dataIso,
        horario: plano.horario,
        turmaId: plano.turmaId,
        turmaNome: plano.turmaNome,
        disciplinaId: plano.disciplinaId,
        disciplinaNome: plano.disciplinaNome,
        professorId: turmaRef?.professorRegenteId,
        professorNome: turmaRef?.professorRegenteNome,
        sala: turmaRef?.sala,
        estadoVisual: resolverEstadoVisualPlano(plano),
        plano,
      });
    }

    // Aplica filtros de UI (turma, estado visual, busca textual)
    const filtrados = compromissosDia.filter((item) => {
      if (filtro?.turmaNome && filtro.turmaNome !== 'todas' && item.turmaNome !== filtro.turmaNome) {
        return false;
      }
      if (
        filtro?.estadoVisual &&
        filtro.estadoVisual !== 'todos' &&
        item.estadoVisual !== filtro.estadoVisual
      ) {
        return false;
      }
      if (filtro?.searchTerm && filtro.searchTerm.trim()) {
        const q = filtro.searchTerm.trim().toLowerCase();
        const hay = [
          item.disciplinaNome,
          item.turmaNome,
          item.professorNome || '',
          item.plano?.titulo || '',
          item.plano?.conteudoProgramatico || '',
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    filtrados.sort((a, b) => {
      const diff = parseHorarioStartMinutes(a.horario) - parseHorarioStartMinutes(b.horario);
      if (diff !== 0) return diff;
      return a.turmaNome.localeCompare(b.turmaNome);
    });

    if (filtrados.length > 0) {
      resultado[dataIso] = filtrados;
    }
  }

  return resultado;
}

function encontrarPlanoPareado(
  planosDia: PlanejamentoAulaItem[],
  planosUsados: Set<string>,
  origemKey: string,
  turmaNome: string,
  horario: string,
  disciplinaNome: string
): PlanejamentoAulaItem | undefined {
  // 1. Match exato pela chave de origem da rotina
  const exact = planosDia.find(
    (p) => !planosUsados.has(p.id) && p.origemRotinaKey === origemKey
  );
  if (exact) return exact;

  // 2. Fallback por turma + horário + disciplina
  const normTurma = normalizeStr(turmaNome);
  const normHorario = normalizeStr(horario);
  const normDisc = normalizeStr(disciplinaNome);

  return planosDia.find(
    (p) =>
      !planosUsados.has(p.id) &&
      normalizeStr(p.turmaNome) === normTurma &&
      normalizeStr(p.horario) === normHorario &&
      normalizeStr(p.disciplinaNome) === normDisc
  );
}
