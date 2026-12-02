import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useLocalStorage } from '@/hooks/useLocalStorage';
import {
  AvaliacaoAtividadeDocumento,
  CategoriaDocumentoPedagogico,
  DEFAULT_FORMATACAO_ATIVIDADE,
  DEFAULT_FORMATACAO_AVALIACAO_ATIVIDADE,
  FormatacaoAvaliacaoAtividadeConfig,
  QuestaoItem,
  STORAGE_KEY_FORMATACAO_ATIVIDADES,
  STORAGE_KEY_FORMATACAO_AVALIACOES,
  TIPO_QUESTAO_LABELS,
  TipoQuestaoForm,
} from '@/types/avaliacaoAtividade';
import {
  TurmaPedagogica,
  Materia,
  ConfiguracaoAcademica,
  DEFAULT_TURMAS_PEDAGOGICO,
  DEFAULT_MATERIAS,
  DEFAULT_CONFIG_ACADEMICA,
} from '@/types/pedagogico';
import {
  calcularPontuacaoTotal,
  formatarRotuloAlternativa,
  formatarTextoRicoQuestao,
  gerarHtmlImpressaoDocumento,
  isModoPaginaInteira,
  renderMathToHtml,
} from '@/utils/avaliacaoAtividadeFormatter';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  Plus,
  Trash2,
  Copy,
  ArrowUp,
  ArrowDown,
  Printer,
  Eye,
  FileEdit,
  Maximize2,
  CheckCircle2,
  Type,
  ClipboardCheck,
  BookOpenCheck,
  X,
  Bold,
  Sigma,
  Image as ImageIcon,
  Upload,
} from 'lucide-react';
import { toast } from 'sonner';

interface AvaliacaoAtividadeBuilderModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  categoria: CategoriaDocumentoPedagogico;
  initialDoc?: AvaliacaoAtividadeDocumento | null;
  defaultData?: string;
  defaultTurma?: string;
  defaultDisciplina?: string;
  defaultBimestre?: string;
  onSave: (doc: AvaliacaoAtividadeDocumento) => void;
}

function createEmptyQuestion(tipo: TipoQuestaoForm = 'multipla_escolha'): QuestaoItem {
  const id = `q-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  if (tipo === 'multipla_escolha' || tipo === 'caixas_selecao') {
    return {
      id,
      tipo,
      enunciado: '',
      pontos: 1,
      opcoes: [
        { id: `${id}-o1`, texto: 'Opção 1', correta: false },
        { id: `${id}-o2`, texto: 'Opção 2', correta: false },
      ],
    };
  }
  if (tipo === 'verdadeiro_falso') {
    return {
      id,
      tipo,
      enunciado: '',
      pontos: 1,
      opcoes: [
        { id: `${id}-v`, texto: 'Verdadeiro', correta: false },
        { id: `${id}-f`, texto: 'Falso', correta: false },
      ],
    };
  }
  if (tipo === 'resposta_curta') {
    return { id, tipo, enunciado: '', pontos: 1, linhasResposta: 2 };
  }
  if (tipo === 'paragrafo') {
    return { id, tipo, enunciado: '', pontos: 2, linhasResposta: 5 };
  }
  return { id, tipo: 'texto_apoio', enunciado: '' };
}

export function abrirImpressaoDocumento(
  doc: AvaliacaoAtividadeDocumento,
  config: FormatacaoAvaliacaoAtividadeConfig,
  comGabarito = false
) {
  const html = gerarHtmlImpressaoDocumento(doc, config, { comGabarito });
  const win = window.open('', '_blank', 'width=900,height=750');
  if (!win) {
    toast.error('Permita pop-ups no navegador para visualizar/imprimir o documento.');
    return;
  }
  win.document.open();
  win.document.write(html);
  win.document.close();
  win.focus();
  setTimeout(() => {
    win.print();
  }, 300);
}

export const AvaliacaoAtividadeBuilderModal: React.FC<AvaliacaoAtividadeBuilderModalProps> = ({
  open,
  onOpenChange,
  categoria,
  initialDoc,
  defaultData,
  defaultTurma,
  defaultDisciplina,
  defaultBimestre,
  onSave,
}) => {
  const [turmas] = useLocalStorage<TurmaPedagogica[]>('escolinha_turmas_pedagogico_v1', DEFAULT_TURMAS_PEDAGOGICO);
  const [materias] = useLocalStorage<Materia[]>('escolinha_materias_v1', DEFAULT_MATERIAS);
  const [configAcademica] = useLocalStorage<ConfiguracaoAcademica>('escolinha_config_academica_v1', DEFAULT_CONFIG_ACADEMICA);
  const [formatacaoAvaliacao] = useLocalStorage<FormatacaoAvaliacaoAtividadeConfig>(
    STORAGE_KEY_FORMATACAO_AVALIACOES,
    DEFAULT_FORMATACAO_AVALIACAO_ATIVIDADE
  );
  const [formatacaoAtividade] = useLocalStorage<FormatacaoAvaliacaoAtividadeConfig>(
    STORAGE_KEY_FORMATACAO_ATIVIDADES,
    DEFAULT_FORMATACAO_ATIVIDADE
  );
  const formatacao = categoria === 'avaliacao' ? formatacaoAvaliacao : formatacaoAtividade;

  const ciclos = configAcademica?.ciclos || DEFAULT_CONFIG_ACADEMICA.ciclos;

  const [activeView, setActiveView] = useState<'editor' | 'preview'>('editor');
  const [previewFitMode, setPreviewFitMode] = useState<'page' | 'width'>('width');
  const previewStageRef = useRef<HTMLDivElement | null>(null);
  const [previewStageSize, setPreviewStageSize] = useState<{ width: number; height: number }>({
    width: 640,
    height: 760,
  });

  useEffect(() => {
    const el = previewStageRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setPreviewStageSize({ width: rect.width, height: rect.height });
      }
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, [open, activeView]);

  const A4_W = 794;
  const A4_H = 1123;
  const previewScale = useMemo(() => {
    const availW = Math.max(240, previewStageSize.width - 12);
    const availH = Math.max(300, previewStageSize.height - 12);
    const scaleW = availW / A4_W;
    const scaleH = availH / A4_H;
    if (previewFitMode === 'width') {
      return Math.max(0.3, scaleW);
    }
    return Math.min(1, Math.max(0.3, Math.min(scaleW, scaleH)));
  }, [previewStageSize, previewFitMode]);
  const [titulo, setTitulo] = useState('');
  const [instrucoes, setInstrucoes] = useState('');
  const [paginaInteira, setPaginaInteira] = useState(false);
  const [turma, setTurma] = useState('');
  const [disciplina, setDisciplina] = useState('');
  const [bimestre, setBimestre] = useState('');
  const [dataAplicacao, setDataAplicacao] = useState('');
  const [questoes, setQuestoes] = useState<QuestaoItem[]>([createEmptyQuestion('multipla_escolha')]);

  // Estados auxiliares para Negrito, Equações e Imagens por questão e por resposta
  const textareaRefs = useRef<Record<string, HTMLTextAreaElement | null>>({});
  const optionInputRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const [mathPanelQId, setMathPanelQId] = useState<string | null>(null);
  const [mathDraft, setMathDraft] = useState('\\frac{a}{b}');
  const [mathDisplayMode, setMathDisplayMode] = useState(false);
  const [mathOptionTarget, setMathOptionTarget] = useState<{ qId: string; opId: string } | null>(null);
  const [optionMathDraft, setOptionMathDraft] = useState('\\frac{a}{b}');
  const [imageOptionTarget, setImageOptionTarget] = useState<{ qId: string; opId: string } | null>(null);
  const [imagePanelQId, setImagePanelQId] = useState<string | null>(null);

  const MATH_TEMPLATES = [
    { label: 'Fração', expr: '\\frac{a}{b}' },
    { label: 'Raiz', expr: '\\sqrt{x}' },
    { label: 'Potência', expr: 'x^{2}' },
    { label: 'Índice', expr: 'x_{1}' },
    { label: 'Bhaskara', expr: 'x = \\frac{-b \\pm \\sqrt{b^{2} - 4ac}}{2a}' },
    { label: '±', expr: '\\pm' },
    { label: '×', expr: '\\times' },
    { label: '÷', expr: '\\div' },
    { label: '≤', expr: '\\leq' },
    { label: '≥', expr: '\\geq' },
    { label: '≠', expr: '\\neq' },
    { label: 'π', expr: '\\pi' },
    { label: '°', expr: '^\\circ' },
    { label: 'Δ', expr: '\\Delta' },
  ];

  const insertSnippetInQuestion = (qId: string, before: string, after = '', placeholder = '') => {
    const el = textareaRefs.current[qId];
    const current = questoes.find((q) => q.id === qId)?.enunciado || '';
    if (!el) {
      handleUpdateQuestion(qId, { enunciado: `${current}${before}${placeholder}${after}` });
      return;
    }
    const start = el.selectionStart ?? current.length;
    const end = el.selectionEnd ?? current.length;
    const selected = current.slice(start, end) || placeholder;
    const nextText = `${current.slice(0, start)}${before}${selected}${after}${current.slice(end)}`;
    handleUpdateQuestion(qId, { enunciado: nextText });
    requestAnimationFrame(() => {
      el.focus();
      const cursorPos = start + before.length + selected.length + after.length;
      el.setSelectionRange(cursorPos, cursorPos);
    });
  };

  const insertSnippetInOption = (
    qId: string,
    opId: string,
    before: string,
    after = '',
    placeholder = ''
  ) => {
    const key = `${qId}:${opId}`;
    const el = optionInputRefs.current[key];
    const current =
      questoes.find((q) => q.id === qId)?.opcoes?.find((o) => o.id === opId)?.texto || '';

    if (!el) {
      handleUpdateOption(qId, opId, `${current}${before}${placeholder}${after}`);
      return;
    }

    const start = el.selectionStart ?? current.length;
    const end = el.selectionEnd ?? current.length;
    const selected = current.slice(start, end) || placeholder;
    const nextText = `${current.slice(0, start)}${before}${selected}${after}${current.slice(end)}`;
    handleUpdateOption(qId, opId, nextText);
    requestAnimationFrame(() => {
      el.focus();
      const cursorPos = start + before.length + selected.length + after.length;
      el.setSelectionRange(cursorPos, cursorPos);
    });
  };

  const handleUploadImageForQuestion = (qId: string, file?: File | null) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast.error('Selecione um arquivo de imagem válido.');
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      toast.error('A imagem deve ter no máximo 4MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        handleUpdateQuestion(qId, {
          imagemUrl: reader.result,
          imagemLarguraPct:
            questoes.find((q) => q.id === qId)?.imagemLarguraPct || (modoPaginaInteiraAtivo ? 100 : 65),
        });
        toast.success('Imagem anexada à questão!');
      }
    };
    reader.readAsDataURL(file);
  };

  useEffect(() => {
    if (!open) return;
    setActiveView('editor');
    if (initialDoc) {
      setTitulo(initialDoc.titulo);
      setInstrucoes(initialDoc.instrucoes || '');
      setPaginaInteira(initialDoc.paginaInteira);
      setTurma(initialDoc.turma);
      setDisciplina(initialDoc.disciplina);
      setBimestre(initialDoc.bimestre);
      setDataAplicacao(initialDoc.dataAplicacao);
      setQuestoes(initialDoc.questoes.length > 0 ? initialDoc.questoes : [createEmptyQuestion('multipla_escolha')]);
    } else {
      setTitulo('');
      setInstrucoes('');
      setPaginaInteira(false);
      setTurma(defaultTurma || turmas[0]?.nome || '1º Ano A');
      setDisciplina(defaultDisciplina || materias[0]?.nome || 'Língua Portuguesa');
      setBimestre(defaultBimestre || ciclos[0]?.nomePublico || '1º Bimestre');
      setDataAplicacao(defaultData || new Date().toISOString().split('T')[0]);
      setQuestoes([createEmptyQuestion('multipla_escolha')]);
    }
  }, [open, initialDoc, defaultData, defaultTurma, defaultDisciplina, defaultBimestre, turmas, materias, ciclos]);

  const draftDoc: AvaliacaoAtividadeDocumento = useMemo(
    () => ({
      id: initialDoc?.id || `doc-${Date.now()}`,
      categoria,
      titulo: titulo.trim() || (categoria === 'avaliacao' ? 'Nova Avaliação' : 'Nova Atividade'),
      instrucoes: instrucoes.trim() || undefined,
      paginaInteira,
      turma,
      disciplina,
      bimestre,
      dataAplicacao,
      questoes,
      criadoEm: initialDoc?.criadoEm || new Date().toISOString(),
      atualizadoEm: new Date().toISOString(),
    }),
    [initialDoc, categoria, titulo, instrucoes, paginaInteira, turma, disciplina, bimestre, dataAplicacao, questoes]
  );

  const modoPaginaInteiraAtivo = isModoPaginaInteira({ titulo, paginaInteira });
  const totalPontos = useMemo(() => calcularPontuacaoTotal(questoes), [questoes]);
  const previewHtml = useMemo(
    () => gerarHtmlImpressaoDocumento(draftDoc, formatacao),
    [draftDoc, formatacao]
  );

  const handleUpdateQuestion = (id: string, patch: Partial<QuestaoItem>) => {
    setQuestoes((prev) => prev.map((q) => (q.id === id ? { ...q, ...patch } : q)));
  };

  const handleChangeQuestionType = (id: string, novoTipo: TipoQuestaoForm) => {
    setQuestoes((prev) =>
      prev.map((q) => {
        if (q.id !== id) return q;
        if (novoTipo === 'verdadeiro_falso') {
          return {
            ...q,
            tipo: novoTipo,
            opcoes: [
              { id: `${id}-v`, texto: 'Verdadeiro', correta: false },
              { id: `${id}-f`, texto: 'Falso', correta: false },
            ],
          };
        }
        if (novoTipo === 'multipla_escolha' || novoTipo === 'caixas_selecao') {
          const opcoesAtuais =
            q.opcoes && q.opcoes.length > 0
              ? q.opcoes
              : [
                  { id: `${id}-o1`, texto: 'Opção 1', correta: false },
                  { id: `${id}-o2`, texto: 'Opção 2', correta: false },
                ];
          return { ...q, tipo: novoTipo, opcoes: opcoesAtuais };
        }
        if (novoTipo === 'resposta_curta') {
          return { ...q, tipo: novoTipo, linhasResposta: q.linhasResposta || 2 };
        }
        if (novoTipo === 'paragrafo') {
          return { ...q, tipo: novoTipo, linhasResposta: q.linhasResposta || 5 };
        }
        return { ...q, tipo: novoTipo };
      })
    );
  };

  const handleAddOption = (qId: string) => {
    setQuestoes((prev) =>
      prev.map((q) => {
        if (q.id !== qId) return q;
        const nextIdx = (q.opcoes?.length || 0) + 1;
        return {
          ...q,
          opcoes: [
            ...(q.opcoes || []),
            { id: `${qId}-o${Date.now()}`, texto: `Opção ${nextIdx}`, correta: false },
          ],
        };
      })
    );
  };

  const handleUpdateOption = (qId: string, opId: string, texto: string) => {
    setQuestoes((prev) =>
      prev.map((q) =>
        q.id === qId
          ? { ...q, opcoes: (q.opcoes || []).map((o) => (o.id === opId ? { ...o, texto } : o)) }
          : q
      )
    );
  };

  const handleUpdateOptionFields = (
    qId: string,
    opId: string,
    patch: { texto?: string; imagemUrl?: string; imagemLarguraPx?: number }
  ) => {
    setQuestoes((prev) =>
      prev.map((q) =>
        q.id === qId
          ? {
              ...q,
              opcoes: (q.opcoes || []).map((o) =>
                o.id === opId ? { ...o, ...patch } : o
              ),
            }
          : q
      )
    );
  };

  const handleUploadImageForOption = (qId: string, opId: string, file?: File | null) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast.error('Selecione um arquivo de imagem válido.');
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      toast.error('A imagem deve ter no máximo 4MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        handleUpdateOptionFields(qId, opId, {
          imagemUrl: reader.result,
          imagemLarguraPx: 140,
        });
        toast.success('Imagem adicionada à alternativa!');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleAddImagesAsOptions = async (qId: string, files: FileList | null) => {
    if (!files || files.length === 0) return;

    const validFiles: File[] = [];
    for (const file of Array.from(files)) {
      if (!file.type.startsWith('image/')) {
        toast.error(`"${file.name}" não é uma imagem válida.`);
        continue;
      }
      if (file.size > 4 * 1024 * 1024) {
        toast.error(`"${file.name}" excede o limite de 4MB.`);
        continue;
      }
      validFiles.push(file);
    }

    if (validFiles.length === 0) return;

    const dataUrls = await Promise.all(
      validFiles.map(
        (file) =>
          new Promise<string | null>((resolve) => {
            const reader = new FileReader();
            reader.onload = () =>
              resolve(typeof reader.result === 'string' ? reader.result : null);
            reader.onerror = () => resolve(null);
            reader.readAsDataURL(file);
          })
      )
    );

    const urls = dataUrls.filter((u): u is string => Boolean(u));
    if (urls.length === 0) return;

    const now = Date.now();
    setQuestoes((prev) =>
      prev.map((q) => {
        if (q.id !== qId) return q;
        const nextOpcoes = (q.opcoes || []).map((o) => ({ ...o }));
        let urlIdx = 0;

        // Aproveita slots padrão vazios ou com texto "Opção 1", "Opção 2"...
        for (let i = 0; i < nextOpcoes.length && urlIdx < urls.length; i++) {
          const op = nextOpcoes[i];
          const isPlaceholder =
            !op.imagemUrl &&
            (op.texto.trim() === '' || /^opção\s+\d+$/i.test(op.texto.trim()));
          if (isPlaceholder) {
            nextOpcoes[i] = {
              ...op,
              texto: '',
              imagemUrl: urls[urlIdx],
              imagemLarguraPx: 140,
            };
            urlIdx += 1;
          }
        }

        // Cria novas alternativas para as imagens restantes
        while (urlIdx < urls.length) {
          nextOpcoes.push({
            id: `${qId}-o${now}-${urlIdx}`,
            texto: '',
            correta: false,
            imagemUrl: urls[urlIdx],
            imagemLarguraPx: 140,
          });
          urlIdx += 1;
        }

        return { ...q, opcoes: nextOpcoes };
      })
    );

    toast.success(`${urls.length} imagem(ns) adicionada(s) como alternativa(s)!`);
  };

  const handleToggleOptionCorrect = (qId: string, opId: string, isSingle: boolean) => {
    setQuestoes((prev) =>
      prev.map((q) => {
        if (q.id !== qId) return q;
        return {
          ...q,
          opcoes: (q.opcoes || []).map((o) => {
            if (isSingle) return { ...o, correta: o.id === opId ? !o.correta : false };
            return o.id === opId ? { ...o, correta: !o.correta } : o;
          }),
        };
      })
    );
  };

  const handleRemoveOption = (qId: string, opId: string) => {
    setQuestoes((prev) =>
      prev.map((q) =>
        q.id === qId
          ? { ...q, opcoes: (q.opcoes || []).filter((o) => o.id !== opId) }
          : q
      )
    );
  };

  const handleDuplicateQuestion = (idx: number) => {
    const orig = questoes[idx];
    const cloneId = `q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const clone: QuestaoItem = {
      ...orig,
      id: cloneId,
      opcoes: orig.opcoes?.map((o, i) => ({ ...o, id: `${cloneId}-o${i}` })),
    };
    const next = [...questoes];
    next.splice(idx + 1, 0, clone);
    setQuestoes(next);
  };

  const handleMoveQuestion = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= questoes.length) return;
    const next = [...questoes];
    const [removed] = next.splice(idx, 1);
    next.splice(target, 0, removed);
    setQuestoes(next);
  };

  const handleDeleteQuestion = (id: string) => {
    if (questoes.length <= 1) {
      toast.error('Mantenha pelo menos uma questão ou bloco.');
      return;
    }
    setQuestoes((prev) => prev.filter((q) => q.id !== id));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const tituloFinal = titulo.trim() || (modoPaginaInteiraAtivo ? 'Página Inteira' : '');
    if (!tituloFinal) {
      toast.error(`Informe o título da ${categoria === 'avaliacao' ? 'avaliação' : 'atividade'}.`);
      return;
    }
    const questoesValidas = questoes.filter(
      (q) =>
        q.enunciado.trim().length > 0 ||
        Boolean(q.imagemUrl) ||
        (q.opcoes && q.opcoes.length > 0) ||
        q.tipo === 'resposta_curta' ||
        q.tipo === 'paragrafo'
    );
    if (questoesValidas.length === 0) {
      toast.error('Adicione pelo menos uma questão, texto ou imagem.');
      return;
    }

    onSave({
      ...draftDoc,
      titulo: tituloFinal,
      paginaInteira: modoPaginaInteiraAtivo,
      questoes: questoesValidas,
    });
    onOpenChange(false);
  };

  const accentColor = categoria === 'avaliacao' ? 'purple' : 'emerald';
  const labelEntidade = categoria === 'avaliacao' ? 'Avaliação' : 'Atividade';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-4xl lg:max-w-[96vw] xl:max-w-[1480px] h-[94vh] max-h-[94vh] flex flex-col p-0 overflow-hidden bg-slate-50">
        <DialogHeader className="px-6 py-4 bg-white border-b border-slate-200 flex-shrink-0">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <DialogTitle className="flex items-center gap-2 text-slate-800">
                {categoria === 'avaliacao' ? (
                  <ClipboardCheck className="h-5 w-5 text-purple-600" />
                ) : (
                  <BookOpenCheck className="h-5 w-5 text-emerald-600" />
                )}
                {initialDoc ? `Editar ${labelEntidade}` : `Criar ${labelEntidade}`}
                {totalPontos > 0 && (
                  <Badge variant="outline" className="text-[11px] ml-1 bg-slate-50">
                    Total: {totalPontos} pts
                  </Badge>
                )}
              </DialogTitle>
              <DialogDescription className="text-xs mt-0.5">
                Monte o título e as questões no formato de formulário. A formatação de impressão segue Configurações → Avaliações e Atividades.
              </DialogDescription>
            </div>

            <div className="flex lg:hidden items-center gap-1.5 bg-slate-100 p-1 rounded-lg border border-slate-200 self-start sm:self-auto">
              <Button
                type="button"
                size="sm"
                variant={activeView === 'editor' ? 'default' : 'ghost'}
                className={`h-7 text-xs px-2.5 ${
                  activeView === 'editor' ? 'bg-white text-slate-900 shadow-xs hover:bg-white' : 'text-slate-600'
                }`}
                onClick={() => setActiveView('editor')}
              >
                <FileEdit className="h-3.5 w-3.5 mr-1" /> Questões ({questoes.length})
              </Button>
              <Button
                type="button"
                size="sm"
                variant={activeView === 'preview' ? 'default' : 'ghost'}
                className={`h-7 text-xs px-2.5 ${
                  activeView === 'preview' ? 'bg-white text-slate-900 shadow-xs hover:bg-white' : 'text-slate-600'
                }`}
                onClick={() => setActiveView('preview')}
              >
                <Eye className="h-3.5 w-3.5 mr-1" /> Pré-visualizar A4
              </Button>
            </div>
          </div>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex-1 flex flex-col min-h-0">
          <div className="flex-1 flex flex-col lg:grid lg:grid-cols-12 min-h-0 overflow-hidden">
            <div
              className={`flex-1 lg:col-span-6 overflow-y-auto px-5 sm:px-6 py-4 space-y-4 ${
                activeView === 'editor' ? 'block' : 'hidden lg:block'
              }`}
            >
              {/* Card de Título (estilo Google Forms) */}
              <div
                className={`bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden border-t-4 ${
                  accentColor === 'purple' ? 'border-t-purple-600' : 'border-t-emerald-600'
                }`}
              >
                <div className="p-4 space-y-3">
                  <div className="space-y-1">
                    <Label className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      Título da {labelEntidade} *
                    </Label>
                    <Input
                      value={titulo}
                      onChange={(e) => setTitulo(e.target.value)}
                      placeholder={
                        categoria === 'avaliacao'
                          ? 'Ex: Avaliação Bimestral de Matemática (ou "Página Inteira")'
                          : 'Ex: Atividade de Fixação — Frações (ou "Página Inteira")'
                      }
                      className="text-base font-bold border-0 border-b border-slate-200 rounded-none px-0 focus-visible:ring-0 focus-visible:border-purple-600"
                      required={!modoPaginaInteiraAtivo}
                    />
                  </div>

                  <Input
                    value={instrucoes}
                    onChange={(e) => setInstrucoes(e.target.value)}
                    placeholder="Descrição ou instruções gerais para o aluno (opcional)..."
                    className="text-xs border-0 border-b border-slate-100 rounded-none px-0 focus-visible:ring-0 focus-visible:border-slate-400 text-slate-600"
                  />

                  {/* Toggle Página Inteira */}
                  <div
                    className={`flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-2.5 rounded-lg border transition-colors ${
                      modoPaginaInteiraAtivo
                        ? 'bg-amber-50 border-amber-300 text-amber-900'
                        : 'bg-slate-50 border-slate-200 text-slate-700'
                    }`}
                  >
                    <div className="flex items-start gap-2">
                      <Maximize2 className="h-4 w-4 mt-0.5 shrink-0 text-amber-600" />
                      <div>
                        <p className="text-xs font-semibold">
                          Modo Página Inteira {modoPaginaInteiraAtivo ? '(Ativado)' : ''}
                        </p>
                        <p className="text-[11px] opacity-80">
                          Ocupa toda a página sem cabeçalho e borda. O texto fica acima da imagem (ou pode ser deixado vazio para exibir só a imagem).
                        </p>
                      </div>
                    </div>
                    <Switch checked={modoPaginaInteiraAtivo} onCheckedChange={setPaginaInteira} />
                  </div>

                  {/* Metadados */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
                    <div className="space-y-1">
                      <Label className="text-[11px] text-slate-600">Turma</Label>
                      <Select value={turma} onValueChange={setTurma}>
                        <SelectTrigger className="h-8 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {turmas.map((t) => (
                            <SelectItem key={t.id} value={t.nome}>
                              {t.nome}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-1">
                      <Label className="text-[11px] text-slate-600">Disciplina</Label>
                      <Select value={disciplina} onValueChange={setDisciplina}>
                        <SelectTrigger className="h-8 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {materias.map((m) => (
                            <SelectItem key={m.id} value={m.nome}>
                              {m.nome}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-1">
                      <Label className="text-[11px] text-slate-600">Ciclo Letivo</Label>
                      <Select value={bimestre} onValueChange={setBimestre}>
                        <SelectTrigger className="h-8 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {ciclos.map((c) => (
                            <SelectItem key={c.id} value={c.nomePublico}>
                              {c.nomePublico}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-1">
                      <Label className="text-[11px] text-slate-600">Data</Label>
                      <Input
                        type="date"
                        value={dataAplicacao}
                        onChange={(e) => setDataAplicacao(e.target.value)}
                        className="h-8 text-xs"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Lista de Questões (estilo Google Forms) */}
              <div className="space-y-3">
                {questoes.map((q, idx) => {
                  const numeroExibido =
                    q.tipo === 'texto_apoio'
                      ? null
                      : questoes.slice(0, idx + 1).filter((item) => item.tipo !== 'texto_apoio').length;

                  return (
                    <div
                      key={q.id}
                      className="bg-white rounded-xl border border-slate-200 shadow-xs p-4 space-y-3 hover:border-purple-300 transition-colors"
                    >
                      {/* Cabeçalho do Card da Questão */}
                      <div className="flex flex-col sm:flex-row gap-2.5 items-start">
                        <div className="flex-1 w-full space-y-1.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <Badge variant="secondary" className="text-[10px] font-bold">
                              {numeroExibido ? `Questão ${numeroExibido}` : 'Texto / Bloco de Apoio'}
                            </Badge>

                            {/* Barra de Ferramentas: Negrito, Equação e Imagem */}
                            <div className="flex items-center gap-1">
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="h-6 px-2 text-[11px] font-bold text-slate-700 hover:bg-slate-100"
                                onClick={() => insertSnippetInQuestion(q.id, '**', '**', 'texto em negrito')}
                                title="Aplicar negrito ao texto selecionado (**texto**)"
                              >
                                <Bold className="h-3 w-3 mr-1" /> Negrito
                              </Button>
                              <Button
                                type="button"
                                variant={mathPanelQId === q.id ? 'default' : 'outline'}
                                size="sm"
                                className={`h-6 px-2 text-[11px] ${
                                  mathPanelQId === q.id
                                    ? 'bg-purple-600 hover:bg-purple-700 text-white'
                                    : 'text-slate-700 hover:bg-purple-50'
                                }`}
                                onClick={() => {
                                  setMathPanelQId((prev) => (prev === q.id ? null : q.id));
                                  setImagePanelQId(null);
                                }}
                                title="Inserir equação matemática"
                              >
                                <Sigma className="h-3 w-3 mr-1" /> Equação
                              </Button>
                              <Button
                                type="button"
                                variant={imagePanelQId === q.id || q.imagemUrl ? 'default' : 'outline'}
                                size="sm"
                                className={`h-6 px-2 text-[11px] ${
                                  imagePanelQId === q.id
                                    ? 'bg-blue-600 hover:bg-blue-700 text-white'
                                    : q.imagemUrl
                                    ? 'bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100'
                                    : 'text-slate-700 hover:bg-blue-50'
                                }`}
                                onClick={() => {
                                  setImagePanelQId((prev) => (prev === q.id ? null : q.id));
                                  setMathPanelQId(null);
                                }}
                                title="Adicionar ou editar imagem da questão"
                              >
                                <ImageIcon className="h-3 w-3 mr-1" /> {q.imagemUrl ? 'Imagem ✓' : 'Imagem'}
                              </Button>
                            </div>
                          </div>

                          <Textarea
                            ref={(el) => {
                              textareaRefs.current[q.id] = el;
                            }}
                            value={q.enunciado}
                            onChange={(e) => handleUpdateQuestion(q.id, { enunciado: e.target.value })}
                            placeholder={
                              q.tipo === 'texto_apoio'
                                ? 'Digite um texto de apoio... Use **negrito** ou $equação$'
                                : 'Digite a pergunta... Use **negrito** ou clique em Equação/Imagem acima'
                            }
                            className="text-xs min-h-[60px] resize-y"
                          />

                          {/* Painel Inline de Equações */}
                          {mathPanelQId === q.id && (
                            <div className="p-2.5 rounded-lg bg-purple-50/70 border border-purple-200 space-y-2">
                              <div className="flex flex-wrap items-center gap-1">
                                {MATH_TEMPLATES.map((tpl) => (
                                  <button
                                    key={tpl.label}
                                    type="button"
                                    onClick={() => setMathDraft((prev) => (prev ? `${prev} ${tpl.expr}` : tpl.expr))}
                                    className="px-2 py-0.5 text-[11px] rounded bg-white border border-purple-200 text-purple-800 hover:bg-purple-100 font-medium"
                                  >
                                    {tpl.label}
                                  </button>
                                ))}
                              </div>
                              <div className="flex flex-col sm:flex-row gap-2">
                                <Input
                                  value={mathDraft}
                                  onChange={(e) => setMathDraft(e.target.value)}
                                  placeholder="Ex: \\frac{x^{2} + 1}{2} ou \\sqrt{16}"
                                  className="h-7 text-xs font-mono bg-white flex-1"
                                />
                                <label className="flex items-center gap-1.5 text-[11px] text-slate-600 shrink-0 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={mathDisplayMode}
                                    onChange={(e) => setMathDisplayMode(e.target.checked)}
                                    className="rounded border-slate-300"
                                  />
                                  Centralizada
                                </label>
                                <Button
                                  type="button"
                                  size="sm"
                                  className="h-7 text-xs bg-purple-600 hover:bg-purple-700 text-white shrink-0"
                                  onClick={() => {
                                    if (!mathDraft.trim()) return;
                                    const delim = mathDisplayMode ? '$$' : '$';
                                    insertSnippetInQuestion(q.id, delim, delim, mathDraft.trim());
                                    setMathPanelQId(null);
                                  }}
                                >
                                  Inserir
                                </Button>
                              </div>
                              {mathDraft.trim() && (
                                <div className="bg-white rounded border border-purple-100 px-3 py-1.5 text-xs text-slate-800">
                                  <span className="text-[10px] text-slate-400 mr-2">Prévia:</span>
                                  <span
                                    dangerouslySetInnerHTML={{
                                      __html: renderMathToHtml(mathDraft, false),
                                    }}
                                  />
                                </div>
                              )}
                            </div>
                          )}

                          {/* Painel Inline de Imagem */}
                          {(imagePanelQId === q.id || q.imagemUrl) && (
                            <div className="p-2.5 rounded-lg bg-blue-50/60 border border-blue-200 space-y-2">
                              {imagePanelQId === q.id && (
                                <div className="flex flex-col sm:flex-row gap-2 items-center">
                                  <label className="inline-flex items-center gap-1.5 px-2.5 h-7 rounded-md bg-white border border-blue-300 text-blue-700 hover:bg-blue-50 text-xs font-medium cursor-pointer shrink-0">
                                    <Upload className="h-3.5 w-3.5" />
                                    Enviar arquivo
                                    <input
                                      type="file"
                                      accept="image/*"
                                      className="hidden"
                                      onChange={(e) => handleUploadImageForQuestion(q.id, e.target.files?.[0])}
                                    />
                                  </label>
                                  <Input
                                    value={q.imagemUrl?.startsWith('data:') ? '' : q.imagemUrl || ''}
                                    onChange={(e) =>
                                      handleUpdateQuestion(q.id, {
                                        imagemUrl: e.target.value.trim() || undefined,
                                        imagemLarguraPct: q.imagemLarguraPct || 65,
                                      })
                                    }
                                    placeholder="Ou cole a URL da imagem (https://...)"
                                    className="h-7 text-xs bg-white flex-1"
                                  />
                                </div>
                              )}

                              {q.imagemUrl && (
                                <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 bg-white p-2 rounded border border-blue-100">
                                  <img
                                    src={q.imagemUrl}
                                    alt={q.imagemLegenda || 'Prévia'}
                                    className="h-16 w-24 object-contain rounded border border-slate-200 bg-slate-50 shrink-0"
                                  />
                                  <div className="flex-1 w-full space-y-1.5">
                                    <Input
                                      value={q.imagemLegenda || ''}
                                      onChange={(e) => handleUpdateQuestion(q.id, { imagemLegenda: e.target.value })}
                                      placeholder="Legenda da imagem (opcional, aceita **negrito**)"
                                      className="h-7 text-xs"
                                    />
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                      <div className="flex items-center gap-1 text-[11px] text-slate-600">
                                        <span>Tamanho:</span>
                                        {[35, 50, 75, 100].map((pct) => (
                                          <button
                                            key={pct}
                                            type="button"
                                            onClick={() => handleUpdateQuestion(q.id, { imagemLarguraPct: pct })}
                                            className={`px-1.5 py-0.5 rounded border text-[10px] font-semibold ${
                                              (q.imagemLarguraPct || 65) === pct
                                                ? 'bg-blue-600 text-white border-blue-600'
                                                : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                                            }`}
                                          >
                                            {pct}%
                                          </button>
                                        ))}
                                      </div>
                                      <Button
                                        type="button"
                                        variant="ghost"
                                        size="sm"
                                        className="h-6 px-2 text-[11px] text-rose-600 hover:bg-rose-50"
                                        onClick={() => {
                                          handleUpdateQuestion(q.id, {
                                            imagemUrl: undefined,
                                            imagemLegenda: undefined,
                                          });
                                          setImagePanelQId(null);
                                        }}
                                      >
                                        <Trash2 className="h-3 w-3 mr-1" /> Remover
                                      </Button>
                                    </div>
                                  </div>
                                </div>
                              )}
                            </div>
                          )}
                        </div>

                        <div className="flex sm:flex-col gap-2 w-full sm:w-48 shrink-0">
                          <Select
                            value={q.tipo}
                            onValueChange={(v) => handleChangeQuestionType(q.id, v as TipoQuestaoForm)}
                          >
                            <SelectTrigger className="h-8 text-xs">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {(Object.keys(TIPO_QUESTAO_LABELS) as TipoQuestaoForm[]).map((tipoKey) => (
                                <SelectItem key={tipoKey} value={tipoKey} className="text-xs">
                                  {TIPO_QUESTAO_LABELS[tipoKey]}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>

                          {q.tipo !== 'texto_apoio' && (
                            <div className="flex items-center gap-1.5">
                              <Label className="text-[11px] text-slate-500 shrink-0">Valor (pts):</Label>
                              <Input
                                type="number"
                                step="0.5"
                                min="0"
                                max="100"
                                placeholder="Oculto"
                                value={q.pontos && q.pontos > 0 ? q.pontos : ''}
                                onChange={(e) => {
                                  const parsed = e.target.value === '' ? 0 : Number(e.target.value);
                                  handleUpdateQuestion(q.id, { pontos: Number.isFinite(parsed) && parsed > 0 ? parsed : 0 });
                                }}
                                className="h-7 text-xs"
                              />
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Corpo específico por tipo de questão */}
                      {(q.tipo === 'multipla_escolha' ||
                        q.tipo === 'caixas_selecao' ||
                        q.tipo === 'verdadeiro_falso') && (
                        <div className="space-y-2 pl-1">
                          {(q.opcoes || []).map((op, opIdx) => {
                            const isOptionMathOpen =
                              mathOptionTarget?.qId === q.id && mathOptionTarget?.opId === op.id;
                            const isOptionImageOpen =
                              imageOptionTarget?.qId === q.id && imageOptionTarget?.opId === op.id;
                            const hasRichContent =
                              op.texto.includes('$') || op.texto.includes('**');

                            return (
                              <div key={op.id} className="space-y-1.5">
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleToggleOptionCorrect(
                                        q.id,
                                        op.id,
                                        q.tipo === 'multipla_escolha' || q.tipo === 'verdadeiro_falso'
                                      )
                                    }
                                    title="Marcar como resposta correta (gabarito)"
                                    className={`h-6 w-6 rounded-full flex items-center justify-center border text-[10px] font-bold shrink-0 transition-colors ${
                                      op.correta
                                        ? 'bg-emerald-600 text-white border-emerald-600'
                                        : 'bg-white text-slate-500 border-slate-300 hover:border-emerald-400'
                                    }`}
                                  >
                                    {op.correta ? (
                                      <CheckCircle2 className="h-3.5 w-3.5" />
                                    ) : (
                                      formatarRotuloAlternativa(opIdx, formatacao.numeracaoAlternativas).replace(/[()]/g, '')
                                    )}
                                  </button>

                                  <Input
                                    ref={(el) => {
                                      optionInputRefs.current[`${q.id}:${op.id}`] = el;
                                    }}
                                    value={op.texto}
                                    onChange={(e) => handleUpdateOption(q.id, op.id, e.target.value)}
                                    placeholder={`Alternativa ${opIdx + 1} (aceita **negrito** ou $equação$)`}
                                    className="h-7 text-xs flex-1"
                                  />

                                  <Button
                                    type="button"
                                    variant={isOptionMathOpen ? 'default' : 'outline'}
                                    size="sm"
                                    className={`h-7 px-2 text-[11px] shrink-0 ${
                                      isOptionMathOpen
                                        ? 'bg-purple-600 hover:bg-purple-700 text-white'
                                        : 'text-slate-600 hover:bg-purple-50 hover:text-purple-700'
                                    }`}
                                    onClick={() => {
                                      setMathOptionTarget((prev) =>
                                        prev?.qId === q.id && prev?.opId === op.id
                                          ? null
                                          : { qId: q.id, opId: op.id }
                                      );
                                      setImageOptionTarget(null);
                                      setMathPanelQId(null);
                                      setImagePanelQId(null);
                                    }}
                                    title="Inserir equação matemática nesta resposta"
                                  >
                                    <Sigma className="h-3 w-3 mr-0.5" /> Eq.
                                  </Button>

                                  <Button
                                    type="button"
                                    variant={isOptionImageOpen || op.imagemUrl ? 'default' : 'outline'}
                                    size="sm"
                                    className={`h-7 px-2 text-[11px] shrink-0 ${
                                      isOptionImageOpen
                                        ? 'bg-blue-600 hover:bg-blue-700 text-white'
                                        : op.imagemUrl
                                        ? 'bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100'
                                        : 'text-slate-600 hover:bg-blue-50 hover:text-blue-700'
                                    }`}
                                    onClick={() => {
                                      setImageOptionTarget((prev) =>
                                        prev?.qId === q.id && prev?.opId === op.id
                                          ? null
                                          : { qId: q.id, opId: op.id }
                                      );
                                      setMathOptionTarget(null);
                                      setMathPanelQId(null);
                                      setImagePanelQId(null);
                                    }}
                                    title="Adicionar ou editar imagem nesta alternativa"
                                  >
                                    <ImageIcon className="h-3 w-3 mr-0.5" /> {op.imagemUrl ? 'Img ✓' : 'Img'}
                                  </Button>

                                  {q.tipo !== 'verdadeiro_falso' && (q.opcoes?.length || 0) > 1 && (
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="icon"
                                      className="h-7 w-7 text-slate-400 hover:text-rose-600"
                                      onClick={() => handleRemoveOption(q.id, op.id)}
                                    >
                                      <X className="h-3.5 w-3.5" />
                                    </Button>
                                  )}
                                </div>

                                {/* Prévia renderizada da resposta quando contém equação ou negrito */}
                                {hasRichContent && (
                                  <div className="ml-8 bg-slate-50 rounded border border-slate-200 px-2.5 py-1 text-xs text-slate-800 flex items-center gap-1.5">
                                    <span className="text-[10px] text-slate-400 shrink-0">Prévia:</span>
                                    <span
                                      dangerouslySetInnerHTML={{
                                        __html: formatarTextoRicoQuestao(op.texto),
                                      }}
                                    />
                                  </div>
                                )}

                                {/* Painel Inline de Equações para esta resposta */}
                                {isOptionMathOpen && (
                                  <div className="ml-8 p-2.5 rounded-lg bg-purple-50/70 border border-purple-200 space-y-2">
                                    <div className="flex flex-wrap items-center gap-1">
                                      {MATH_TEMPLATES.map((tpl) => (
                                        <button
                                          key={tpl.label}
                                          type="button"
                                          onClick={() =>
                                            setOptionMathDraft((prev) =>
                                              prev ? `${prev} ${tpl.expr}` : tpl.expr
                                            )
                                          }
                                          className="px-2 py-0.5 text-[11px] rounded bg-white border border-purple-200 text-purple-800 hover:bg-purple-100 font-medium"
                                        >
                                          {tpl.label}
                                        </button>
                                      ))}
                                    </div>
                                    <div className="flex flex-col sm:flex-row gap-2">
                                      <Input
                                        value={optionMathDraft}
                                        onChange={(e) => setOptionMathDraft(e.target.value)}
                                        placeholder="Ex: \\frac{3}{4} ou x^{2} + 2"
                                        className="h-7 text-xs font-mono bg-white flex-1"
                                      />
                                      <Button
                                        type="button"
                                        size="sm"
                                        className="h-7 text-xs bg-purple-600 hover:bg-purple-700 text-white shrink-0"
                                        onClick={() => {
                                          if (!optionMathDraft.trim()) return;
                                          insertSnippetInOption(
                                            q.id,
                                            op.id,
                                            '$',
                                            '$',
                                            optionMathDraft.trim()
                                          );
                                          setMathOptionTarget(null);
                                        }}
                                      >
                                        Inserir na resposta
                                      </Button>
                                    </div>
                                    {optionMathDraft.trim() && (
                                      <div className="bg-white rounded border border-purple-100 px-3 py-1.5 text-xs text-slate-800">
                                        <span className="text-[10px] text-slate-400 mr-2">Prévia:</span>
                                        <span
                                          dangerouslySetInnerHTML={{
                                            __html: renderMathToHtml(optionMathDraft, false),
                                          }}
                                        />
                                      </div>
                                    )}
                                  </div>
                                )}

                                {/* Painel Inline de Imagem para esta alternativa */}
                                {(isOptionImageOpen || op.imagemUrl) && (
                                  <div className="ml-8 p-2.5 rounded-lg bg-blue-50/60 border border-blue-200 space-y-2">
                                    {isOptionImageOpen && (
                                      <div className="flex flex-col sm:flex-row gap-2 items-center">
                                        <label className="inline-flex items-center gap-1.5 px-2.5 h-7 rounded-md bg-white border border-blue-300 text-blue-700 hover:bg-blue-50 text-xs font-medium cursor-pointer shrink-0">
                                          <Upload className="h-3.5 w-3.5" />
                                          Enviar imagem
                                          <input
                                            type="file"
                                            accept="image/*"
                                            className="hidden"
                                            onChange={(e) =>
                                              handleUploadImageForOption(q.id, op.id, e.target.files?.[0])
                                            }
                                          />
                                        </label>
                                        <Input
                                          value={op.imagemUrl?.startsWith('data:') ? '' : op.imagemUrl || ''}
                                          onChange={(e) =>
                                            handleUpdateOptionFields(q.id, op.id, {
                                              imagemUrl: e.target.value.trim() || undefined,
                                              imagemLarguraPx: op.imagemLarguraPx || 140,
                                            })
                                          }
                                          placeholder="Ou cole a URL da imagem (https://...)"
                                          className="h-7 text-xs bg-white flex-1"
                                        />
                                      </div>
                                    )}

                                    {op.imagemUrl && (
                                      <div className="flex flex-wrap items-center justify-between gap-2 bg-white p-2 rounded border border-blue-100">
                                        <img
                                          src={op.imagemUrl}
                                          alt={`Alternativa ${opIdx + 1}`}
                                          className="h-14 max-w-[140px] object-contain rounded border border-slate-200 bg-slate-50"
                                        />
                                        <div className="flex flex-wrap items-center gap-1 text-[11px] text-slate-600">
                                          <span>Tamanho:</span>
                                          {[
                                            { label: 'P', px: 90 },
                                            { label: 'M', px: 140 },
                                            { label: 'G', px: 200 },
                                            { label: 'GG', px: 260 },
                                          ].map((sz) => (
                                            <button
                                              key={sz.px}
                                              type="button"
                                              onClick={() =>
                                                handleUpdateOptionFields(q.id, op.id, {
                                                  imagemLarguraPx: sz.px,
                                                })
                                              }
                                              className={`px-1.5 py-0.5 rounded border text-[10px] font-semibold ${
                                                (op.imagemLarguraPx || 140) === sz.px
                                                  ? 'bg-blue-600 text-white border-blue-600'
                                                  : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                                              }`}
                                            >
                                              {sz.label}
                                            </button>
                                          ))}
                                          <Button
                                            type="button"
                                            variant="ghost"
                                            size="sm"
                                            className="h-6 px-2 text-[11px] text-rose-600 hover:bg-rose-50 ml-1"
                                            onClick={() => {
                                              handleUpdateOptionFields(q.id, op.id, {
                                                imagemUrl: undefined,
                                              });
                                              setImageOptionTarget(null);
                                            }}
                                          >
                                            <Trash2 className="h-3 w-3 mr-1" /> Remover
                                          </Button>
                                        </div>
                                      </div>
                                    )}
                                  </div>
                                )}
                              </div>
                            );
                          })}

                          {q.tipo !== 'verdadeiro_falso' && (
                            <div className="flex flex-wrap items-center gap-2 pt-0.5">
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="h-7 text-xs text-purple-700 hover:bg-purple-50 px-2"
                                onClick={() => handleAddOption(q.id)}
                              >
                                <Plus className="h-3.5 w-3.5 mr-1" /> Adicionar opção
                              </Button>

                              <label className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-md border border-blue-200 bg-blue-50/70 text-blue-700 hover:bg-blue-100 text-xs font-medium cursor-pointer transition-colors">
                                <ImageIcon className="h-3.5 w-3.5" />
                                Adicionar imagens como alternativas
                                <input
                                  type="file"
                                  accept="image/*"
                                  multiple
                                  className="hidden"
                                  onChange={(e) => {
                                    handleAddImagesAsOptions(q.id, e.target.files);
                                    e.target.value = '';
                                  }}
                                />
                              </label>
                            </div>
                          )}
                        </div>
                      )}

                      {(q.tipo === 'resposta_curta' || q.tipo === 'paragrafo') && (
                        <div className="bg-slate-50 rounded-lg p-2.5 border border-slate-200 space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] text-slate-500">
                              Linhas em branco na folha impressa:
                            </span>
                            <Input
                              type="number"
                              min={1}
                              max={20}
                              value={q.linhasResposta ?? (q.tipo === 'resposta_curta' ? 2 : 5)}
                              onChange={(e) =>
                                handleUpdateQuestion(q.id, {
                                  linhasResposta: Math.max(1, Math.min(20, Number(e.target.value) || 1)),
                                })
                              }
                              className="h-7 w-16 text-xs text-center"
                            />
                          </div>
                          <div className="space-y-1.5">
                            {Array.from({
                              length: Math.min(4, q.linhasResposta ?? (q.tipo === 'resposta_curta' ? 2 : 5)),
                            }).map((_, lineIdx) => (
                              <div key={lineIdx} className="border-b border-dashed border-slate-300 h-3" />
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Rodapé de Ações do Card (estilo Google Forms) */}
                      <div className="flex items-center justify-end gap-1 pt-2 border-t border-slate-100">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 text-slate-500"
                          onClick={() => handleMoveQuestion(idx, -1)}
                          disabled={idx === 0}
                          title="Mover para cima"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 text-slate-500"
                          onClick={() => handleMoveQuestion(idx, 1)}
                          disabled={idx === questoes.length - 1}
                          title="Mover para baixo"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 text-slate-500 hover:text-blue-600"
                          onClick={() => handleDuplicateQuestion(idx)}
                          title="Duplicar questão"
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 text-slate-500 hover:text-rose-600"
                          onClick={() => handleDeleteQuestion(q.id)}
                          title="Excluir questão"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Barra para adicionar novas questões */}
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1 pb-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="bg-white border-purple-200 text-purple-700 hover:bg-purple-50 text-xs"
                  onClick={() => setQuestoes((prev) => [...prev, createEmptyQuestion('multipla_escolha')])}
                >
                  <Plus className="h-3.5 w-3.5 mr-1" /> Adicionar Questão
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="bg-white text-slate-700 text-xs"
                  onClick={() => setQuestoes((prev) => [...prev, createEmptyQuestion('paragrafo')])}
                >
                  <Plus className="h-3.5 w-3.5 mr-1" /> Questão Dissertativa
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="bg-white text-slate-700 text-xs"
                  onClick={() => setQuestoes((prev) => [...prev, createEmptyQuestion('texto_apoio')])}
                >
                  <Type className="h-3.5 w-3.5 mr-1" /> Bloco de Texto
                </Button>
              </div>
            </div>

            <div
              className={`flex-1 lg:col-span-6 min-h-0 p-3 bg-slate-200/70 lg:border-l lg:border-slate-200 flex-col items-center gap-2.5 overflow-hidden ${
                activeView === 'preview' ? 'flex' : 'hidden lg:flex'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between w-full bg-white px-3 py-1.5 rounded-lg border border-slate-200 text-xs gap-2 shrink-0">
                <span className="text-slate-600 font-medium flex items-center gap-1.5">
                  <Eye className="h-3.5 w-3.5 text-purple-600 shrink-0" />
                  {modoPaginaInteiraAtivo
                    ? 'Folha A4 — Página Inteira'
                    : 'Folha A4 em tempo real'}
                </span>
                <div className="flex items-center gap-1.5">
                  <div className="flex items-center bg-slate-100 p-0.5 rounded-md border border-slate-200">
                    <button
                      type="button"
                      onClick={() => setPreviewFitMode('width')}
                      className={`px-2 py-0.5 text-[11px] rounded font-medium transition-colors ${
                        previewFitMode === 'width'
                          ? 'bg-white text-purple-700 shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Largura 100%
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewFitMode('page')}
                      className={`px-2 py-0.5 text-[11px] rounded font-medium transition-colors ${
                        previewFitMode === 'page'
                          ? 'bg-white text-purple-700 shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Folha Inteira
                    </button>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 text-xs px-2"
                    onClick={() => abrirImpressaoDocumento(draftDoc, formatacao, true)}
                  >
                    <Printer className="h-3.5 w-3.5 mr-1" /> Gabarito
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    className="h-7 text-xs px-2.5 bg-slate-800 hover:bg-slate-900 text-white"
                    onClick={() => abrirImpressaoDocumento(draftDoc, formatacao, false)}
                  >
                    <Printer className="h-3.5 w-3.5 mr-1" /> PDF
                  </Button>
                </div>
              </div>

              <div
                ref={previewStageRef}
                className={`w-full flex-1 min-h-0 flex justify-center ${
                  previewFitMode === 'page'
                    ? 'items-center overflow-hidden'
                    : 'items-start overflow-y-auto'
                }`}
              >
                <div
                  className="relative bg-white shadow-md rounded border border-slate-300 overflow-hidden shrink-0"
                  style={{
                    width: `${Math.round(A4_W * previewScale)}px`,
                    height: `${Math.round(A4_H * previewScale)}px`,
                  }}
                >
                  <iframe
                    title="Pré-visualização A4"
                    srcDoc={previewHtml}
                    className="border-0 bg-white block"
                    style={{
                      width: `${A4_W}px`,
                      height: `${A4_H}px`,
                      transform: `scale(${previewScale})`,
                      transformOrigin: 'top left',
                    }}
                  />
                </div>
              </div>
            </div>
          </div>

          <DialogFooter className="px-6 py-3 bg-white border-t border-slate-200 flex-shrink-0 flex items-center justify-between sm:justify-between">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => abrirImpressaoDocumento(draftDoc, formatacao, false)}
              className="text-xs"
            >
              <Printer className="h-3.5 w-3.5 mr-1.5" /> Imprimir / PDF
            </Button>

            <div className="flex items-center gap-2">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancelar
              </Button>
              <Button
                type="submit"
                className={
                  accentColor === 'purple'
                    ? 'bg-purple-600 hover:bg-purple-700 text-white'
                    : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                }
              >
                {initialDoc ? `Salvar ${labelEntidade}` : `Criar ${labelEntidade}`}
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
