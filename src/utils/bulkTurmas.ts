import { TurmaConfig } from '@/types/finance';
import {
  TurmaPedagogica,
  DIAS_SEMANA_PADRAO,
  INTERVALOS_PADRAO,
} from '@/types/pedagogico';
import { DEFAULT_TURMAS_CONFIG, unmarkTurmaExcluida } from '@/constants/turmas';
import {
  MapaPadroesHorarioSegmento,
  resolverIntervalosPadraoParaTurma,
} from '@/utils/horariosSegmento';

export const BULK_TURMA_SETORES = [
  'Educação Infantil',
  'Ensino Fundamental 1',
  'Ensino Fundamental 2',
  'Ensino Médio',
] as const;

export const BULK_TURMA_TURNOS: TurmaPedagogica['turno'][] = [
  'Matutino',
  'Vespertino',
  'Integral',
  'Noturno',
];

export const BULK_TURMA_LETRAS_OPCOES = ['A', 'B', 'C', 'D', 'E'] as const;

export interface BulkTurmaDraft {
  id: string;
  selected: boolean;
  setor: string;
  nomeBase: string;
  letras: string[];
  turno: TurmaPedagogica['turno'];
  maxAlunos: number;
  valorMensalidade: number;
  anoLetivo: string;
  salaPrefixo: string;
  isCustom?: boolean;
}

export interface BulkEditPatch {
  turno?: TurmaPedagogica['turno'];
  letras?: string[];
  maxAlunos?: number;
  valorMensalidade?: number;
  anoLetivo?: string;
  salaPrefixo?: string;
}

export function normalizeLetras(letras: string[]): string[] {
  const cleaned = letras
    .map((l) => l.trim().toUpperCase())
    .filter((l) => l.length > 0);
  const unique = Array.from(new Set(cleaned));
  return unique.length > 0 ? unique : ['A'];
}

export function parseLetrasInput(raw: string): string[] {
  const parts = raw
    .split(/[,;\s/]+/)
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean);
  return normalizeLetras(parts);
}

/**
 * Gera o catálogo inicial de séries padrão para criação em massa.
 */
export function createInitialBulkTurmasDraft(anoLetivo: string): BulkTurmaDraft[] {
  const ano = anoLetivo && anoLetivo !== 'todos' ? anoLetivo : String(new Date().getFullYear());
  return DEFAULT_TURMAS_CONFIG.map((item, idx) => ({
    id: `bulk-default-${idx}-${item.nome}`,
    selected: true,
    setor: item.setor,
    nomeBase: item.nome,
    letras: [...(item.letras && item.letras.length > 0 ? item.letras : ['A'])],
    turno: 'Matutino',
    maxAlunos: 25,
    valorMensalidade: item.valorPadrao ?? 750,
    anoLetivo: ano,
    salaPrefixo: 'Sala',
  }));
}

/**
 * Marca ou desmarca todas as séries de um segmento (ou todas se setor === 'todos').
 */
export function toggleSegmentSelection(
  drafts: BulkTurmaDraft[],
  setor: string,
  selected: boolean
): BulkTurmaDraft[] {
  return drafts.map((draft) => {
    if (setor === 'todos' || draft.setor === setor) {
      return { ...draft, selected };
    }
    return draft;
  });
}

/**
 * Aplica edições em massa a todas as linhas selecionadas (opcionalmente filtradas por setor).
 */
export function applyBulkEditToSelected(
  drafts: BulkTurmaDraft[],
  patch: BulkEditPatch,
  setorFilter?: string
): BulkTurmaDraft[] {
  return drafts.map((draft) => {
    if (!draft.selected) return draft;
    if (setorFilter && setorFilter !== 'todos' && draft.setor !== setorFilter) {
      return draft;
    }
    return {
      ...draft,
      ...(patch.turno !== undefined ? { turno: patch.turno } : {}),
      ...(patch.letras !== undefined ? { letras: normalizeLetras(patch.letras) } : {}),
      ...(patch.maxAlunos !== undefined ? { maxAlunos: Math.max(1, Number(patch.maxAlunos) || 25) } : {}),
      ...(patch.valorMensalidade !== undefined
        ? { valorMensalidade: Math.max(0, Number(patch.valorMensalidade) || 0) }
        : {}),
      ...(patch.anoLetivo !== undefined ? { anoLetivo: patch.anoLetivo } : {}),
      ...(patch.salaPrefixo !== undefined ? { salaPrefixo: patch.salaPrefixo } : {}),
    };
  });
}

/**
 * Conta quantas turmas finais (série x letras) serão geradas pelas linhas selecionadas.
 */
export function countTurmasToCreate(drafts: BulkTurmaDraft[]): number {
  return drafts
    .filter((d) => d.selected && d.nomeBase.trim().length > 0)
    .reduce((acc, d) => acc + normalizeLetras(d.letras).length, 0);
}

export interface BuildBulkTurmasResult {
  updatedTurmasPedagogico: TurmaPedagogica[];
  updatedTurmasGlobais: TurmaConfig[];
  updatedTurmasExcluidas: string[];
  createdTurmas: TurmaPedagogica[];
  createdCount: number;
  skippedCount: number;
}

/**
 * Expande os rascunhos selecionados em turmas pedagógicas e sincroniza com turmasGlobais
 * e com a grade padrão anual do segmento, pulando duplicatas já existentes.
 */
export function buildBulkTurmasResult(
  drafts: BulkTurmaDraft[],
  existingTurmasPedagogico: TurmaPedagogica[],
  existingTurmasGlobais: TurmaConfig[],
  turmasExcluidas: string[] = [],
  padroesSegmento: MapaPadroesHorarioSegmento = {}
): BuildBulkTurmasResult {
  const updatedPed: TurmaPedagogica[] = [...existingTurmasPedagogico];
  const updatedGlobais: TurmaConfig[] = existingTurmasGlobais.map((g) => ({
    ...g,
    letras: [...(g.letras || ['A'])],
  }));
  let updatedExcluidas = [...turmasExcluidas];

  const existingKeys = new Set(
    existingTurmasPedagogico.map(
      (t) => `${t.nome.trim().toLowerCase()}__${(t.anoLetivo || '2026').trim()}`
    )
  );

  const createdTurmas: TurmaPedagogica[] = [];
  let skippedCount = 0;
  const now = Date.now();

  drafts
    .filter((d) => d.selected && d.nomeBase.trim().length > 0)
    .forEach((draft, draftIdx) => {
      const baseNome = draft.nomeBase.trim();
      const letras = normalizeLetras(draft.letras);
      const anoLetivo = draft.anoLetivo.trim() || String(new Date().getFullYear());
      const salaPrefixo = draft.salaPrefixo.trim();

      // Garante presença na lista global (escolinha_turmas_v3)
      const globalIdx = updatedGlobais.findIndex(
        (g) =>
          g.nome.trim().toLowerCase() === baseNome.toLowerCase() &&
          g.setor.trim().toLowerCase() === draft.setor.trim().toLowerCase()
      );
      if (globalIdx === -1) {
        updatedGlobais.push({
          setor: draft.setor,
          nome: baseNome,
          letras: [...letras],
          valorPadrao: draft.valorMensalidade,
        });
      } else {
        const mergedLetras = Array.from(
          new Set([...(updatedGlobais[globalIdx].letras || []), ...letras])
        ).sort();
        updatedGlobais[globalIdx] = {
          ...updatedGlobais[globalIdx],
          letras: mergedLetras,
          valorPadrao: draft.valorMensalidade,
        };
      }

      updatedExcluidas = unmarkTurmaExcluida(baseNome, updatedExcluidas);

      const intervalosPadrao = resolverIntervalosPadraoParaTurma(
        draft.setor,
        draft.turno,
        padroesSegmento,
        anoLetivo
      );

      letras.forEach((letra, letraIdx) => {
        const nomeCompleto = `${baseNome} ${letra}`.trim();
        const dedupeKey = `${nomeCompleto.toLowerCase()}__${anoLetivo}`;

        if (existingKeys.has(dedupeKey)) {
          skippedCount += 1;
          return;
        }
        existingKeys.add(dedupeKey);
        updatedExcluidas = unmarkTurmaExcluida(nomeCompleto, updatedExcluidas);

        const novaTurma: TurmaPedagogica = {
          id: `turma-bulk-${now}-${draftIdx}-${letraIdx}`,
          nome: nomeCompleto,
          setor: draft.setor,
          anoLetivo,
          turno: draft.turno,
          valorMensalidade: draft.valorMensalidade,
          maxAlunos: Math.max(1, Number(draft.maxAlunos) || 25),
          sala: salaPrefixo ? `${salaPrefixo} ${nomeCompleto}` : '',
          status: 'Ativa',
          gradeHoraria: {
            dias: [...DIAS_SEMANA_PADRAO],
            intervalos:
              intervalosPadrao && intervalosPadrao.length > 0
                ? [...intervalosPadrao]
                : [...INTERVALOS_PADRAO],
            slots: {},
          },
        };

        updatedPed.push(novaTurma);
        createdTurmas.push(novaTurma);
      });
    });

  return {
    updatedTurmasPedagogico: updatedPed,
    updatedTurmasGlobais: updatedGlobais,
    updatedTurmasExcluidas: updatedExcluidas,
    createdTurmas,
    createdCount: createdTurmas.length,
    skippedCount,
  };
}
