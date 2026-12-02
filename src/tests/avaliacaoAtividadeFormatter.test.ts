import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_FORMATACAO_AVALIACAO_ATIVIDADE,
  AvaliacaoAtividadeDocumento,
} from '../types/avaliacaoAtividade';
import {
  isModoPaginaInteira,
  resolverFormatacaoEfetiva,
  calcularPontuacaoTotal,
  formatarRotuloQuestao,
  formatarRotuloAlternativa,
  gerarHtmlImpressaoDocumento,
  formatarTextoRicoQuestao,
  renderMathToHtml,
} from '../utils/avaliacaoAtividadeFormatter';

const baseDoc: AvaliacaoAtividadeDocumento = {
  id: 'doc-1',
  categoria: 'avaliacao',
  titulo: 'Avaliação de Matemática',
  instrucoes: 'Leia com atenção antes de responder.',
  paginaInteira: false,
  turma: '5º Ano A',
  disciplina: 'Matemática',
  bimestre: '1º Bimestre',
  dataAplicacao: '2026-11-25',
  questoes: [
    {
      id: 'q1',
      tipo: 'multipla_escolha',
      enunciado: 'Quanto é 2 + 2?',
      pontos: 2.5,
      opcoes: [
        { id: 'o1', texto: '3', correta: false },
        { id: 'o2', texto: '4', correta: true },
      ],
    },
    {
      id: 'q2',
      tipo: 'paragrafo',
      enunciado: 'Explique o que é fração equivalente.',
      pontos: 3.5,
      linhasResposta: 4,
    },
    {
      id: 'q3',
      tipo: 'texto_apoio',
      enunciado: 'Texto complementar sem pontuação.',
      pontos: 10,
    },
  ],
  criadoEm: '2026-11-25T10:00:00Z',
  atualizadoEm: '2026-11-25T10:00:00Z',
};

describe('Formatação de Avaliações e Atividades (Google Forms + Página Inteira)', () => {
  describe('isModoPaginaInteira & resolverFormatacaoEfetiva', () => {
    it('deve ativar modo página inteira quando paginaInteira=true ou quando título for "Página Inteira"', () => {
      assert.equal(isModoPaginaInteira({ titulo: 'Prova 1', paginaInteira: false }), false);
      assert.equal(isModoPaginaInteira({ titulo: 'Prova 1', paginaInteira: true }), true);
      assert.equal(isModoPaginaInteira({ titulo: 'Página Inteira', paginaInteira: false }), true);
      assert.equal(isModoPaginaInteira({ titulo: '  pagina inteira ', paginaInteira: false }), true);
    });

    it('deve remover cabeçalho, borda, orientações, tabela de respostas e rodapé e reduzir margens no modo Página Inteira', () => {
      const efetiva = resolverFormatacaoEfetiva(DEFAULT_FORMATACAO_AVALIACAO_ATIVIDADE, {
        titulo: 'Página Inteira',
        paginaInteira: false,
      });

      assert.equal(efetiva.mostrarCabecalho, false);
      assert.equal(efetiva.mostrarOrientacoes, false);
      assert.equal(efetiva.mostrarTabelaRespostas, false);
      assert.equal(efetiva.mostrarBorda, false);
      assert.equal(efetiva.estiloBorda, 'none');
      assert.equal(efetiva.mostrarRodape, false);
      assert.equal(efetiva.margemMm, 4);
    });

    it('deve preservar cabeçalho e borda no modo padrão', () => {
      const efetiva = resolverFormatacaoEfetiva(DEFAULT_FORMATACAO_AVALIACAO_ATIVIDADE, baseDoc);
      assert.equal(efetiva.mostrarCabecalho, true);
      assert.equal(efetiva.mostrarBorda, true);
      assert.equal(efetiva.margemMm, DEFAULT_FORMATACAO_AVALIACAO_ATIVIDADE.margemMm);
    });
  });

  describe('calcularPontuacaoTotal & rótulos', () => {
    it('deve somar pontos apenas das questões avaliativas (ignorando texto_apoio)', () => {
      assert.equal(calcularPontuacaoTotal(baseDoc.questoes), 6);
    });

    it('deve formatar rótulos de questões e alternativas conforme configuração', () => {
      assert.equal(formatarRotuloQuestao(1, 'Questão 01 -'), 'Questão 01 -');
      assert.equal(formatarRotuloQuestao(1, '1.'), '1.');
      assert.equal(formatarRotuloQuestao(2, '1)'), '2)');
      assert.equal(formatarRotuloQuestao(3, 'Questão 1:'), 'Questão 3:');

      assert.equal(formatarRotuloAlternativa(0, 'A)'), 'A)');
      assert.equal(formatarRotuloAlternativa(1, 'a)'), 'b)');
      assert.equal(formatarRotuloAlternativa(2, '(A)'), '(C)');
    });
  });

  describe('gerarHtmlImpressaoDocumento', () => {
    it('deve incluir cabeçalho institucional, orientações, tabela de respostas, página A4 e borda verde repetida em todas as páginas no modo padrão e omiti-los no modo Página Inteira', () => {
      const htmlNormal = gerarHtmlImpressaoDocumento(baseDoc, DEFAULT_FORMATACAO_AVALIACAO_ATIVIDADE);
      assert.ok(htmlNormal.includes('size: A4 portrait;'));
      assert.ok(htmlNormal.includes('print-color-adjust: exact !important;'));
      assert.ok(htmlNormal.includes('class="page-frame"'));
      assert.ok(htmlNormal.includes('class="doc-header-box"'));
      assert.ok(htmlNormal.includes('class="orientacoes-box"'));
      assert.ok(htmlNormal.includes('TABELA DE RESPOSTAS'));
      assert.ok(htmlNormal.includes('Questão 01 -'));
      assert.ok(htmlNormal.includes('border: 2px solid #16a34a'));
      assert.ok(htmlNormal.includes('Quanto é 2 + 2?'));

      const htmlFull = gerarHtmlImpressaoDocumento(
        { ...baseDoc, categoria: 'atividade', titulo: 'Página Inteira', paginaInteira: true },
        DEFAULT_FORMATACAO_AVALIACAO_ATIVIDADE
      );
      assert.ok(!htmlFull.includes('class="doc-header-box"'));
      assert.ok(!htmlFull.includes('class="orientacoes-box"'));
      assert.ok(!htmlFull.includes('TABELA DE RESPOSTAS'));
      assert.ok(htmlFull.includes('border: none;'));
      assert.ok(htmlFull.includes('margin: 4mm;'));

      // Atividades normais (não página inteira) NÃO devem exibir a Tabela de Respostas
      const htmlAtividadeNormal = gerarHtmlImpressaoDocumento(
        { ...baseDoc, categoria: 'atividade', titulo: 'Atividade de Fixação', paginaInteira: false },
        DEFAULT_FORMATACAO_AVALIACAO_ATIVIDADE
      );
      assert.ok(htmlAtividadeNormal.includes('class="doc-header-box"'));
      assert.ok(!htmlAtividadeNormal.includes('TABELA DE RESPOSTAS'));
    });

    it('deve destacar alternativas corretas apenas quando comGabarito=true', () => {
      const semGab = gerarHtmlImpressaoDocumento(baseDoc, DEFAULT_FORMATACAO_AVALIACAO_ATIVIDADE, {
        comGabarito: false,
      });
      const comGab = gerarHtmlImpressaoDocumento(baseDoc, DEFAULT_FORMATACAO_AVALIACAO_ATIVIDADE, {
        comGabarito: true,
      });
      assert.ok(!semGab.includes('✓ Correta'));
      assert.ok(comGab.includes('✓ Correta'));
    });

    it('deve renderizar negrito, equações matemáticas e imagens na questão com segurança', () => {
      const rich = formatarTextoRicoQuestao('Calcule **o valor** de $\\frac{x^{2} + 1}{2}$ e $\\sqrt{9}$');
      assert.ok(rich.includes('<strong>o valor</strong>'));
      assert.ok(rich.includes('class="math-frac"'));
      assert.ok(rich.includes('<sup>2</sup>'));
      assert.ok(rich.includes('class="math-sqrt"'));

      const mathBlock = renderMathToHtml('a \\pm b \\leq \\pi', true);
      assert.ok(mathBlock.includes('±'));
      assert.ok(mathBlock.includes('≤'));
      assert.ok(mathBlock.includes('π'));

      const docComImagem: AvaliacaoAtividadeDocumento = {
        ...baseDoc,
        questoes: [
          {
            ...baseDoc.questoes[0],
            enunciado: 'Observe a **figura** e resolva $x^{2} = 16$:',
            imagemUrl: 'data:image/png;base64,iVBORw0KGgo=',
            imagemLegenda: 'Figura 1 — **Triângulo**',
            imagemLarguraPct: 50,
          },
        ],
      };

      const html = gerarHtmlImpressaoDocumento(docComImagem, DEFAULT_FORMATACAO_AVALIACAO_ATIVIDADE);
      assert.ok(html.includes('class="questao-figura"'));
      assert.ok(html.includes('max-width: 50%'));
      assert.ok(html.includes('<strong>Triângulo</strong>'));
      assert.ok(html.includes('<strong>figura</strong>'));
      assert.ok(html.includes('<sup>2</sup>'));
    });

    it('deve suportar página inteira com texto acima da imagem, sem texto (só imagem) e alternativas vazias', () => {
      // 1. Página inteira com texto em cima da imagem
      const comTextoAcima: AvaliacaoAtividadeDocumento = {
        ...baseDoc,
        categoria: 'atividade',
        titulo: 'Página Inteira',
        paginaInteira: true,
        questoes: [
          {
            id: 'pi-1',
            tipo: 'texto_apoio',
            enunciado: 'Pinte o desenho abaixo com atenção:',
            imagemUrl: 'data:image/png;base64,iVBORw0KGgo=',
          },
        ],
      };
      const htmlComTexto = gerarHtmlImpressaoDocumento(comTextoAcima, DEFAULT_FORMATACAO_AVALIACAO_ATIVIDADE);
      const posTexto = htmlComTexto.indexOf('Pinte o desenho abaixo com atenção:');
      const posImg = htmlComTexto.indexOf('<img src="data:image/png;base64,iVBORw0KGgo="');
      assert.ok(posTexto > -1 && posImg > posTexto);
      assert.ok(htmlComTexto.includes('figura-pagina-inteira'));

      // 2. Página inteira sem texto (apenas imagem, sem enunciado vazio)
      const semTexto: AvaliacaoAtividadeDocumento = {
        ...comTextoAcima,
        questoes: [
          {
            id: 'pi-2',
            tipo: 'texto_apoio',
            enunciado: '',
            imagemUrl: 'data:image/png;base64,iVBORw0KGgo=',
          },
        ],
      };
      const htmlSemTexto = gerarHtmlImpressaoDocumento(semTexto, DEFAULT_FORMATACAO_AVALIACAO_ATIVIDADE);
      assert.ok(!htmlSemTexto.includes('class="enunciado"'));
      assert.ok(htmlSemTexto.includes('<img src="data:image/png;base64,iVBORw0KGgo="'));

      // 3. Alternativas com texto vazio e questão com valor 0 (não deve exibir pontuação na tela)
      const opcoesVazias: AvaliacaoAtividadeDocumento = {
        ...baseDoc,
        questoes: [
          {
            id: 'ov-1',
            tipo: 'multipla_escolha',
            enunciado: 'Observe as imagens:',
            pontos: 0,
            opcoes: [
              { id: 'a', texto: '' },
              { id: 'b', texto: '' },
            ],
          },
        ],
      };
      const htmlVazias = gerarHtmlImpressaoDocumento(opcoesVazias, DEFAULT_FORMATACAO_AVALIACAO_ATIVIDADE);
      assert.ok(htmlVazias.includes('<strong>a)</strong> &nbsp;'));
      assert.ok(htmlVazias.includes('<strong>b)</strong> &nbsp;'));
      assert.ok(!htmlVazias.includes('class="pontos"'));
      assert.ok(htmlComTexto.includes('class="folha-pagina-inteira"'));
    });

    it('deve renderizar equações matemáticas dentro das alternativas de resposta no PDF A4', () => {
      const docEqRespostas: AvaliacaoAtividadeDocumento = {
        ...baseDoc,
        questoes: [
          {
            id: 'eq-resp-1',
            tipo: 'multipla_escolha',
            enunciado: 'Resolva a expressão:',
            pontos: 2,
            opcoes: [
              { id: 'a', texto: '$\\frac{3}{4}$', correta: true },
              { id: 'b', texto: '$x^{2} + 2$', correta: false },
              { id: 'c', texto: '$\\sqrt{16} = 4$', correta: false },
            ],
          },
        ],
      };

      const html = gerarHtmlImpressaoDocumento(docEqRespostas, DEFAULT_FORMATACAO_AVALIACAO_ATIVIDADE);
      assert.ok(html.includes('class="math-frac"'));
      assert.ok(html.includes('<sup>2</sup>'));
      assert.ok(html.includes('class="math-sqrt"'));
    });

    it('deve renderizar imagens dentro das alternativas de resposta (com ou sem texto) no PDF A4', () => {
      const docImgRespostas: AvaliacaoAtividadeDocumento = {
        ...baseDoc,
        questoes: [
          {
            id: 'img-resp-1',
            tipo: 'multipla_escolha',
            enunciado: 'Qual figura representa um triângulo?',
            pontos: 2,
            opcoes: [
              {
                id: 'a',
                texto: '',
                correta: true,
                imagemUrl: 'data:image/png;base64,iVBORw0KGgo=',
                imagemLarguraPx: 180,
              },
              {
                id: 'b',
                texto: 'Quadrado',
                correta: false,
                imagemUrl: 'https://exemplo.com/quadrado.png',
                imagemLarguraPx: 120,
              },
            ],
          },
        ],
      };

      const html = gerarHtmlImpressaoDocumento(docImgRespostas, DEFAULT_FORMATACAO_AVALIACAO_ATIVIDADE);
      assert.ok(html.includes('class="opcao-imagem"'));
      assert.ok(html.includes('max-width: 180px'));
      assert.ok(html.includes('https://exemplo.com/quadrado.png'));
      assert.ok(html.includes('max-width: 120px'));
    });
  });
});
