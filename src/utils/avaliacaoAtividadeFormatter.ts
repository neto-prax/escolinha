import {
  AvaliacaoAtividadeDocumento,
  DEFAULT_FORMATACAO_AVALIACAO_ATIVIDADE,
  FormatacaoAvaliacaoAtividadeConfig,
  QuestaoItem,
} from '@/types/avaliacaoAtividade';

function normalizeTitle(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const MATH_SYMBOLS: Record<string, string> = {
  '\\pm': '±',
  '\\times': '×',
  '\\cdot': '·',
  '\\div': '÷',
  '\\leq': '≤',
  '\\le': '≤',
  '\\geq': '≥',
  '\\ge': '≥',
  '\\neq': '≠',
  '\\ne': '≠',
  '\\approx': '≈',
  '\\pi': 'π',
  '\\alpha': 'α',
  '\\beta': 'β',
  '\\gamma': 'γ',
  '\\theta': 'θ',
  '\\Delta': 'Δ',
  '\\delta': 'δ',
  '\\infty': '∞',
  '\\sum': '∑',
  '\\rightarrow': '→',
  '\\to': '→',
  '\\circ': '°',
};

/**
 * Converte expressões matemáticas em sintaxe LaTeX escolar (\frac, \sqrt, ^, _, símbolos)
 * em HTML semântico com tipografia matemática limpa (funciona offline e em impressão/PDF).
 */
export function renderMathToHtml(expr: string, displayMode = false): string {
  let html = escapeHtml(expr.trim());

  // 1. Sobrescrito e subscrito primeiro (para permitir x^{2} dentro de \sqrt{} e \frac{}{})
  html = html.replace(/\^\{([^{}]+)\}/g, '<sup>$1</sup>');
  html = html.replace(/_\{([^{}]+)\}/g, '<sub>$1</sub>');
  html = html.replace(/\^([A-Za-z0-9+-])/g, '<sup>$1</sup>');
  html = html.replace(/_([A-Za-z0-9+-])/g, '<sub>$1</sub>');

  // 2. Raiz quadrada \sqrt{...} e frações \frac{...}{...} (múltiplas passadas para aninhamento como Bhaskara)
  for (let i = 0; i < 3; i++) {
    html = html.replace(
      /\\sqrt\{([^{}]+)\}/g,
      '<span class="math-sqrt"><span class="math-radical">&radic;</span><span class="math-radicand">$1</span></span>'
    );
    html = html.replace(
      /\\frac\{([^{}]+)\}\{([^{}]+)\}/g,
      '<span class="math-frac"><span class="math-num">$1</span><span class="math-den">$2</span></span>'
    );
  }

  // 3. Símbolos matemáticos
  for (const [cmd, sym] of Object.entries(MATH_SYMBOLS)) {
    html = html.split(cmd).join(sym);
  }

  return displayMode
    ? `<div class="math-display">${html}</div>`
    : `<span class="math-inline">${html}</span>`;
}

/**
 * Formata texto rico de enunciados/opções com segurança (escapa HTML primeiro):
 * - Suporta **negrito**
 * - Suporta equações em bloco $$...$$ e inline $...$
 * - Preserva quebras de linha
 */
export function formatarTextoRicoQuestao(raw: string): string {
  if (!raw) return '';
  const tokens: string[] = [];
  const pushToken = (html: string) => {
    const idx = tokens.length;
    tokens.push(html);
    return `@@MATHTOKEN${idx}@@`;
  };

  let texto = raw.replace(/\$\$([\s\S]+?)\$\$/g, (_, expr) => pushToken(renderMathToHtml(expr, true)));
  texto = texto.replace(/\$([^$\n]+?)\$/g, (_, expr) => pushToken(renderMathToHtml(expr, false)));
  texto = escapeHtml(texto);
  texto = texto.replace(/\*\*([^*]+?)\*\*/g, '<strong>$1</strong>');
  texto = texto.replace(/\n/g, '<br/>');
  texto = texto.replace(/@@MATHTOKEN(\d+)@@/g, (_, idxStr) => tokens[Number(idxStr)] || '');

  return texto;
}

function formatarNumeroPtBr(val: number): string {
  return val.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 2 });
}

/**
 * Determina se o documento deve ser renderizado em modo "Página Inteira"
 * (sem cabeçalho, sem borda e ocupando todo o espaço útil da página).
 */
export function isModoPaginaInteira(
  doc: Pick<AvaliacaoAtividadeDocumento, 'titulo' | 'paginaInteira'>
): boolean {
  if (doc.paginaInteira) return true;
  return normalizeTitle(doc.titulo || '') === 'pagina inteira';
}

/**
 * Resolve a formatação efetiva a aplicar ao documento.
 * Em modo "Página Inteira", remove cabeçalho, borda, orientações, tabela de respostas e rodapé
 * e reduz as margens para que o conteúdo ocupe todo o espaço da folha.
 */
export function resolverFormatacaoEfetiva(
  config: FormatacaoAvaliacaoAtividadeConfig,
  doc: Pick<AvaliacaoAtividadeDocumento, 'titulo' | 'paginaInteira'>
): FormatacaoAvaliacaoAtividadeConfig {
  const merged: FormatacaoAvaliacaoAtividadeConfig = {
    ...DEFAULT_FORMATACAO_AVALIACAO_ATIVIDADE,
    ...config,
    camposAluno: {
      ...DEFAULT_FORMATACAO_AVALIACAO_ATIVIDADE.camposAluno,
      ...(config?.camposAluno || {}),
    },
  };

  if (isModoPaginaInteira(doc)) {
    return {
      ...merged,
      mostrarCabecalho: false,
      mostrarOrientacoes: false,
      mostrarTabelaRespostas: false,
      mostrarBorda: false,
      estiloBorda: 'none',
      mostrarRodape: false,
      margemMm: 4,
    };
  }
  return merged;
}

/**
 * Soma a pontuação total das questões avaliativas (ignora blocos de texto de apoio).
 */
export function calcularPontuacaoTotal(questoes: QuestaoItem[]): number {
  const total = questoes.reduce((acc, q) => {
    if (q.tipo === 'texto_apoio') return acc;
    const pts = Number(q.pontos);
    return acc + (Number.isFinite(pts) && pts > 0 ? pts : 0);
  }, 0);
  return Math.round((total + Number.EPSILON) * 100) / 100;
}

export function formatarRotuloQuestao(
  indiceBase1: number,
  estilo: FormatacaoAvaliacaoAtividadeConfig['numeracaoQuestoes']
): string {
  if (estilo === 'Questão 01 -') return `Questão ${String(indiceBase1).padStart(2, '0')} -`;
  if (estilo === '1)') return `${indiceBase1})`;
  if (estilo === 'Questão 1:') return `Questão ${indiceBase1}:`;
  return `${indiceBase1}.`;
}

export function formatarRotuloAlternativa(
  indiceBase0: number,
  estilo: FormatacaoAvaliacaoAtividadeConfig['numeracaoAlternativas']
): string {
  const letra = String.fromCharCode(65 + (indiceBase0 % 26));
  if (estilo === 'a)') return `${letra.toLowerCase()})`;
  if (estilo === '(A)') return `(${letra})`;
  return `${letra})`;
}

/**
 * Gera o HTML completo formatado em A4 seguindo o template oficial de prova/atividade.
 */
export function gerarHtmlImpressaoDocumento(
  doc: AvaliacaoAtividadeDocumento,
  config: FormatacaoAvaliacaoAtividadeConfig,
  opcoes: { comGabarito?: boolean } = {}
): string {
  const efetiva = resolverFormatacaoEfetiva(config, doc);
  const paginaInteira = isModoPaginaInteira(doc);
  const comGabarito = Boolean(opcoes.comGabarito);
  const totalPontos = calcularPontuacaoTotal(doc.questoes);
  const questoesNumeradas = doc.questoes.filter((q) => q.tipo !== 'texto_apoio');
  const questoesObjetivas = questoesNumeradas
    .map((q, idx) => ({ q, numero: idx + 1 }))
    .filter(({ q }) => q.tipo === 'multipla_escolha' || q.tipo === 'caixas_selecao' || q.tipo === 'verdadeiro_falso');

  const dataFormatada = doc.dataAplicacao
    ? new Date(`${doc.dataAplicacao}T12:00:00`).toLocaleDateString('pt-BR')
    : '_____/_____/________';

  const corPrincipal = efetiva.corBorda || '#16a34a';
  const corSecundaria = efetiva.corSecundaria || '#86c166';

  const temBorda = efetiva.mostrarBorda && efetiva.estiloBorda !== 'none';
  const bordaRegra = temBorda
    ? `${efetiva.espessuraBordaPx}px ${efetiva.estiloBorda} ${corPrincipal}`
    : 'none';
  const bordaRaio = temBorda && efetiva.bordaArredondada ? '10px' : '0px';
  const padInternoMm = temBorda ? 5 : 0;

  // Cabeçalho institucional no formato oficial (caixa arredondada com logo à esquerda + grade de campos à direita)
  const logoHtml = efetiva.logoUrl
    ? `<img src="${escapeHtml(efetiva.logoUrl)}" alt="${escapeHtml(efetiva.nomeEscola)}" class="logo-escola-img" />`
    : `<div class="logo-escola-texto">
        <div class="logo-escola-nome">${escapeHtml(efetiva.nomeEscola || 'Escola')}</div>
        ${efetiva.subtituloEscola ? `<div class="logo-escola-sub">${escapeHtml(efetiva.subtituloEscola)}</div>` : ''}
      </div>`;

  const cabecalhoHtml = efetiva.mostrarCabecalho
    ? `
      <header class="doc-header-box">
        <div class="doc-header-logo">
          ${logoHtml}
        </div>
        <div class="doc-header-grid">
          <div class="header-row">
            ${efetiva.camposAluno.nome ? `<div class="header-cell flex-grow-3"><strong>Educando(a):</strong></div>` : ''}
            ${efetiva.camposAluno.turma ? `<div class="header-cell flex-grow-1"><strong>Turma:</strong> ${escapeHtml(doc.turma || '')}</div>` : ''}
          </div>
          <div class="header-row">
            <div class="header-cell flex-grow-2"><strong>Componente Curricular:</strong> ${escapeHtml(doc.disciplina || '')}</div>
            ${efetiva.camposAluno.data ? `<div class="header-cell flex-grow-1"><strong>Data:</strong> ${escapeHtml(dataFormatada)}</div>` : ''}
          </div>
          <div class="header-row">
            ${
              efetiva.camposAluno.professor
                ? `<div class="header-cell flex-grow-2"><strong>Educador(a):</strong> ${escapeHtml(efetiva.nomeEducadorPadrao || '')}</div>`
                : ''
            }
            ${
              efetiva.camposAluno.nota
                ? `<div class="header-cell flex-peso"><strong>Peso:</strong> ${totalPontos > 0 ? formatarNumeroPtBr(totalPontos) : '____'}</div>
                   <div class="header-cell flex-nota"><strong>Nota:</strong></div>`
                : ''
            }
          </div>
        </div>
      </header>
    `
    : '';

  // Caixa de Orientações Metodológicas
  const linhasOrientacoes = (efetiva.orientacoesTexto || '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  const orientacoesHtml =
    efetiva.mostrarOrientacoes && linhasOrientacoes.length > 0
      ? `
      <section class="orientacoes-box">
        <div class="orientacoes-titulo">${escapeHtml(efetiva.tituloOrientacoes || 'ORIENTAÇÕES METODOLÓGICAS:')}</div>
        <div class="orientacoes-sub">Instruções:</div>
        <ul class="orientacoes-lista">
          ${linhasOrientacoes.map((linha) => `<li><span class="seta">➢</span> ${formatarTextoRicoQuestao(linha)}</li>`).join('')}
        </ul>
      </section>
    `
      : '';

  // Tabela de Respostas (aparece apenas em avaliações com questões objetivas)
  let tabelaRespostasHtml = '';
  if (doc.categoria === 'avaliacao' && efetiva.mostrarTabelaRespostas && questoesObjetivas.length > 0) {
    const maxOpcoes = Math.max(
      2,
      ...questoesObjetivas.map(({ q }) => (q.tipo === 'verdadeiro_falso' ? 2 : q.opcoes?.length || 4))
    );
    const primeiraObj = String(questoesObjetivas[0].numero).padStart(2, '0');
    const ultimaObj = String(questoesObjetivas[questoesObjetivas.length - 1].numero).padStart(2, '0');

    const headerCols = questoesObjetivas
      .map(({ numero }) => `<th><u>Q.${numero}</u></th>`)
      .join('');

    const rowsHtml = Array.from({ length: maxOpcoes })
      .map((_, rowIdx) => {
        const letra = String.fromCharCode(97 + (rowIdx % 26));
        const cells = questoesObjetivas
          .map(({ q }) => {
            const lista =
              q.tipo === 'verdadeiro_falso' && (!q.opcoes || q.opcoes.length === 0)
                ? [
                    { id: 'v', texto: 'V', correta: false },
                    { id: 'f', texto: 'F', correta: false },
                  ]
                : q.opcoes || [];
            const op = lista[rowIdx];
            if (!op) return '<td></td>';
            const mark = comGabarito && op.correta ? ' class="gabarito-cell"' : '';
            return `<td${mark}>${letra}</td>`;
          })
          .join('');
        return `<tr class="${rowIdx % 2 === 0 ? 'row-tinted' : 'row-white'}">${cells}</tr>`;
      })
      .join('');

    tabelaRespostasHtml = `
      <section class="resumo-e-gabarito">
        <div class="resumo-texto">
          <div>Esta ${doc.categoria === 'avaliacao' ? 'avaliação' : 'atividade'} possui ${questoesNumeradas.length} ${
            questoesNumeradas.length === 1 ? 'questão' : 'questões'
          }</div>
          <div>Após a realização, preencha a tabela que segue com as respostas das questões ${primeiraObj} a ${ultimaObj}.</div>
        </div>
        <table class="tabela-respostas">
          <thead>
            <tr class="tabela-banner"><th colspan="${questoesObjetivas.length}">TABELA DE RESPOSTAS</th></tr>
            <tr class="tabela-cols">${headerCols}</tr>
          </thead>
          <tbody>
            ${rowsHtml}
          </tbody>
        </table>
      </section>
    `;
  }

  // Questões
  let numeroQuestao = 0;
  const questoesHtml = doc.questoes
    .map((q) => {
      const temTexto = Boolean(q.enunciado && q.enunciado.trim().length > 0);
      const larguraImg = Math.min(100, Math.max(20, q.imagemLarguraPct || (paginaInteira ? 100 : 65)));
      const imagemHtml = q.imagemUrl
        ? `<figure class="questao-figura${paginaInteira ? ' figura-pagina-inteira' : ''}">
            <img src="${escapeHtml(q.imagemUrl)}" alt="${escapeHtml(q.imagemLegenda || 'Imagem da questão')}" style="max-width: ${larguraImg}%;" />
            ${q.imagemLegenda ? `<figcaption>${formatarTextoRicoQuestao(q.imagemLegenda)}</figcaption>` : ''}
          </figure>`
        : '';

      if (q.tipo === 'texto_apoio') {
        return `
          <div class="questao-bloco ${paginaInteira ? 'bloco-pagina-inteira' : 'texto-apoio'}">
            ${temTexto ? `<div class="enunciado">${formatarTextoRicoQuestao(q.enunciado)}</div>` : ''}
            ${imagemHtml}
          </div>
        `;
      }

      const listaOpcoes =
        q.tipo === 'verdadeiro_falso' && (!q.opcoes || q.opcoes.length === 0)
          ? [
              { id: 'v', texto: 'Verdadeiro', correta: false },
              { id: 'f', texto: 'Falso', correta: false },
            ]
          : q.opcoes || [];

      const ehSomenteImagemPaginaInteira =
        paginaInteira &&
        !temTexto &&
        Boolean(q.imagemUrl) &&
        listaOpcoes.length === 0 &&
        q.tipo !== 'resposta_curta' &&
        q.tipo !== 'paragrafo';

      if (ehSomenteImagemPaginaInteira) {
        return `
          <div class="questao-bloco bloco-pagina-inteira">
            ${imagemHtml}
          </div>
        `;
      }

      numeroQuestao += 1;
      const rotulo = formatarRotuloQuestao(numeroQuestao, efetiva.numeracaoQuestoes);
      const valorNumerico = Number(q.pontos);
      const pontosTag =
        Number.isFinite(valorNumerico) && valorNumerico > 0
          ? `<span class="pontos">(${formatarNumeroPtBr(valorNumerico)})</span>`
          : '';

      let corpoHtml = '';
      if (q.tipo === 'multipla_escolha' || q.tipo === 'caixas_selecao' || q.tipo === 'verdadeiro_falso') {
        const marcador = q.tipo === 'caixas_selecao' ? '☐' : '';
        const usarDuasColunas = efetiva.alternativasEmDuasColunas && listaOpcoes.length >= 2;
        corpoHtml = `<div class="opcoes-lista ${usarDuasColunas ? 'opcoes-2col' : ''}">${listaOpcoes
          .map((op, idx) => {
            const altLabel = formatarRotuloAlternativa(idx, efetiva.numeracaoAlternativas);
            const gabaritoMark = comGabarito && op.correta ? ' <span class="gabarito-tag">✓ Correta</span>' : '';
            const temTextoOp = Boolean(op.texto && op.texto.trim().length > 0);
            const temImagemOp = Boolean(op.imagemUrl && op.imagemUrl.trim().length > 0);
            const textoOpcao = temTextoOp ? formatarTextoRicoQuestao(op.texto) : temImagemOp ? '' : '&nbsp;';
            const larguraOpPx = Math.max(48, Math.min(360, Number(op.imagemLarguraPx) || 140));
            const imagemOpHtml = temImagemOp
              ? `<div class="opcao-imagem-wrap"><img src="${escapeHtml(op.imagemUrl!)}" alt="Alternativa ${escapeHtml(altLabel)}" class="opcao-imagem" style="max-width: ${larguraOpPx}px;" /></div>`
              : '';
            return `<div class="opcao-item">${marcador ? `<span class="caixa">${marcador}</span> ` : ''}<strong>${altLabel}</strong> ${textoOpcao}${gabaritoMark}${imagemOpHtml}</div>`;
          })
          .join('')}</div>`;
      } else {
        const qtdLinhas = q.linhasResposta || (q.tipo === 'resposta_curta' ? 2 : 5);
        corpoHtml = `<div class="linhas-resposta">${Array.from({ length: qtdLinhas })
          .map(() => '<div class="linha-escrita"></div>')
          .join('')}</div>`;
      }

      const enunciadoHtml =
        paginaInteira && !temTexto
          ? ''
          : `<div class="enunciado">${paginaInteira ? '' : `<strong>${rotulo}</strong> `}${
              temTexto ? formatarTextoRicoQuestao(q.enunciado) : ''
            } ${pontosTag}</div>`;

      return `
        <div class="questao-bloco${paginaInteira ? ' bloco-pagina-inteira' : ''}">
          ${enunciadoHtml}
          ${imagemHtml}
          ${corpoHtml}
        </div>
      `;
    })
    .join('');

  const rodapeHtml =
    efetiva.mostrarRodape && efetiva.textoRodape
      ? `<footer class="doc-footer">${escapeHtml(efetiva.textoRodape)}</footer>`
      : '';

  const tituloVisivel =
    !paginaInteira || normalizeTitle(doc.titulo || '') !== 'pagina inteira'
      ? `<h1 class="doc-titulo">${escapeHtml(doc.titulo || (doc.categoria === 'avaliacao' ? 'Avaliação' : 'Atividade'))}${
          comGabarito ? ' — GABARITO' : ''
        }</h1>`
      : '';

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(doc.titulo || 'Documento Pedagógico')}</title>
  <style>
    @page {
      size: A4 portrait;
      margin: ${efetiva.margemMm}mm;
    }
    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    html, body {
      margin: 0;
      padding: 0;
      font-family: ${efetiva.fonte};
      font-size: ${efetiva.tamanhoFontePx}px;
      line-height: ${efetiva.espacamentoLinhas};
      color: #0f172a;
      background: #e2e8f0;
    }
    .page-frame {
      display: none;
    }
    .folha {
      width: 210mm;
      min-height: 297mm;
      margin: 12px auto;
      padding: ${efetiva.margemMm}mm;
      background: #ffffff;
      box-shadow: 0 2px 14px rgba(15, 23, 42, 0.14);
    }
    .folha-borda {
      width: 100%;
      min-height: calc(297mm - ${efetiva.margemMm * 2}mm);
      border: ${bordaRegra};
      border-radius: ${bordaRaio};
      padding: ${padInternoMm}mm;
      background: #ffffff;
    }
    .print-layout-table {
      width: 100%;
      border-collapse: collapse;
      border-spacing: 0;
    }
    .print-layout-table > thead > tr > td,
    .print-layout-table > tbody > tr > td,
    .print-layout-table > tfoot > tr > td {
      padding: 0;
      border: none;
      vertical-align: top;
    }
    .page-spacer-top,
    .page-spacer-bottom {
      height: 0;
    }
    @media print {
      html, body {
        width: 100%;
        background: #ffffff !important;
        margin: 0 !important;
        padding: 0 !important;
      }
      .page-frame {
        display: ${temBorda ? 'block' : 'none'};
        position: fixed;
        top: 0;
        left: 0;
        right: 0;
        bottom: 0;
        border: ${bordaRegra};
        border-radius: ${bordaRaio};
        pointer-events: none;
        z-index: 9999;
      }
      .folha {
        width: 100%;
        min-height: auto;
        margin: 0;
        padding: 0;
        box-shadow: none;
      }
      .folha-borda {
        min-height: auto;
        border: none;
        border-radius: 0;
        padding: 0;
      }
      .page-spacer-top {
        height: ${padInternoMm}mm;
      }
      .page-spacer-bottom {
        height: ${padInternoMm}mm;
      }
      .print-content-cell {
        padding-left: ${padInternoMm}mm !important;
        padding-right: ${padInternoMm}mm !important;
      }
    }
    .doc-header-box {
      display: flex;
      align-items: center;
      gap: 12px;
      border: 2px solid ${corPrincipal};
      border-radius: 14px;
      padding: 10px 12px;
      margin-bottom: 12px;
    }
    .doc-header-logo {
      width: 125px;
      min-height: 76px;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }
    .logo-escola-img {
      max-width: 120px;
      max-height: 80px;
      object-fit: contain;
    }
    .logo-escola-texto {
      text-align: center;
      color: ${corPrincipal};
    }
    .logo-escola-nome {
      font-size: 1.15em;
      font-weight: 800;
      line-height: 1.15;
    }
    .logo-escola-sub {
      font-size: 0.75em;
      color: #475569;
      margin-top: 2px;
    }
    .doc-header-grid {
      flex: 1;
      display: flex;
      flex-direction: column;
      gap: 5px;
    }
    .header-row {
      display: flex;
      gap: 6px;
      width: 100%;
    }
    .header-cell {
      border: 1px solid #334155;
      padding: 4px 8px;
      font-size: 0.9em;
      min-height: 26px;
      display: flex;
      align-items: center;
      gap: 4px;
      background: #ffffff;
    }
    .flex-grow-3 { flex: 3; }
    .flex-grow-2 { flex: 2.2; }
    .flex-grow-1 { flex: 1; }
    .flex-peso { flex: 0.85; }
    .flex-nota { flex: 0.95; }

    .doc-titulo {
      text-align: center;
      font-size: 1.15em;
      font-weight: 800;
      margin: ${paginaInteira ? '0 0 10px 0' : '8px 0 10px 0'};
      text-transform: uppercase;
      letter-spacing: 0.02em;
    }
    .doc-instrucoes {
      font-size: 0.92em;
      color: #334155;
      margin-bottom: 10px;
      font-style: italic;
      text-align: center;
    }
    .orientacoes-box {
      border: 4px solid ${corSecundaria};
      padding: 8px 12px;
      margin-bottom: 14px;
      background: #ffffff;
    }
    .orientacoes-titulo {
      text-align: center;
      font-weight: 800;
      font-size: 0.95em;
      text-transform: uppercase;
      margin-bottom: 4px;
    }
    .orientacoes-sub {
      font-weight: 700;
      font-size: 0.92em;
      margin-bottom: 3px;
    }
    .orientacoes-lista {
      list-style: none;
      margin: 0;
      padding: 0;
      font-size: 0.88em;
      line-height: 1.38;
    }
    .orientacoes-lista li {
      margin-bottom: 2px;
    }
    .orientacoes-lista .seta {
      font-weight: 700;
      margin-right: 4px;
    }

    .resumo-e-gabarito {
      margin: 12px 0 16px 0;
      text-align: center;
    }
    .resumo-texto {
      font-weight: 700;
      font-style: italic;
      font-size: 0.9em;
      margin-bottom: 8px;
      line-height: 1.35;
    }
    .tabela-respostas {
      margin: 0 auto;
      border-collapse: collapse;
      min-width: 260px;
      max-width: 100%;
      font-size: 0.9em;
    }
    .tabela-respostas th,
    .tabela-respostas td {
      border: 1px solid #cbd5e1;
      padding: 3px 10px;
      text-align: center;
    }
    .tabela-respostas .tabela-banner th {
      background: ${corPrincipal};
      color: #0f172a;
      font-weight: 800;
      letter-spacing: 0.03em;
      border-color: ${corPrincipal};
      padding: 4px 10px;
    }
    .tabela-respostas .tabela-cols th {
      background: ${corSecundaria};
      color: #0f172a;
      font-weight: 700;
    }
    .tabela-respostas .row-tinted td {
      background: #eaf4df;
    }
    .tabela-respostas .row-white td {
      background: #ffffff;
    }
    .tabela-respostas td.gabarito-cell {
      background: #16a34a !important;
      color: #ffffff;
      font-weight: 800;
    }

    .questoes-container {
      column-count: ${efetiva.colunas};
      column-gap: 24px;
    }
    .questao-bloco {
      break-inside: avoid;
      margin-bottom: 14px;
    }
    .texto-apoio {
      background: #f8fafc;
      border-left: 3px solid ${corSecundaria};
      padding: 8px 10px;
    }
    .pontos {
      font-size: 0.92em;
      color: #334155;
      font-weight: 600;
    }
    .opcoes-lista {
      margin-top: 6px;
      padding-left: 4px;
    }
    .opcoes-2col {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 4px 18px;
    }
    .opcao-item {
      margin-bottom: 3px;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .opcao-imagem-wrap {
      margin-top: 4px;
      margin-left: 16px;
    }
    .opcao-imagem {
      display: block;
      width: auto;
      max-height: 160px;
      object-fit: contain;
      border-radius: 4px;
    }
    .gabarito-tag {
      color: #047857;
      font-weight: 700;
      font-size: 0.9em;
    }
    .linhas-resposta {
      margin-top: 8px;
    }
    .linha-escrita {
      border-bottom: 1px solid #94a3b8;
      height: 22px;
      margin-bottom: 4px;
    }
    .questao-figura {
      margin: 8px 0;
      text-align: center;
    }
    .questao-figura img {
      height: auto;
      display: inline-block;
      border-radius: 4px;
      max-height: 320px;
      object-fit: contain;
    }
    .bloco-pagina-inteira {
      margin-bottom: 0;
      flex: 1 1 auto;
      min-height: 0;
      display: flex;
      flex-direction: column;
    }
    .bloco-pagina-inteira .enunciado {
      flex: 0 0 auto;
      margin-bottom: 6px;
    }
    .figura-pagina-inteira {
      margin: 0;
      flex: 1 1 auto;
      min-height: 0;
      width: 100%;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
    }
    .figura-pagina-inteira img {
      width: 100%;
      height: 100%;
      max-width: 100% !important;
      max-height: 100% !important;
      object-fit: contain;
      border-radius: 0;
    }
    .folha-pagina-inteira {
      width: 210mm;
      height: 297mm;
      margin: 12px auto;
      padding: ${efetiva.margemMm}mm;
      background: #ffffff;
      box-shadow: 0 2px 14px rgba(15, 23, 42, 0.14);
      display: flex;
      flex-direction: column;
      overflow: hidden;
    }
    .folha-pagina-inteira .questoes-container {
      flex: 1 1 auto;
      min-height: 0;
      display: flex;
      flex-direction: column;
      column-count: 1;
    }
    @media print {
      .folha-pagina-inteira {
        width: 100%;
        height: calc(297mm - ${efetiva.margemMm * 2}mm);
        margin: 0;
        padding: 0;
        box-shadow: none;
      }
    }
    .questao-figura figcaption {
      font-size: 0.85em;
      color: #475569;
      margin-top: 4px;
      font-style: italic;
    }
    .math-inline {
      font-family: "Times New Roman", Georgia, serif;
      font-style: italic;
      padding: 0 2px;
    }
    .math-display {
      font-family: "Times New Roman", Georgia, serif;
      font-style: italic;
      text-align: center;
      margin: 8px 0;
      font-size: 1.12em;
    }
    .math-frac {
      display: inline-flex;
      flex-direction: column;
      align-items: center;
      vertical-align: middle;
      margin: 0 3px;
      line-height: 1.15;
      font-size: 0.92em;
    }
    .math-num {
      border-bottom: 1px solid #0f172a;
      padding: 0 4px 1px 4px;
    }
    .math-den {
      padding: 1px 4px 0 4px;
    }
    .math-sqrt {
      display: inline-flex;
      align-items: baseline;
      margin: 0 2px;
    }
    .math-radical {
      font-style: normal;
      font-size: 1.1em;
    }
    .math-radicand {
      border-top: 1px solid #0f172a;
      padding: 0 3px;
    }
    .doc-footer {
      margin-top: 18px;
      padding-top: 8px;
      border-top: 1px solid #cbd5e1;
      text-align: center;
      font-size: 0.85em;
      color: #475569;
    }
  </style>
</head>
<body>
  <div class="page-frame" aria-hidden="true"></div>
  ${
    paginaInteira
      ? `<div class="folha-pagina-inteira">
          ${tituloVisivel}
          ${doc.instrucoes ? `<div class="doc-instrucoes">${formatarTextoRicoQuestao(doc.instrucoes)}</div>` : ''}
          <div class="questoes-container">
            ${questoesHtml}
          </div>
        </div>`
      : `<div class="folha">
          <div class="folha-borda">
            <table class="print-layout-table">
              <thead><tr><td><div class="page-spacer-top"></div></td></tr></thead>
              <tbody>
                <tr>
                  <td class="print-content-cell">
                    ${cabecalhoHtml}
                    ${tituloVisivel}
                    ${doc.instrucoes ? `<div class="doc-instrucoes">${formatarTextoRicoQuestao(doc.instrucoes)}</div>` : ''}
                    ${orientacoesHtml}
                    ${tabelaRespostasHtml}
                    <div class="questoes-container">
                      ${questoesHtml}
                    </div>
                    ${rodapeHtml}
                  </td>
                </tr>
              </tbody>
              <tfoot><tr><td><div class="page-spacer-bottom"></div></td></tr></tfoot>
            </table>
          </div>
        </div>`
  }
</body>
</html>`;
}
