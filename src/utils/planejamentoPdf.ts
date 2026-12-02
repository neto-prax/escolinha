import { PlanejamentoAulaItem } from '@/types/pedagogico';
import {
  getEstilosEstadoVisual,
  resolverEstadoVisualPlano,
} from '@/utils/rotinaAulasCalendario';
import { parseHorarioStartMinutes } from '@/utils/planejamentoHorarios';

export interface OpcoesPdfPlanejamento {
  escolaNome?: string;
  escolaLogoUrl?: string | null;
  subtitulo?: string;
  filtrosResumo?: string;
  /** Mês no formato YYYY-MM para filtragem mensal (ex: '2026-12') */
  mesReferencia?: string;
  /** Rótulo legível do mês (ex: 'Dezembro de 2026') */
  mesLabel?: string;
}

export interface GrupoDiaPlanejamentoPdf {
  dataIso: string;
  planos: PlanejamentoAulaItem[];
}

export function escapeHtmlPlanejamento(value?: string | null): string {
  if (!value) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatDataPtBr(iso?: string): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso || '-';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

const DIAS_SEMANA_EXTENSO = [
  'Domingo',
  'Segunda-feira',
  'Terça-feira',
  'Quarta-feira',
  'Quinta-feira',
  'Sexta-feira',
  'Sábado',
];

function formatDiaExtensoPtBr(iso: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  const date = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(date.getTime())) return formatDataPtBr(iso);
  const diaSemana = DIAS_SEMANA_EXTENSO[date.getDay()] || '';
  return `${diaSemana}, ${formatDataPtBr(iso)}`;
}

function getBadgeStyleInline(plan: PlanejamentoAulaItem): {
  bg: string;
  color: string;
  border: string;
  label: string;
} {
  const estado = resolverEstadoVisualPlano(plan);
  const label = getEstilosEstadoVisual(estado).shortLabel;
  if (estado === 'aprovada') {
    return { bg: '#d1fae5', color: '#065f46', border: '#6ee7b7', label };
  }
  if (estado === 'precisa_revisao') {
    return { bg: '#fef3c7', color: '#92400e', border: '#fcd34d', label };
  }
  return { bg: '#f3e8ff', color: '#6b21a8', border: '#d8b4fe', label };
}

/**
 * Ordena planos cronologicamente (data crescente + horário crescente) para impressão em PDF.
 */
export function ordenarPlanosParaPdf(planos: PlanejamentoAulaItem[]): PlanejamentoAulaItem[] {
  return [...planos].sort((a, b) => {
    if (a.dataPrevista !== b.dataPrevista) {
      return (a.dataPrevista || '').localeCompare(b.dataPrevista || '');
    }
    const diff = parseHorarioStartMinutes(a.horario) - parseHorarioStartMinutes(b.horario);
    if (diff !== 0) return diff;
    return (a.turmaNome || '').localeCompare(b.turmaNome || '');
  });
}

/**
 * Filtra os planos para o mês de referência (quando informado) e agrupa por dia em ordem cronológica.
 * Cada grupo representa um dia letivo que ocupará no mínimo 1 folha A4 inteira.
 */
export function agruparPlanosPorDiaNoMes(
  planos: PlanejamentoAulaItem[],
  mesReferencia?: string
): GrupoDiaPlanejamentoPdf[] {
  const filtrados = mesReferencia
    ? planos.filter((p) => (p.dataPrevista || '').startsWith(mesReferencia))
    : planos;

  const ordenados = ordenarPlanosParaPdf(filtrados);
  const mapa = new Map<string, PlanejamentoAulaItem[]>();

  for (const plano of ordenados) {
    const key = plano.dataPrevista || 'sem-data';
    const arr = mapa.get(key) || [];
    arr.push(plano);
    mapa.set(key, arr);
  }

  return Array.from(mapa.entries()).map(([dataIso, lista]) => ({
    dataIso,
    planos: lista,
  }));
}

/**
 * Gera o documento HTML mensal em formato A4, exibindo no mínimo 1 dia completo por folha A4
 * (cada dia inicia em uma nova folha com cabeçalho, todas as aulas daquele dia e bloco de assinaturas).
 */
export function gerarHtmlPdfPlanejamento(
  planos: PlanejamentoAulaItem[],
  opcoes: OpcoesPdfPlanejamento = {}
): string {
  const gruposPorDia = agruparPlanosPorDiaNoMes(planos, opcoes.mesReferencia);
  const totalPlanos = gruposPorDia.reduce((acc, g) => acc + g.planos.length, 0);

  const escolaNome = escapeHtmlPlanejamento(opcoes.escolaNome || 'Instituição de Ensino');
  const mesLabel = escapeHtmlPlanejamento(
    opcoes.mesLabel || opcoes.mesReferencia || ''
  );
  const subtitulo = escapeHtmlPlanejamento(
    opcoes.subtitulo ||
      (mesLabel
        ? `Planejamento Mensal de Aulas — ${mesLabel}`
        : 'Planejamento Mensal de Aulas & Objetivos BNCC')
  );
  const filtrosResumo = escapeHtmlPlanejamento(opcoes.filtrosResumo || '');
  const geradoEm = new Date().toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const logoHtml = opcoes.escolaLogoUrl
    ? `<img src="${escapeHtmlPlanejamento(opcoes.escolaLogoUrl)}" alt="Logo" class="school-logo" />`
    : '';

  const sheetsHtml =
    gruposPorDia.length === 0
      ? `
        <section class="day-sheet">
          <div class="sheet-top">
            <header class="doc-header">
              <div class="doc-header-left">
                ${logoHtml}
                <div>
                  <h1 class="school-name">${escolaNome}</h1>
                  <p class="doc-subtitle">${subtitulo}</p>
                </div>
              </div>
              <div class="doc-meta">
                <div><strong>Gerado em:</strong> ${geradoEm}</div>
                <div><strong>Total de aulas:</strong> 0</div>
              </div>
            </header>
            <div class="empty-box">Nenhum plano de aula encontrado para este mês e filtros selecionados.</div>
          </div>
        </section>
      `
      : gruposPorDia
          .map((grupo, diaIdx) => {
            const totalAprovadas = grupo.planos.filter(
              (p) => resolverEstadoVisualPlano(p) === 'aprovada'
            ).length;
            const totalRevisar = grupo.planos.filter(
              (p) => resolverEstadoVisualPlano(p) === 'precisa_revisao'
            ).length;
            const totalPendentes = grupo.planos.length - totalAprovadas - totalRevisar;

            const cardsHtml = grupo.planos
              .map((p, index) => {
                const badge = getBadgeStyleInline(p);
                return `
                  <article class="plan-card">
                    <div class="plan-header">
                      <div class="plan-meta">
                        <span class="pill pill-time">${escapeHtmlPlanejamento(p.horario)}</span>
                        <span class="pill pill-turma">${escapeHtmlPlanejamento(p.turmaNome)}</span>
                        <span class="pill pill-disc">${escapeHtmlPlanejamento(p.disciplinaNome)}</span>
                        ${p.cicloNome ? `<span class="pill pill-ciclo">${escapeHtmlPlanejamento(p.cicloNome)}</span>` : ''}
                      </div>
                      <span class="status-badge" style="background:${badge.bg};color:${badge.color};border-color:${badge.border};">
                        ${escapeHtmlPlanejamento(badge.label)}
                      </span>
                    </div>

                    <h3 class="plan-title">${index + 1}. ${escapeHtmlPlanejamento(p.titulo)}</h3>

                    <div class="plan-grid">
                      <div class="field full">
                        <div class="field-label">Conteúdo Programático</div>
                        <div class="field-value">${escapeHtmlPlanejamento(p.conteudoProgramatico).replace(/\n/g, '<br/>') || '—'}</div>
                      </div>

                      ${
                        p.objetivosBncc
                          ? `<div class="field full">
                               <div class="field-label">Objetivos / Habilidades BNCC</div>
                               <div class="field-value">${escapeHtmlPlanejamento(p.objetivosBncc).replace(/\n/g, '<br/>')}</div>
                             </div>`
                          : ''
                      }

                      ${
                        p.metodologia
                          ? `<div class="field">
                               <div class="field-label">Metodologia / Estratégia</div>
                               <div class="field-value">${escapeHtmlPlanejamento(p.metodologia).replace(/\n/g, '<br/>')}</div>
                             </div>`
                          : ''
                      }

                      ${
                        p.materiaisNecessarios
                          ? `<div class="field">
                               <div class="field-label">Recursos e Materiais</div>
                               <div class="field-value">${escapeHtmlPlanejamento(p.materiaisNecessarios).replace(/\n/g, '<br/>')}</div>
                             </div>`
                          : ''
                      }

                      ${
                        p.tarefaCasa
                          ? `<div class="field full">
                               <div class="field-label">Tarefa de Casa / Fixação</div>
                               <div class="field-value">${escapeHtmlPlanejamento(p.tarefaCasa).replace(/\n/g, '<br/>')}</div>
                             </div>`
                          : ''
                      }

                      ${
                        p.revisaoStatus === 'precisa_revisao' && p.revisaoObservacao
                          ? `<div class="field full review-note">
                               <div class="field-label">Observação da Revisão${p.revisadoPor ? ` (${escapeHtmlPlanejamento(p.revisadoPor)})` : ''}</div>
                               <div class="field-value">${escapeHtmlPlanejamento(p.revisaoObservacao).replace(/\n/g, '<br/>')}</div>
                             </div>`
                          : ''
                      }
                    </div>
                  </article>
                `;
              })
              .join('\n');

            return `
              <section class="day-sheet" data-day="${escapeHtmlPlanejamento(grupo.dataIso)}">
                <div class="sheet-top">
                  <header class="doc-header">
                    <div class="doc-header-left">
                      ${logoHtml}
                      <div>
                        <h1 class="school-name">${escolaNome}</h1>
                        <p class="doc-subtitle">${subtitulo}</p>
                      </div>
                    </div>
                    <div class="doc-meta">
                      <div><strong>Folha do Dia:</strong> ${diaIdx + 1} / ${gruposPorDia.length}</div>
                      <div><strong>Aulas no Mês:</strong> ${totalPlanos}</div>
                      <div><strong>Gerado em:</strong> ${geradoEm}</div>
                    </div>
                  </header>

                  ${filtrosResumo ? `<div class="filters-bar"><strong>Filtros aplicados:</strong> ${filtrosResumo}</div>` : ''}

                  <div class="day-banner">
                    <div>
                      <span class="day-banner-eyebrow">Planejamento Diário</span>
                      <h2 class="day-banner-title">${escapeHtmlPlanejamento(formatDiaExtensoPtBr(grupo.dataIso))}</h2>
                    </div>
                    <div class="day-banner-stats">
                      <span><strong>${grupo.planos.length}</strong> aula(s)</span>
                      <span><strong>${totalPendentes}</strong> aguardando</span>
                      <span><strong>${totalAprovadas}</strong> OK</span>
                      <span><strong>${totalRevisar}</strong> revisar</span>
                    </div>
                  </div>

                  <main class="day-plans">
                    ${cardsHtml}
                  </main>
                </div>

                <footer class="signatures">
                  <div class="sig-line">Assinatura do(a) Professor(a)</div>
                  <div class="sig-line">Assinatura da Coordenação Pedagógica</div>
                </footer>
              </section>
            `;
          })
          .join('\n');

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <title>Planejamento Mensal — ${escolaNome}${mesLabel ? ` (${mesLabel})` : ''}</title>
  <style>
    @page {
      size: A4 portrait;
      margin: 12mm;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 0;
      font-family: 'Segoe UI', Roboto, Arial, sans-serif;
      color: #1e293b;
      background: #e2e8f0;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .day-sheet {
      width: 100%;
      max-width: 210mm;
      min-height: 270mm;
      margin: 12px auto;
      padding: 12mm;
      background: #ffffff;
      box-shadow: 0 2px 10px rgba(15, 23, 42, 0.08);
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      page-break-after: always;
      break-after: page;
    }
    .day-sheet:last-of-type {
      page-break-after: auto;
      break-after: auto;
    }
    .doc-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      border-bottom: 2px solid #7c3aed;
      padding-bottom: 8px;
      margin-bottom: 10px;
    }
    .doc-header-left {
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .school-logo {
      max-height: 44px;
      max-width: 105px;
      object-fit: contain;
    }
    .school-name {
      margin: 0;
      font-size: 15px;
      font-weight: 800;
      color: #0f172a;
      text-transform: uppercase;
      letter-spacing: 0.3px;
    }
    .doc-subtitle {
      margin: 2px 0 0;
      font-size: 11.5px;
      font-weight: 600;
      color: #6d28d9;
      text-transform: capitalize;
    }
    .doc-meta {
      text-align: right;
      font-size: 9.5px;
      color: #64748b;
      line-height: 1.45;
    }
    .filters-bar {
      font-size: 10px;
      color: #475569;
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 6px;
      padding: 5px 9px;
      margin-bottom: 10px;
    }
    .day-banner {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      background: #f5f3ff;
      border: 1px solid #ddd6fe;
      border-left: 4px solid #7c3aed;
      border-radius: 7px;
      padding: 8px 12px;
      margin-bottom: 12px;
      flex-wrap: wrap;
    }
    .day-banner-eyebrow {
      display: block;
      font-size: 9px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      color: #6d28d9;
    }
    .day-banner-title {
      margin: 1px 0 0;
      font-size: 14px;
      font-weight: 800;
      color: #1e1b4b;
    }
    .day-banner-stats {
      display: flex;
      gap: 8px;
      font-size: 10px;
      color: #475569;
    }
    .day-banner-stats span {
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 999px;
      padding: 2px 8px;
    }
    .plan-card {
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      padding: 10px 12px;
      margin-bottom: 10px;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .plan-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      margin-bottom: 6px;
      flex-wrap: wrap;
    }
    .plan-meta {
      display: flex;
      flex-wrap: wrap;
      gap: 5px;
      align-items: center;
    }
    .pill {
      display: inline-block;
      font-size: 10px;
      font-weight: 600;
      padding: 2px 7px;
      border-radius: 4px;
      border: 1px solid #e2e8f0;
    }
    .pill-time { background: #faf5ff; color: #6b21a8; border-color: #e9d5ff; font-family: monospace; }
    .pill-turma { background: #eef2ff; color: #3730a3; border-color: #c7d2fe; }
    .pill-disc { background: #eff6ff; color: #1d4ed8; border-color: #bfdbfe; }
    .pill-ciclo { background: #f8fafc; color: #475569; }
    .status-badge {
      font-size: 10px;
      font-weight: 700;
      padding: 2px 8px;
      border-radius: 999px;
      border: 1px solid transparent;
    }
    .plan-title {
      margin: 0 0 8px;
      font-size: 13px;
      font-weight: 700;
      color: #0f172a;
    }
    .plan-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 6px 10px;
    }
    .field {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 5px;
      padding: 6px 8px;
    }
    .field.full {
      grid-column: 1 / -1;
    }
    .field.review-note {
      background: #fffbeb;
      border-color: #fcd34d;
    }
    .field-label {
      font-size: 9.5px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.3px;
      color: #64748b;
      margin-bottom: 2px;
    }
    .field-value {
      font-size: 11px;
      color: #1e293b;
      line-height: 1.45;
    }
    .empty-box {
      padding: 24px;
      text-align: center;
      border: 1px dashed #cbd5e1;
      border-radius: 8px;
      color: #64748b;
      font-size: 12px;
    }
    .signatures {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 32px;
      margin-top: 20px;
      padding-top: 12px;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .sig-line {
      border-top: 1px solid #64748b;
      padding-top: 5px;
      text-align: center;
      font-size: 10.5px;
      color: #475569;
    }
    .print-toolbar {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 8px;
      padding: 10px 16px;
      background: #0f172a;
      color: #f8fafc;
      position: sticky;
      top: 0;
      z-index: 10;
    }
    .print-toolbar-info {
      font-size: 12px;
      color: #cbd5e1;
    }
    .print-toolbar-actions {
      display: flex;
      gap: 8px;
    }
    .print-btn {
      background: #7c3aed;
      color: #fff;
      border: none;
      border-radius: 6px;
      padding: 7px 14px;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
    }
    .close-btn {
      background: #fff;
      color: #334155;
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      padding: 7px 12px;
      font-size: 12px;
      cursor: pointer;
    }
    @media print {
      body { background: #ffffff; }
      .print-toolbar { display: none !important; }
      .day-sheet {
        max-width: none;
        min-height: 265mm;
        margin: 0;
        padding: 0;
        box-shadow: none;
      }
    }
  </style>
</head>
<body>
  <div class="print-toolbar">
    <div class="print-toolbar-info">
      <strong>Impressão Mensal (1 dia por folha A4):</strong> ${gruposPorDia.length} folha(s) de dia • ${totalPlanos} aula(s)
    </div>
    <div class="print-toolbar-actions">
      <button class="close-btn" onclick="window.close()">Fechar</button>
      <button class="print-btn" onclick="window.print()">Salvar / Imprimir PDF (A4)</button>
    </div>
  </div>

  ${sheetsHtml}

  <script>
    window.addEventListener('load', function () {
      setTimeout(function () { window.print(); }, 250);
    });
  </script>
</body>
</html>`;
}

/**
 * Detecta se a aplicação está rodando em ambiente local (localhost / 127.0.0.1 / DEV).
 * Usado para exibir botões auxiliares de teste de layout que nunca aparecem em produção.
 */
export function isLocalPreviewEnvironment(
  hostname?: string,
  isDev?: boolean
): boolean {
  const host =
    hostname !== undefined
      ? hostname
      : typeof window !== 'undefined'
      ? window.location.hostname
      : '';
  const devFlag =
    isDev !== undefined
      ? isDev
      : Boolean((import.meta as any)?.env?.DEV);

  return (
    devFlag ||
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '::1'
  );
}

/**
 * Gera um conjunto em memória (não salvo no banco) de planos de exemplo em 3 dias do mês
 * para testar a formatação A4 mensal (1 dia por folha) em ambiente local.
 */
export function criarPlanejamentoExemploParaTestePdf(
  mesReferencia: string
): PlanejamentoAulaItem[] {
  const mes = /^\d{4}-\d{2}$/.test(mesReferencia)
    ? mesReferencia
    : new Date().toISOString().slice(0, 7);

  return [
    {
      id: 'preview-dia1-aula1',
      turmaId: 'preview-turma-1',
      turmaNome: '1º Ano A',
      disciplinaId: 'preview-mat-1',
      disciplinaNome: 'Língua Portuguesa',
      cicloId: 'b1',
      cicloNome: '1º Bimestre',
      dataPrevista: `${mes}-02`,
      horario: '07:30 - 08:20',
      titulo: 'Leitura Compartilhada e Interpretação de Contos',
      objetivosBncc: 'EF01LP16 — Ler e compreender, em colaboração com os colegas e com a ajuda do professor, textos narrativos curtos.',
      conteudoProgramatico: 'Roda de leitura com identificação de personagens, cenário e sequência narrativa (início, meio e fim).',
      metodologia: 'Leitura dialogada em círculo seguida de registro ilustrado no caderno.',
      materiaisNecessarios: 'Livro paradidático, lápis de cor e folhas A4.',
      tarefaCasa: 'Recontar a história para a família e desenhar a cena favorita.',
      status: 'Planejada',
      revisaoStatus: 'aprovado',
      revisadoPor: 'Coordenação Pedagógica',
    },
    {
      id: 'preview-dia1-aula2',
      turmaId: 'preview-turma-1',
      turmaNome: '1º Ano A',
      disciplinaId: 'preview-mat-2',
      disciplinaNome: 'Matemática',
      cicloId: 'b1',
      cicloNome: '1º Bimestre',
      dataPrevista: `${mes}-02`,
      horario: '08:20 - 09:10',
      titulo: 'Adição com Material Dourado',
      objetivosBncc: 'EF01MA06 — Construir fatos básicos da adição e utilizá-los em procedimentos de cálculo.',
      conteudoProgramatico: 'Agrupamento de unidades em dezenas utilizando material concreto.',
      metodologia: 'Atividade em duplas com desafios práticos na mesa.',
      materiaisNecessarios: 'Kit de Material Dourado e fichas numéricas.',
      tarefaCasa: 'Resolver exercícios 1 a 4 da página 28.',
      status: 'Planejada',
      revisaoStatus: 'pendente',
    },
    {
      id: 'preview-dia2-aula1',
      turmaId: 'preview-turma-1',
      turmaNome: '1º Ano A',
      disciplinaId: 'preview-mat-3',
      disciplinaNome: 'Ciências Naturais',
      cicloId: 'b1',
      cicloNome: '1º Bimestre',
      dataPrevista: `${mes}-03`,
      horario: '09:30 - 10:20',
      titulo: 'Partes das Plantas e Fotossíntese',
      objetivosBncc: 'EF01CI01 — Comparar características de diferentes materiais e seres vivos presentes no ambiente.',
      conteudoProgramatico: 'Raiz, caule, folhas, flores e frutos: funções principais e cuidados com o jardim da escola.',
      metodologia: 'Observação guiada no pátio e montagem de cartaz coletivo.',
      materiaisNecessarios: 'Lupas, cartolina, cola e etiquetas.',
      status: 'Planejada',
      revisaoStatus: 'precisa_revisao',
      revisaoObservacao: 'Incluir atividade adaptada para alunos em fase inicial de alfabetização.',
      revisadoPor: 'Coordenação Pedagógica',
    },
    {
      id: 'preview-dia3-aula1',
      turmaId: 'preview-turma-2',
      turmaNome: '2º Ano B',
      disciplinaId: 'preview-mat-4',
      disciplinaNome: 'História & Geografia',
      cicloId: 'b1',
      cicloNome: '1º Bimestre',
      dataPrevista: `${mes}-04`,
      horario: '10:20 - 11:10',
      titulo: 'O Bairro e os Pontos de Referência',
      objetivosBncc: 'EF02GE08 — Identificar e elaborar diferentes formas de representação (desenhos, mapas mentais, maquetes).',
      conteudoProgramatico: 'Mapeamento afetivo do trajeto casa-escola e identificação de espaços públicos do bairro.',
      metodologia: 'Construção de mapa mental coletivo no quadro e registro individual.',
      materiaisNecessarios: 'Papel kraft, canetinhas e régua.',
      tarefaCasa: 'Entrevistar um responsável sobre como era o bairro há 10 anos.',
      status: 'Planejada',
      revisaoStatus: 'aprovado',
      revisadoPor: 'Coordenação Pedagógica',
    },
  ];
}

/**
 * Abre a janela de impressão/PDF A4 mensal (1 dia por folha).
 * Retorna false caso o navegador bloqueie o pop-up.
 */
export function abrirPdfPlanejamento(
  planos: PlanejamentoAulaItem[],
  opcoes: OpcoesPdfPlanejamento = {}
): boolean {
  const html = gerarHtmlPdfPlanejamento(planos, opcoes);
  const win = window.open('', '_blank', 'width=960,height=800');
  if (!win) return false;
  win.document.open();
  win.document.write(html);
  win.document.close();
  return true;
}
