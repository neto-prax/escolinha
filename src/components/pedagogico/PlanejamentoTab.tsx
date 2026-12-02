import React, { useEffect, useMemo, useState } from 'react';
import { useLocalStorage } from '@/hooks/useLocalStorage';
import {
  PlanejamentoAulaItem,
  StatusRevisaoPlano,
  TurmaPedagogica,
  Materia,
  ConfiguracaoAcademica,
  DEFAULT_CONFIG_ACADEMICA,
  DEFAULT_MATERIAS,
  DEFAULT_TURMAS_PEDAGOGICO,
} from '@/types/pedagogico';
import {
  CompromissoAulaDia,
  EstadoVisualCompromisso,
  gerarCompromissosRotinaParaPeriodo,
  getEstilosEstadoVisual,
  resolverEstadoVisualPlano,
  resolverRevisaoStatusAposEdicao,
} from '@/utils/rotinaAulasCalendario';
import {
  abrirPdfPlanejamento,
  criarPlanejamentoExemploParaTestePdf,
  isLocalPreviewEnvironment,
} from '@/utils/planejamentoPdf';
import { useAuth } from '@/contexts/AuthContext';
import {
  EventoCalendarioEscolar,
  DEFAULT_EVENTOS_CALENDARIO_2026,
  getDiaSemAula,
} from '@/types/calendarioEscolar';
import {
  getHorariosDisponiveisParaPlano,
  agruparOpcoesHorario,
  agruparPlanosPorData,
  ordenarPlanosPorHorario,
} from '@/utils/planejamentoHorarios';
import {
  AvaliacaoAtividadeDocumento,
  DEFAULT_FORMATACAO_ATIVIDADE,
  FormatacaoAvaliacaoAtividadeConfig,
  STORAGE_KEY_AVALIACOES_ATIVIDADES_DOCS,
  STORAGE_KEY_FORMATACAO_ATIVIDADES,
} from '@/types/avaliacaoAtividade';
import {
  AvaliacaoAtividadeBuilderModal,
  abrirImpressaoDocumento,
} from '@/components/pedagogico/AvaliacaoAtividadeBuilderModal';
import { filterRealPlanosAula } from '@/utils/purgeMockData';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from '@/components/ui/dialog';
import {
  Plus,
  Search,
  Calendar,
  Clock,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  List,
  Trash2,
  Pencil,
  CheckCircle2,
  BookOpen,
  BookOpenCheck,
  Printer,
  Copy,
  Maximize2,
  FileEdit,
  AlertTriangle,
  Check,
  ClipboardCheck,
} from 'lucide-react';
import {
  format,
  isSameMonth,
  isToday,
  addMonths,
  subMonths,
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
  eachDayOfInterval,
  isWeekend,
  parseISO,
} from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { toast } from 'sonner';

export const PlanejamentoTab: React.FC = () => {
  const { user, profile, roles, school } = useAuth();
  const [planos, setPlanos] = useLocalStorage<PlanejamentoAulaItem[]>('escolinha_planos_aula_v1', []);
  const [employees] = useLocalStorage<any[]>('escolinha_employees_v2', []);

  const isReviewer =
    roles.includes('director') ||
    roles.includes('admin') ||
    roles.length === 0 ||
    user?.email === 'super@purpple.com' ||
    user?.email === 'sport@gmail.com' ||
    (user?.user_metadata as any)?.is_super_admin === true ||
    (user?.user_metadata as any)?.role === 'superadmin';

  const isTeacherOnly = roles.includes('teacher') && !isReviewer;

  const { professorIdsPermitidos, professorNomesPermitidos } = useMemo(() => {
    const ids: string[] = [];
    const nomes: string[] = [];
    if (profile?.full_name) nomes.push(profile.full_name);
    if (user?.id) ids.push(user.id);
    const matchedEmps = employees.filter(
      (e: any) =>
        (user?.id && e.userId === user.id) ||
        (user?.email && e.userEmail?.toLowerCase() === user.email.toLowerCase()) ||
        (user?.email && e.email?.toLowerCase() === user.email.toLowerCase())
    );
    matchedEmps.forEach((e: any) => {
      if (e.id) ids.push(String(e.id));
      if (e.name) nomes.push(String(e.name));
    });
    return { professorIdsPermitidos: ids, professorNomesPermitidos: nomes };
  }, [employees, user?.id, user?.email, profile?.full_name]);

  useEffect(() => {
    const reais = filterRealPlanosAula(planos);
    if (reais.length !== planos.length) setPlanos(reais);
  }, []);
  const [turmas] = useLocalStorage<TurmaPedagogica[]>('escolinha_turmas_pedagogico_v1', DEFAULT_TURMAS_PEDAGOGICO);
  const [materias] = useLocalStorage<Materia[]>('escolinha_materias_v1', DEFAULT_MATERIAS);
  const [configAcademica] = useLocalStorage<ConfiguracaoAcademica>('escolinha_config_academica_v1', DEFAULT_CONFIG_ACADEMICA);
  const [eventosCalendario] = useLocalStorage<EventoCalendarioEscolar[]>(
    'escolinha_calendario_escolar_v1',
    DEFAULT_EVENTOS_CALENDARIO_2026
  );

  // Visualização em Calendário (padrão), Lista ou Atividades Criadas
  const [viewMode, setViewMode] = useState<'calendar' | 'list' | 'atividades'>('calendar');
  const [currentMonth, setCurrentMonth] = useState<Date>(() => new Date());
  const [selectedDateIso, setSelectedDateIso] = useState<string>(() => format(new Date(), 'yyyy-MM-dd'));

  // Construtor de Atividades (estilo Google Forms)
  const [documentosForms, setDocumentosForms] = useLocalStorage<AvaliacaoAtividadeDocumento[]>(
    STORAGE_KEY_AVALIACOES_ATIVIDADES_DOCS,
    []
  );
  const [formatacaoDocs] = useLocalStorage<FormatacaoAvaliacaoAtividadeConfig>(
    STORAGE_KEY_FORMATACAO_ATIVIDADES,
    DEFAULT_FORMATACAO_ATIVIDADE
  );
  const [isAtividadeBuilderOpen, setIsAtividadeBuilderOpen] = useState(false);
  const [editingAtividadeDoc, setEditingAtividadeDoc] = useState<AvaliacaoAtividadeDocumento | null>(null);

  // Filtros
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedTurmaFilter, setSelectedTurmaFilter] = useState('todas');
  const [selectedCicloFilter, setSelectedCicloFilter] = useState('todos');
  const [selectedEstadoFilter, setSelectedEstadoFilter] = useState<'todos' | EstadoVisualCompromisso>('todos');

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<PlanejamentoAulaItem | null>(null);
  const [formOrigemRotinaKey, setFormOrigemRotinaKey] = useState<string | undefined>(undefined);

  // Modal rápido de solicitação de revisão (Amarelo)
  const [revisaoModalPlan, setRevisaoModalPlan] = useState<PlanejamentoAulaItem | null>(null);
  const [revisaoObsInput, setRevisaoObsInput] = useState('');

  // Form State
  const [formTurmaNome, setFormTurmaNome] = useState('');
  const [formDisciplinaNome, setFormDisciplinaNome] = useState('');
  const [formCicloId, setFormCicloId] = useState('');
  const [formDataPrevista, setFormDataPrevista] = useState(() => format(new Date(), 'yyyy-MM-dd'));
  const [formHorario, setFormHorario] = useState('07:30 - 08:20');
  const [formTitulo, setFormTitulo] = useState('');
  const [formObjetivosBncc, setFormObjetivosBncc] = useState('');
  const [formConteudo, setFormConteudo] = useState('');
  const [formMetodologia, setFormMetodologia] = useState('');
  const [formMateriais, setFormMateriais] = useState('');
  const [formTarefaCasa, setFormTarefaCasa] = useState('');
  const [formStatus, setFormStatus] = useState<PlanejamentoAulaItem['status']>('Planejada');

  const ciclosDisponiveis = configAcademica?.ciclos || DEFAULT_CONFIG_ACADEMICA.ciclos;

  const turmaSelecionadaForm = useMemo(
    () => turmas.find((t) => t.nome === formTurmaNome) || null,
    [turmas, formTurmaNome]
  );

  const opcoesHorarioAgrupadas = useMemo(() => {
    const opcoes = getHorariosDisponiveisParaPlano(turmaSelecionadaForm, formDataPrevista, formHorario);
    return agruparOpcoesHorario(opcoes);
  }, [turmaSelecionadaForm, formDataPrevista, formHorario]);

  const handleChangeFormTurma = (novoNomeTurma: string) => {
    setFormTurmaNome(novoNomeTurma);
    const novaTurma = turmas.find((t) => t.nome === novoNomeTurma) || null;
    const novasOpcoes = getHorariosDisponiveisParaPlano(novaTurma, formDataPrevista);
    const horarioValido = novasOpcoes.find((o) => o.value === formHorario);
    const escolhido = horarioValido || novasOpcoes[0];
    if (escolhido) {
      setFormHorario(escolhido.value);
      if (
        escolhido.materiaSugerida &&
        materias.some((m) => m.nome === escolhido.materiaSugerida)
      ) {
        setFormDisciplinaNome(escolhido.materiaSugerida);
      }
    }
  };

  const handleOpenNewPlan = (dataPreSelecionada?: string) => {
    const dataAlvo = dataPreSelecionada || selectedDateIso || format(new Date(), 'yyyy-MM-dd');
    const turmaInicial =
      selectedTurmaFilter !== 'todas'
        ? turmas.find((t) => t.nome === selectedTurmaFilter) || turmas[0]
        : turmas[0];
    const opcoesIniciais = getHorariosDisponiveisParaPlano(turmaInicial, dataAlvo);
    const primeiroHorario = opcoesIniciais[0]?.value || '07:30 - 08:20';

    setEditingPlan(null);
    setFormOrigemRotinaKey(undefined);
    setFormTurmaNome(turmaInicial?.nome || '1º Ano A');
    setFormDisciplinaNome(opcoesIniciais[0]?.materiaSugerida || materias[0]?.nome || 'Língua Portuguesa');
    setFormCicloId(selectedCicloFilter !== 'todos' ? selectedCicloFilter : ciclosDisponiveis[0]?.id || 'b1');
    setFormDataPrevista(dataAlvo);
    setFormHorario(primeiroHorario);
    setFormTitulo('');
    setFormObjetivosBncc('');
    setFormConteudo('');
    setFormMetodologia('');
    setFormMateriais('');
    setFormTarefaCasa('');
    setFormStatus('Planejada');
    setIsModalOpen(true);
  };

  const handleOpenEditPlan = (plan: PlanejamentoAulaItem) => {
    setEditingPlan(plan);
    setFormOrigemRotinaKey(plan.origemRotinaKey);
    setFormTurmaNome(plan.turmaNome);
    setFormDisciplinaNome(plan.disciplinaNome);
    setFormCicloId(plan.cicloId);
    setFormDataPrevista(plan.dataPrevista);
    setFormHorario(plan.horario);
    setFormTitulo(plan.titulo);
    setFormObjetivosBncc(plan.objetivosBncc || '');
    setFormConteudo(plan.conteudoProgramatico);
    setFormMetodologia(plan.metodologia || '');
    setFormMateriais(plan.materiaisNecessarios || '');
    setFormTarefaCasa(plan.tarefaCasa || '');
    setFormStatus(plan.status);
    setIsModalOpen(true);
  };

  const handleOpenPlanFromCompromisso = (comp: CompromissoAulaDia) => {
    setSelectedDateIso(comp.dataIso);
    if (comp.plano) {
      handleOpenEditPlan(comp.plano);
      return;
    }
    setEditingPlan(null);
    setFormOrigemRotinaKey(comp.origemRotinaKey);
    setFormTurmaNome(comp.turmaNome);
    setFormDisciplinaNome(comp.disciplinaNome);
    setFormCicloId(selectedCicloFilter !== 'todos' ? selectedCicloFilter : ciclosDisponiveis[0]?.id || 'b1');
    setFormDataPrevista(comp.dataIso);
    setFormHorario(comp.horario);
    setFormTitulo('');
    setFormObjetivosBncc('');
    setFormConteudo('');
    setFormMetodologia('');
    setFormMateriais('');
    setFormTarefaCasa('');
    setFormStatus('Planejada');
    setIsModalOpen(true);
  };

  const handleRevisarPlano = (
    plan: PlanejamentoAulaItem,
    novoStatus: StatusRevisaoPlano,
    observacao?: string
  ) => {
    const revisorNome = profile?.full_name || user?.email || 'Coordenação';
    setPlanos((prev) =>
      prev.map((p) =>
        p.id === plan.id
          ? {
              ...p,
              revisaoStatus: novoStatus,
              revisaoObservacao: novoStatus === 'precisa_revisao' ? (observacao || '').trim() : '',
              revisadoPor: revisorNome,
              revisadoEm: new Date().toISOString(),
            }
          : p
      )
    );
    if (novoStatus === 'aprovado') {
      toast.success('Plano revisado e aprovado (Verde)!');
    } else if (novoStatus === 'precisa_revisao') {
      toast.warning('Plano marcado como "Precisa de revisão" (Amarelo).');
    } else {
      toast.info('Status de revisão redefinido para aguardando revisão (Roxo).');
    }
  };

  const handleSavePlan = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTitulo.trim()) {
      toast.error('Informe o título do plano de aula.');
      return;
    }

    const cicloObj = ciclosDisponiveis.find((c) => c.id === formCicloId) || ciclosDisponiveis[0];
    const turmaObj = turmas.find((t) => t.nome === formTurmaNome);
    const matObj = materias.find((m) => m.nome === formDisciplinaNome);

    if (editingPlan) {
      const voltouParaPendente = editingPlan.revisaoStatus === 'precisa_revisao';
      setPlanos((prev) =>
        prev.map((p) =>
          p.id === editingPlan.id
            ? {
                ...p,
                turmaId: turmaObj?.id || p.turmaId,
                turmaNome: formTurmaNome,
                disciplinaId: matObj?.id || p.disciplinaId,
                disciplinaNome: formDisciplinaNome,
                cicloId: cicloObj?.id || p.cicloId,
                cicloNome: cicloObj?.nomePublico || p.cicloNome,
                dataPrevista: formDataPrevista,
                horario: formHorario,
                titulo: formTitulo.trim(),
                objetivosBncc: formObjetivosBncc.trim(),
                conteudoProgramatico: formConteudo.trim(),
                metodologia: formMetodologia.trim(),
                materiaisNecessarios: formMateriais.trim(),
                tarefaCasa: formTarefaCasa.trim(),
                status: formStatus,
                revisaoStatus: resolverRevisaoStatusAposEdicao(p.revisaoStatus),
                revisaoObservacao: voltouParaPendente ? '' : p.revisaoObservacao,
                origemRotinaKey: formOrigemRotinaKey || p.origemRotinaKey,
              }
            : p
        )
      );
      toast.success(
        voltouParaPendente
          ? 'Plano ajustado e reenviado para revisão (Roxo)!'
          : 'Plano de aula atualizado com sucesso!'
      );
    } else {
      const novo: PlanejamentoAulaItem = {
        id: `plan-${Date.now()}`,
        turmaId: turmaObj?.id || 'turma-gen',
        turmaNome: formTurmaNome,
        disciplinaId: matObj?.id || 'mat-gen',
        disciplinaNome: formDisciplinaNome,
        cicloId: cicloObj?.id || 'b1',
        cicloNome: cicloObj?.nomePublico || '1º Bimestre',
        dataPrevista: formDataPrevista,
        horario: formHorario,
        titulo: formTitulo.trim(),
        objetivosBncc: formObjetivosBncc.trim(),
        conteudoProgramatico: formConteudo.trim(),
        metodologia: formMetodologia.trim(),
        materiaisNecessarios: formMateriais.trim(),
        tarefaCasa: formTarefaCasa.trim(),
        status: formStatus,
        revisaoStatus: 'pendente',
        origemRotinaKey: formOrigemRotinaKey,
      };

      setPlanos((prev) => [novo, ...prev]);
      toast.success('Plano de aula cadastrado (Roxo — aguardando revisão)!');
    }

    // Foca o calendário no dia salvo
    if (formDataPrevista) {
      setSelectedDateIso(formDataPrevista);
      try {
        setCurrentMonth(parseISO(formDataPrevista));
      } catch {
        // mantém mês atual
      }
    }

    setIsModalOpen(false);
  };

  const handleDeletePlan = (id: string, titulo: string) => {
    if (window.confirm(`Deseja remover o plano "${titulo}"?`)) {
      setPlanos((prev) => prev.filter((p) => p.id !== id));
      toast.success('Plano de aula removido.');
    }
  };

  const handleCycleStatus = (plan: PlanejamentoAulaItem) => {
    const nextStatus: PlanejamentoAulaItem['status'] =
      plan.status === 'Planejada'
        ? 'Em Andamento'
        : plan.status === 'Em Andamento'
        ? 'Executada'
        : 'Planejada';

    setPlanos((prev) => prev.map((p) => (p.id === plan.id ? { ...p, status: nextStatus } : p)));
    toast.success(`Status alterado para "${nextStatus}".`);
  };

  const planosFiltrados = useMemo(() => {
    return planos.filter((p) => {
      const matchSearch =
        p.titulo.toLowerCase().includes(searchTerm.toLowerCase()) ||
        p.conteudoProgramatico.toLowerCase().includes(searchTerm.toLowerCase()) ||
        p.disciplinaNome.toLowerCase().includes(searchTerm.toLowerCase());

      const matchTurma = selectedTurmaFilter === 'todas' || p.turmaNome === selectedTurmaFilter;
      const matchCiclo = selectedCicloFilter === 'todos' || p.cicloId === selectedCicloFilter;

      return matchSearch && matchTurma && matchCiclo;
    });
  }, [planos, searchTerm, selectedTurmaFilter, selectedCicloFilter]);

  const atividadesCriadasFiltradas = useMemo(() => {
    return documentosForms.filter((doc) => {
      if (doc.categoria !== 'atividade') return false;
      const matchSearch =
        doc.titulo.toLowerCase().includes(searchTerm.toLowerCase()) ||
        doc.disciplina.toLowerCase().includes(searchTerm.toLowerCase());
      const matchTurma = selectedTurmaFilter === 'todas' || doc.turma === selectedTurmaFilter;
      return matchSearch && matchTurma;
    });
  }, [documentosForms, searchTerm, selectedTurmaFilter]);

  const handleSaveAtividadeForm = (doc: AvaliacaoAtividadeDocumento) => {
    setDocumentosForms((prev) => {
      const exists = prev.some((d) => d.id === doc.id);
      return exists ? prev.map((d) => (d.id === doc.id ? doc : d)) : [doc, ...prev];
    });
    if (isModalOpen) {
      setFormTarefaCasa((prev) => {
        const referencia = `Atividade: ${doc.titulo}`;
        if (!prev.trim()) return referencia;
        if (prev.includes(doc.titulo)) return prev;
        return `${prev.trim()} | ${referencia}`;
      });
    }
    toast.success(editingAtividadeDoc ? 'Atividade atualizada com sucesso!' : 'Atividade criada com sucesso!');
  };

  const handleDuplicateAtividadeForm = (doc: AvaliacaoAtividadeDocumento) => {
    const copia: AvaliacaoAtividadeDocumento = {
      ...doc,
      id: `doc-${Date.now()}`,
      titulo: `${doc.titulo} (Cópia)`,
      criadoEm: new Date().toISOString(),
      atualizadoEm: new Date().toISOString(),
    };
    setDocumentosForms((prev) => [copia, ...prev]);
    toast.success('Atividade duplicada.');
  };

  const handleDeleteAtividadeForm = (id: string) => {
    setDocumentosForms((prev) => prev.filter((d) => d.id !== id));
    toast.success('Atividade removida.');
  };

  const planosPorData = useMemo(() => agruparPlanosPorData(planosFiltrados), [planosFiltrados]);

  const planosOrdenadosLista = useMemo(() => {
    return [...planosFiltrados].sort((a, b) => {
      if (a.dataPrevista !== b.dataPrevista) {
        return b.dataPrevista.localeCompare(a.dataPrevista);
      }
      return ordenarPlanosPorHorario([a, b])[0].id === a.id ? -1 : 1;
    });
  }, [planosFiltrados]);

  const diasDoMes = useMemo(() => {
    const start = startOfWeek(startOfMonth(currentMonth), { weekStartsOn: 0 });
    const end = endOfWeek(endOfMonth(currentMonth), { weekStartsOn: 0 });
    return eachDayOfInterval({ start, end });
  }, [currentMonth]);

  const datasDoMesIso = useMemo(
    () => diasDoMes.map((dia) => format(dia, 'yyyy-MM-dd')),
    [diasDoMes]
  );

  const compromissosPorData = useMemo(
    () =>
      gerarCompromissosRotinaParaPeriodo(
        turmas,
        planos,
        datasDoMesIso,
        eventosCalendario,
        {
          turmaNome: selectedTurmaFilter,
          estadoVisual: selectedEstadoFilter,
          searchTerm,
          restringirAoProfessor: isTeacherOnly,
          professorIdsPermitidos,
          professorNomesPermitidos,
        }
      ),
    [
      turmas,
      planos,
      datasDoMesIso,
      eventosCalendario,
      selectedTurmaFilter,
      selectedEstadoFilter,
      searchTerm,
      isTeacherOnly,
      professorIdsPermitidos,
      professorNomesPermitidos,
    ]
  );

  const compromissosDoDiaSelecionado = useMemo(() => {
    if (compromissosPorData[selectedDateIso]) {
      return compromissosPorData[selectedDateIso];
    }
    const extra = gerarCompromissosRotinaParaPeriodo(
      turmas,
      planos,
      [selectedDateIso],
      eventosCalendario,
      {
        turmaNome: selectedTurmaFilter,
        estadoVisual: selectedEstadoFilter,
        searchTerm,
        restringirAoProfessor: isTeacherOnly,
        professorIdsPermitidos,
        professorNomesPermitidos,
      }
    );
    return extra[selectedDateIso] || [];
  }, [
    compromissosPorData,
    selectedDateIso,
    turmas,
    planos,
    eventosCalendario,
    selectedTurmaFilter,
    selectedEstadoFilter,
    searchTerm,
    isTeacherOnly,
    professorIdsPermitidos,
    professorNomesPermitidos,
  ]);

  const diaSemAulaSelecionado = useMemo(
    () => getDiaSemAula(selectedDateIso, eventosCalendario),
    [selectedDateIso, eventosCalendario]
  );

  const getStatusBadgeClasses = (status: PlanejamentoAulaItem['status']) => {
    if (status === 'Executada') {
      return 'bg-emerald-100 text-emerald-800 border-emerald-300';
    }
    if (status === 'Em Andamento') {
      return 'bg-blue-100 text-blue-800 border-blue-300';
    }
    return 'bg-purple-100 text-purple-800 border-purple-300';
  };

  const getStatusDotClass = (status: PlanejamentoAulaItem['status']) => {
    if (status === 'Executada') return 'bg-emerald-500';
    if (status === 'Em Andamento') return 'bg-blue-500';
    return 'bg-purple-500';
  };

  const formatDataSelecionadaLabel = (iso: string) => {
    try {
      return format(parseISO(iso), "EEEE, dd 'de' MMMM", { locale: ptBR });
    } catch {
      return iso;
    }
  };

  const handleGerarPdfPlanejamento = (
    listaEspecifica?: PlanejamentoAulaItem[],
    subtituloCustom?: string
  ) => {
    const mesRef = format(currentMonth, 'yyyy-MM');
    const mesLabel = format(currentMonth, "MMMM 'de' yyyy", { locale: ptBR });

    const basePlanos = listaEspecifica
      ? listaEspecifica
      : planosFiltrados.filter((p) => {
          const matchMes = (p.dataPrevista || '').startsWith(mesRef);
          if (!matchMes) return false;
          return selectedEstadoFilter === 'todos' || selectedEstadoFilter === 'nao_planejada'
            ? true
            : resolverEstadoVisualPlano(p) === selectedEstadoFilter;
        });

    if (basePlanos.length === 0) {
      toast.info(
        listaEspecifica
          ? 'Nenhum plano de aula para gerar o PDF.'
          : `Nenhum plano de aula cadastrado em ${mesLabel} para gerar o PDF mensal.`
      );
      return;
    }

    const partesFiltro: string[] = [];
    if (!listaEspecifica) {
      partesFiltro.push(`Mês: ${mesLabel}`);
      if (selectedTurmaFilter !== 'todas') partesFiltro.push(`Turma: ${selectedTurmaFilter}`);
      if (selectedCicloFilter !== 'todos') {
        const ciclo = ciclosDisponiveis.find((c) => c.id === selectedCicloFilter);
        partesFiltro.push(`Ciclo: ${ciclo?.nomePublico || selectedCicloFilter}`);
      }
      if (selectedEstadoFilter !== 'todos') {
        partesFiltro.push(`Status: ${getEstilosEstadoVisual(selectedEstadoFilter).shortLabel}`);
      }
      if (searchTerm.trim()) partesFiltro.push(`Busca: "${searchTerm.trim()}"`);
    }

    const abriu = abrirPdfPlanejamento(basePlanos, {
      escolaNome: school?.name || 'Escola',
      escolaLogoUrl: school?.logo_url || null,
      mesReferencia: listaEspecifica ? undefined : mesRef,
      mesLabel: listaEspecifica ? undefined : mesLabel,
      subtitulo:
        subtituloCustom ||
        (listaEspecifica?.length === 1
          ? `Plano de Aula — ${listaEspecifica[0].turmaNome} • ${listaEspecifica[0].disciplinaNome}`
          : `Planejamento Mensal de Aulas — ${mesLabel}`),
      filtrosResumo: partesFiltro.join(' | '),
    });

    if (!abriu) {
      toast.error('Pop-up bloqueado pelo navegador. Permita pop-ups para gerar o PDF.');
    }
  };

  const isLocalPreview = isLocalPreviewEnvironment();

  const handleTestarPdfLocal = () => {
    const mesRef = format(currentMonth, 'yyyy-MM');
    const mesLabel = format(currentMonth, "MMMM 'de' yyyy", { locale: ptBR });
    const exemplos = criarPlanejamentoExemploParaTestePdf(mesRef);
    const abriu = abrirPdfPlanejamento(exemplos, {
      escolaNome: school?.name || 'Escola (Teste Local)',
      escolaLogoUrl: school?.logo_url || null,
      mesReferencia: mesRef,
      mesLabel,
      subtitulo: `Planejamento Mensal (Exemplo Local) — ${mesLabel}`,
      filtrosResumo: 'Dados fictícios apenas para teste visual de formatação A4 (não salvos no sistema)',
    });
    if (!abriu) {
      toast.error('Pop-up bloqueado pelo navegador. Permita pop-ups para visualizar o PDF de teste.');
    }
  };

  return (
    <div className="space-y-5">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-4 border rounded-xl shadow-sm">
        <div>
          <h2 className="text-lg font-bold text-slate-800 flex items-center gap-2">
            <CalendarDays className="text-purple-600" size={22} />
            Planejamento de Aulas & BNCC
          </h2>
          <p className="text-xs text-slate-500">
            Organize sua rotina diária de aulas no calendário, selecione horários da grade e acompanhe objetivos BNCC por turma.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {isLocalPreview && (
            <Button
              variant="outline"
              onClick={handleTestarPdfLocal}
              className="border-dashed border-amber-400 text-amber-800 bg-amber-50/70 hover:bg-amber-100 flex items-center gap-1.5 text-xs shadow-xs"
              title="Visível apenas em ambiente local: abre um PDF mensal fictício (3 folhas / 1 dia por folha) sem salvar nada no banco"
            >
              <Printer size={15} className="text-amber-600" />
              Testar PDF (Local)
            </Button>
          )}
          <Button
            variant="outline"
            onClick={() => handleGerarPdfPlanejamento()}
            className="border-slate-300 text-slate-700 hover:bg-slate-50 flex items-center gap-2 shadow-xs capitalize"
            title="Gerar PDF A4 mensal (1 dia por folha) do mês selecionado no calendário"
          >
            <Printer size={16} className="text-purple-600" />
            Gerar PDF ({format(currentMonth, 'MMM/yyyy', { locale: ptBR })})
          </Button>
          <Button
            variant="outline"
            onClick={() => {
              setEditingAtividadeDoc(null);
              setIsAtividadeBuilderOpen(true);
            }}
            className="border-emerald-300 text-emerald-700 hover:bg-emerald-50 flex items-center gap-2 shadow-xs"
          >
            <BookOpenCheck size={16} /> Criar Atividade
          </Button>
          <Button
            onClick={() => handleOpenNewPlan()}
            className="bg-purple-600 hover:bg-purple-700 text-white flex items-center gap-2 shadow-sm"
          >
            <Plus size={16} /> Novo Plano de Aula
          </Button>
        </div>
      </div>

      {/* Controles de Navegação, Visualização e Filtros */}
      <Card className="border-slate-200 shadow-xs">
        <CardContent className="p-3.5 space-y-3">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            {/* Navegador de Mês (quando em modo Calendário) */}
            {viewMode === 'calendar' ? (
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="icon"
                  className="h-8 w-8"
                  onClick={() => setCurrentMonth((prev) => subMonths(prev, 1))}
                  title="Mês anterior"
                >
                  <ChevronLeft size={16} />
                </Button>

                <div className="text-center min-w-[165px]">
                  <h3 className="font-bold text-slate-800 text-sm capitalize">
                    {format(currentMonth, 'MMMM yyyy', { locale: ptBR })}
                  </h3>
                </div>

                <Button
                  variant="outline"
                  size="icon"
                  className="h-8 w-8"
                  onClick={() => setCurrentMonth((prev) => addMonths(prev, 1))}
                  title="Próximo mês"
                >
                  <ChevronRight size={16} />
                </Button>

                <Button
                  variant="ghost"
                  size="sm"
                  className="text-xs text-purple-600 h-8"
                  onClick={() => {
                    const hoje = new Date();
                    setCurrentMonth(hoje);
                    setSelectedDateIso(format(hoje, 'yyyy-MM-dd'));
                  }}
                >
                  Hoje
                </Button>
              </div>
            ) : (
              <div className="text-xs font-medium text-slate-500">
                Exibindo <strong className="text-slate-700">{planosFiltrados.length}</strong> plano(s) de aula
              </div>
            )}

            {/* Alternador Calendário vs Lista */}
            <div className="flex items-center gap-2">
              <div className="bg-slate-100 p-0.5 rounded-lg flex items-center border border-slate-200">
                <Button
                  variant={viewMode === 'calendar' ? 'default' : 'ghost'}
                  size="sm"
                  className={`h-7 text-xs px-2.5 ${
                    viewMode === 'calendar'
                      ? 'bg-white text-purple-700 shadow-xs hover:bg-white'
                      : 'text-slate-600 hover:text-slate-800'
                  }`}
                  onClick={() => setViewMode('calendar')}
                >
                  <Calendar size={13} className="mr-1.5" /> Calendário
                </Button>
                <Button
                  variant={viewMode === 'list' ? 'default' : 'ghost'}
                  size="sm"
                  className={`h-7 text-xs px-2.5 ${
                    viewMode === 'list'
                      ? 'bg-white text-purple-700 shadow-xs hover:bg-white'
                      : 'text-slate-600 hover:text-slate-800'
                  }`}
                  onClick={() => setViewMode('list')}
                >
                  <List size={13} className="mr-1.5" /> Lista
                </Button>
                <Button
                  variant={viewMode === 'atividades' ? 'default' : 'ghost'}
                  size="sm"
                  className={`h-7 text-xs px-2.5 ${
                    viewMode === 'atividades'
                      ? 'bg-white text-emerald-700 shadow-xs hover:bg-white'
                      : 'text-slate-600 hover:text-slate-800'
                  }`}
                  onClick={() => setViewMode('atividades')}
                >
                  <BookOpenCheck size={13} className="mr-1.5" /> Atividades ({atividadesCriadasFiltradas.length})
                </Button>
              </div>
            </div>
          </div>

          {/* Barra de Filtros */}
          <div className="flex flex-col sm:flex-row items-center gap-2.5 pt-2 border-t border-slate-100">
            <div className="relative flex-1 w-full">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={15} />
              <Input
                placeholder="Buscar por conteúdo, título ou disciplina..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-9 h-8 text-xs"
              />
            </div>

            <Select value={selectedTurmaFilter} onValueChange={setSelectedTurmaFilter}>
              <SelectTrigger className="w-full sm:w-[180px] h-8 text-xs">
                <SelectValue placeholder="Turma" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="todas">Todas as Turmas</SelectItem>
                {turmas.map((t) => (
                  <SelectItem key={t.id} value={t.nome}>
                    {t.nome}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={selectedCicloFilter} onValueChange={setSelectedCicloFilter}>
              <SelectTrigger className="w-full sm:w-[170px] h-8 text-xs">
                <SelectValue placeholder="Ciclo Letivo" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todos os Ciclos</SelectItem>
                {ciclosDisponiveis.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.nomePublico}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={selectedEstadoFilter}
              onValueChange={(v) => setSelectedEstadoFilter(v as 'todos' | EstadoVisualCompromisso)}
            >
              <SelectTrigger className="w-full sm:w-[190px] h-8 text-xs">
                <SelectValue placeholder="Status do Planejamento" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todos os Status</SelectItem>
                <SelectItem value="nao_planejada">Cinza — Não planejadas</SelectItem>
                <SelectItem value="planejada">Roxo — Planejadas</SelectItem>
                <SelectItem value="aprovada">Verde — Revisadas (OK)</SelectItem>
                <SelectItem value="precisa_revisao">Amarelo — Precisa revisão</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* ======================= MODO CALENDÁRIO ======================= */}
      {viewMode === 'calendar' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* Grade Mensal */}
          <Card className="xl:col-span-8 border-slate-200 shadow-sm overflow-hidden">
            <CardContent className="p-0">
              {/* Legenda Rápida */}
              <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 bg-slate-50/70 border-b border-slate-100 text-[11px] text-slate-600">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-slate-400" /> Da rotina (não planejada)
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-purple-600" /> Planejada
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" /> Revisada (OK)
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-amber-500" /> Precisa de revisão
                  </span>
                </div>
                <span className="text-[10px] text-slate-400">
                  Clique em uma aula para planejar ou revisar
                </span>
              </div>

              {/* Cabeçalho dos Dias da Semana */}
              <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50 text-center text-xs font-semibold text-slate-600 py-2">
                <span className="text-rose-500">Dom</span>
                <span>Seg</span>
                <span>Ter</span>
                <span>Qua</span>
                <span>Qui</span>
                <span>Sex</span>
                <span className="text-purple-600">Sáb</span>
              </div>

              {/* Células dos Dias */}
              <div className="grid grid-cols-7 auto-rows-fr divide-x divide-y divide-slate-100">
                {diasDoMes.map((dia) => {
                  const diaIso = format(dia, 'yyyy-MM-dd');
                  const isCurrent = isSameMonth(dia, currentMonth);
                  const isCurrentDay = isToday(dia);
                  const isSelected = diaIso === selectedDateIso;
                  const isFimDeSemana = isWeekend(dia);
                  const compromissosDoDia = compromissosPorData[diaIso] || [];
                  const diaSemAula = getDiaSemAula(diaIso, eventosCalendario);

                  return (
                    <div
                      key={diaIso}
                      onClick={() => setSelectedDateIso(diaIso)}
                      className={`min-h-[92px] sm:min-h-[108px] p-1.5 transition-all cursor-pointer group flex flex-col justify-between relative ${
                        !isCurrent
                          ? 'bg-slate-50/70 text-slate-400'
                          : diaSemAula
                          ? 'bg-rose-50/35 hover:bg-rose-50/70'
                          : isFimDeSemana
                          ? 'bg-slate-50/35 hover:bg-purple-50/30'
                          : 'bg-white hover:bg-purple-50/30'
                      } ${isSelected ? 'ring-2 ring-inset ring-purple-600 bg-purple-50/40 z-10' : ''}`}
                    >
                      {/* Cabeçalho do dia */}
                      <div className="flex items-center justify-between gap-1">
                        <span
                          className={`text-xs font-bold inline-flex items-center justify-center w-6 h-6 rounded-full ${
                            isCurrentDay
                              ? 'bg-purple-600 text-white shadow-xs'
                              : isSelected
                              ? 'bg-purple-100 text-purple-800'
                              : diaSemAula
                              ? 'text-rose-600'
                              : isCurrent
                              ? 'text-slate-700'
                              : 'text-slate-400'
                          }`}
                        >
                          {format(dia, 'd')}
                        </span>

                        <div className="flex items-center gap-1">
                          {compromissosDoDia.length > 0 && (
                            <span className="text-[10px] font-bold text-slate-700 bg-slate-100 px-1.5 rounded-full">
                              {compromissosDoDia.length}
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedDateIso(diaIso);
                              handleOpenNewPlan(diaIso);
                            }}
                            className="opacity-0 group-hover:opacity-100 transition-opacity p-0.5 rounded text-purple-600 hover:bg-purple-100"
                            title="Novo plano de aula neste dia"
                          >
                            <Plus size={13} />
                          </button>
                        </div>
                      </div>

                      {/* Compromissos da rotina e aulas planejadas no dia */}
                      <div className="space-y-1 mt-1 flex-1 overflow-hidden">
                        {diaSemAula && compromissosDoDia.length === 0 && (
                          <div
                            className="text-[9px] px-1.5 py-0.5 rounded bg-rose-100/80 text-rose-700 truncate font-medium"
                            title={diaSemAula.titulo}
                          >
                            {diaSemAula.titulo}
                          </div>
                        )}

                        {compromissosDoDia.slice(0, 3).map((comp) => {
                          const horaInicio = comp.horario?.split('-')[0]?.trim() || '';
                          const estilo = getEstilosEstadoVisual(comp.estadoVisual);
                          return (
                            <div
                              key={comp.id}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleOpenPlanFromCompromisso(comp);
                              }}
                              title={`${comp.horario} • ${comp.disciplinaNome} (${comp.turmaNome}) — ${
                                comp.plano ? comp.plano.titulo : 'Clique para planejar esta aula'
                              } [${estilo.label}]`}
                              className={`text-[10px] leading-tight px-1.5 py-0.5 rounded truncate font-medium flex items-center gap-1 border cursor-pointer transition-colors ${estilo.chipClass}`}
                            >
                              <span
                                className={`w-1.5 h-1.5 rounded-full shrink-0 ${estilo.dotClass}`}
                              />
                              <span className="font-mono text-[9px] shrink-0">{horaInicio}</span>
                              <span className="truncate">{comp.disciplinaNome}</span>
                            </div>
                          );
                        })}

                        {compromissosDoDia.length > 3 && (
                          <div className="text-[10px] text-purple-700 font-semibold pl-1">
                            +{compromissosDoDia.length - 3} aula(s)
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>

          {/* Painel Lateral: Planos de Aula do Dia Selecionado */}
          <Card className="xl:col-span-4 border-slate-200 shadow-sm xl:sticky xl:top-4">
            <CardHeader className="pb-3 border-b border-slate-100 bg-slate-50/60">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-purple-600 block">
                    Agenda do Dia
                  </span>
                  <CardTitle className="text-base font-bold text-slate-800 capitalize mt-0.5">
                    {formatDataSelecionadaLabel(selectedDateIso)}
                  </CardTitle>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {compromissosDoDiaSelecionado.length === 0
                      ? 'Nenhuma aula na rotina ou planejada para este dia'
                      : `${compromissosDoDiaSelecionado.length} aula(s) em ordem de horário`}
                  </p>
                </div>
                <Button
                  size="sm"
                  onClick={() => handleOpenNewPlan(selectedDateIso)}
                  className="bg-purple-600 hover:bg-purple-700 text-white text-xs h-8 px-2.5 shrink-0"
                >
                  <Plus size={14} className="mr-1" /> Aula
                </Button>
              </div>

              {diaSemAulaSelecionado && (
                <div className="mt-2 p-2 rounded-lg bg-rose-50 border border-rose-200 text-[11px] text-rose-700 font-medium">
                  📅 Calendário escolar: <strong>{diaSemAulaSelecionado.titulo}</strong> (dia sem aula)
                </div>
              )}
            </CardHeader>

            <CardContent className="p-3.5 space-y-3 max-h-[620px] overflow-y-auto">
              {compromissosDoDiaSelecionado.length === 0 ? (
                <div className="text-center py-10 px-3 border border-dashed border-slate-200 rounded-xl bg-slate-50/40">
                  <BookOpen size={32} className="mx-auto text-slate-300 mb-2" />
                  <p className="text-xs font-semibold text-slate-600">Dia livre no planejamento</p>
                  <p className="text-[11px] text-slate-400 mt-1">
                    Cadastre a grade horária da turma em <strong>Turmas & Horários</strong> ou clique em <strong>+ Aula</strong>.
                  </p>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleOpenNewPlan(selectedDateIso)}
                    className="mt-3 text-xs border-purple-200 text-purple-700 hover:bg-purple-50"
                  >
                    <Plus size={13} className="mr-1" /> Planejar Aula para este Dia
                  </Button>
                </div>
              ) : (
                compromissosDoDiaSelecionado.map((comp) => {
                  const estilo = getEstilosEstadoVisual(comp.estadoVisual);
                  const p = comp.plano;

                  if (!p) {
                    // Compromisso gerado automaticamente da rotina (CINZA — ainda não planejado)
                    return (
                      <div
                        key={comp.id}
                        onClick={() => handleOpenPlanFromCompromisso(comp)}
                        className={`p-3 rounded-xl border transition-all shadow-xs space-y-2 cursor-pointer ${estilo.cardBorderClass}`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1 text-[11px] font-mono font-bold text-slate-700 bg-white px-2 py-0.5 rounded-md border border-slate-300">
                            <Clock size={12} />
                            {comp.horario}
                          </span>
                          <Badge className={`text-[10px] font-semibold border ${estilo.badgeClass}`}>
                            <span className={`w-1.5 h-1.5 rounded-full mr-1.5 ${estilo.dotClass}`} />
                            {estilo.shortLabel}
                          </Badge>
                        </div>

                        <div>
                          <div className="flex flex-wrap items-center gap-1.5 mb-1">
                            <Badge variant="outline" className="text-[10px] text-slate-700 bg-white border-slate-300">
                              {comp.turmaNome}
                            </Badge>
                            <Badge variant="outline" className="text-[10px] text-slate-700 bg-white border-slate-300">
                              {comp.disciplinaNome}
                            </Badge>
                            {comp.subSlotRotulo && (
                              <Badge variant="outline" className="text-[10px] text-slate-500 bg-white border-slate-200">
                                {comp.subSlotRotulo}
                              </Badge>
                            )}
                          </div>
                          <p className="text-xs text-slate-500">
                            Compromisso da rotina semanal{comp.professorNome ? ` • Prof. ${comp.professorNome}` : ''}. Clique para planejar esta aula.
                          </p>
                        </div>

                        <div className="flex items-center justify-end pt-1 border-t border-slate-200/70">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-7 px-2.5 text-xs border-purple-300 text-purple-700 bg-white hover:bg-purple-50"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleOpenPlanFromCompromisso(comp);
                            }}
                          >
                            <Plus size={12} className="mr-1" /> Planejar Aula
                          </Button>
                        </div>
                      </div>
                    );
                  }

                  // Compromisso já planejado (ROXO / VERDE / AMARELO)
                  return (
                    <div
                      key={p.id}
                      className={`p-3 rounded-xl border transition-all shadow-xs space-y-2 ${estilo.cardBorderClass}`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1 text-[11px] font-mono font-bold text-purple-700 bg-white px-2 py-0.5 rounded-md border border-purple-200">
                          <Clock size={12} />
                          {p.horario}
                        </span>

                        <Badge className={`text-[10px] font-semibold border ${estilo.badgeClass}`}>
                          <span className={`w-1.5 h-1.5 rounded-full mr-1.5 ${estilo.dotClass}`} />
                          {estilo.shortLabel}
                        </Badge>
                      </div>

                      <div>
                        <div className="flex flex-wrap items-center gap-1.5 mb-1">
                          <Badge variant="outline" className="text-[10px] text-purple-700 bg-white border-purple-200">
                            {p.turmaNome}
                          </Badge>
                          <Badge variant="outline" className="text-[10px] text-blue-700 bg-white border-blue-200">
                            {p.disciplinaNome}
                          </Badge>
                        </div>
                        <h4 className="text-sm font-bold text-slate-800 leading-snug">{p.titulo}</h4>
                      </div>

                      <p className="text-xs text-slate-600 line-clamp-2 bg-white/80 p-2 rounded-lg border border-slate-100">
                        {p.conteudoProgramatico}
                      </p>

                      {p.objetivosBncc && (
                        <p className="text-[11px] text-slate-500 line-clamp-1" title={p.objetivosBncc}>
                          <strong>BNCC:</strong> {p.objetivosBncc}
                        </p>
                      )}

                      {p.revisaoStatus === 'precisa_revisao' && p.revisaoObservacao && (
                        <div className="p-2 rounded-lg bg-amber-100/80 border border-amber-300 text-[11px] text-amber-900 flex items-start gap-1.5">
                          <AlertTriangle size={13} className="shrink-0 mt-0.5 text-amber-700" />
                          <div>
                            <strong className="block">Revisão solicitada{p.revisadoPor ? ` por ${p.revisadoPor}` : ''}:</strong>
                            <span>{p.revisaoObservacao}</span>
                          </div>
                        </div>
                      )}

                      {p.revisaoStatus === 'aprovado' && p.revisadoPor && (
                        <p className="text-[10px] text-emerald-700 flex items-center gap-1">
                          <ClipboardCheck size={12} /> Revisado e aprovado por {p.revisadoPor}
                        </p>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-1 pt-1.5 border-t border-slate-200/70">
                        {isReviewer ? (
                          <div className="flex items-center gap-1">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className={`h-7 px-2 text-[11px] ${
                                p.revisaoStatus === 'aprovado'
                                  ? 'bg-emerald-600 text-white border-emerald-600 hover:bg-emerald-700'
                                  : 'border-emerald-300 text-emerald-700 bg-white hover:bg-emerald-50'
                              }`}
                              onClick={() => handleRevisarPlano(p, 'aprovado')}
                              title="Marcar plano como revisado e OK (Verde)"
                            >
                              <Check size={12} className="mr-1" /> OK
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className={`h-7 px-2 text-[11px] ${
                                p.revisaoStatus === 'precisa_revisao'
                                  ? 'bg-amber-500 text-white border-amber-500 hover:bg-amber-600'
                                  : 'border-amber-300 text-amber-800 bg-white hover:bg-amber-50'
                              }`}
                              onClick={() => {
                                setRevisaoModalPlan(p);
                                setRevisaoObsInput(p.revisaoObservacao || '');
                              }}
                              title="Solicitar revisão ao professor (Amarelo)"
                            >
                              <AlertTriangle size={12} className="mr-1" /> Revisar
                            </Button>
                          </div>
                        ) : (
                          <span />
                        )}

                        <div className="flex items-center gap-1">
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-7 px-2 text-xs text-purple-700 hover:bg-purple-50"
                            onClick={() => handleGerarPdfPlanejamento([p])}
                            title="Gerar PDF A4 deste plano de aula"
                          >
                            <Printer size={12} className="mr-1" /> PDF
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-7 px-2 text-xs text-blue-600 hover:bg-blue-50"
                            onClick={() => handleOpenEditPlan(p)}
                          >
                            <Pencil size={12} className="mr-1" /> Editar
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-7 px-2 text-xs text-rose-600 hover:bg-rose-50"
                            onClick={() => handleDeletePlan(p.id, p.titulo)}
                          >
                            <Trash2 size={12} className="mr-1" /> Excluir
                          </Button>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* ======================= MODO LISTA ======================= */}
      {viewMode === 'list' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {planosOrdenadosLista.length === 0 ? (
            <div className="col-span-full text-center py-12 bg-white rounded-xl border border-dashed text-slate-500">
              <CalendarDays size={40} className="mx-auto text-slate-300 mb-2" />
              <p className="font-semibold">Nenhum plano de aula encontrado para estes filtros.</p>
              <p className="text-xs text-slate-400 mt-1">Crie um novo plano de aula clicando no botão acima.</p>
            </div>
          ) : (
            planosOrdenadosLista.map((p) => (
              <Card key={p.id} className="border-slate-200 hover:border-purple-300 transition-all shadow-sm">
                <CardHeader className="pb-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5 mb-1">
                        <Badge variant="outline" className="text-[10px] text-purple-700 bg-purple-50 border-purple-200 font-semibold">
                          {p.turmaNome}
                        </Badge>
                        <Badge variant="outline" className="text-[10px] text-blue-700 bg-blue-50 border-blue-200 font-semibold">
                          {p.disciplinaNome}
                        </Badge>
                        <Badge variant="outline" className="text-[10px] text-slate-600 bg-slate-50 border-slate-200">
                          {p.cicloNome}
                        </Badge>
                      </div>
                      <CardTitle className="text-base font-bold text-slate-800">{p.titulo}</CardTitle>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleCycleStatus(p)}
                      title="Clique para alternar o status"
                      className="cursor-pointer"
                    >
                      <Badge className={`text-[10px] font-semibold ${getStatusBadgeClasses(p.status)}`}>
                        {p.status}
                      </Badge>
                    </button>
                  </div>
                </CardHeader>

                <CardContent className="space-y-2.5 text-xs text-slate-600 pb-3">
                  <div className="flex items-center gap-3 text-slate-500 text-[11px]">
                    <span className="flex items-center gap-1">
                      <Calendar size={13} className="text-purple-600" />
                      {new Date(p.dataPrevista + 'T12:00:00').toLocaleDateString('pt-BR')}
                    </span>
                    <span className="flex items-center gap-1">
                      <Clock size={13} className="text-purple-600" />
                      {p.horario}
                    </span>
                  </div>

                  <div className="bg-slate-50 p-2 rounded-lg border border-slate-100 space-y-1">
                    <span className="font-semibold text-slate-700 block text-[11px]">Conteúdo Programático:</span>
                    <p className="line-clamp-2 text-slate-600">{p.conteudoProgramatico}</p>
                  </div>

                  {p.objetivosBncc && (
                    <div className="text-[11px] text-slate-500 line-clamp-1" title={p.objetivosBncc}>
                      <strong>BNCC:</strong> {p.objetivosBncc}
                    </div>
                  )}
                </CardContent>

                <div className="p-2.5 bg-slate-50 border-t flex items-center justify-end gap-2 rounded-b-xl">
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-xs text-blue-600 hover:bg-blue-50"
                    onClick={() => handleOpenEditPlan(p)}
                  >
                    <Pencil size={13} className="mr-1" /> Editar
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-xs text-purple-700 hover:bg-purple-50"
                    onClick={() => handleGerarPdfPlanejamento([p])}
                    title="Gerar PDF A4 deste plano de aula"
                  >
                    <Printer size={13} className="mr-1" /> PDF
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-xs text-rose-600 hover:bg-rose-50"
                    onClick={() => handleDeletePlan(p.id, p.titulo)}
                  >
                    <Trash2 size={13} className="mr-1" /> Excluir
                  </Button>
                </div>
              </Card>
            ))
          )}
        </div>
      )}

      {/* ======================= MODO ATIVIDADES CRIADAS ======================= */}
      {viewMode === 'atividades' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {atividadesCriadasFiltradas.length === 0 ? (
            <div className="col-span-full text-center py-12 bg-white rounded-xl border border-dashed text-slate-500">
              <BookOpenCheck size={40} className="mx-auto text-slate-300 mb-2" />
              <p className="font-semibold">Nenhuma atividade criada ainda.</p>
              <p className="text-xs text-slate-400 mt-1">
                Clique em <strong>Criar Atividade</strong> para montar uma folha de questões (normal ou Página Inteira).
              </p>
              <Button
                size="sm"
                className="mt-3 bg-emerald-600 hover:bg-emerald-700 text-white text-xs"
                onClick={() => {
                  setEditingAtividadeDoc(null);
                  setIsAtividadeBuilderOpen(true);
                }}
              >
                <BookOpenCheck size={14} className="mr-1.5" /> Criar Primeira Atividade
              </Button>
            </div>
          ) : (
            atividadesCriadasFiltradas.map((doc) => (
              <Card key={doc.id} className="border-slate-200 hover:border-emerald-300 transition-all shadow-sm">
                <CardHeader className="pb-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5 mb-1">
                        <Badge variant="outline" className="text-[10px] text-purple-700 bg-purple-50 border-purple-200">
                          {doc.turma}
                        </Badge>
                        <Badge variant="outline" className="text-[10px] text-blue-700 bg-blue-50 border-blue-200">
                          {doc.disciplina}
                        </Badge>
                        <Badge variant="outline" className="text-[10px] text-slate-600 bg-slate-50">
                          {doc.questoes.length} questão(ões)
                        </Badge>
                        {doc.paginaInteira && (
                          <Badge className="text-[10px] bg-amber-100 text-amber-800 border-amber-300 gap-1">
                            <Maximize2 size={10} /> Página Inteira
                          </Badge>
                        )}
                      </div>
                      <CardTitle className="text-base font-bold text-slate-800">{doc.titulo}</CardTitle>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="space-y-2 pb-3 text-xs text-slate-600">
                  <div className="flex items-center gap-2 text-[11px] text-slate-500">
                    <Calendar size={13} className="text-emerald-600" />
                    {doc.dataAplicacao
                      ? new Date(doc.dataAplicacao + 'T12:00:00').toLocaleDateString('pt-BR')
                      : 'Sem data'}
                    <span>•</span>
                    <span>{doc.bimestre}</span>
                  </div>
                  {doc.instrucoes && (
                    <p className="text-xs text-slate-500 line-clamp-2 bg-slate-50 p-2 rounded border border-slate-100">
                      {doc.instrucoes}
                    </p>
                  )}
                  <div className="flex items-center justify-end gap-1 pt-2 border-t border-slate-100">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 px-2 text-xs text-slate-700 hover:bg-slate-100"
                      onClick={() => abrirImpressaoDocumento(doc, formatacaoDocs, false)}
                    >
                      <Printer size={13} className="mr-1" /> Imprimir / PDF
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 px-2 text-xs text-blue-600 hover:bg-blue-50"
                      onClick={() => {
                        setEditingAtividadeDoc(doc);
                        setIsAtividadeBuilderOpen(true);
                      }}
                    >
                      <FileEdit size={13} className="mr-1" /> Editar
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 text-slate-400 hover:text-slate-700"
                      onClick={() => handleDuplicateAtividadeForm(doc)}
                      title="Duplicar"
                    >
                      <Copy size={13} />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 text-slate-400 hover:text-rose-600"
                      onClick={() => handleDeleteAtividadeForm(doc.id)}
                      title="Excluir"
                    >
                      <Trash2 size={13} />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </div>
      )}

      {/* Modal de Criação / Edição de Plano de Aula */}
      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <CalendarDays className="text-purple-600" size={20} />
              {editingPlan ? 'Editar Plano de Aula' : 'Novo Plano de Aula'}
            </DialogTitle>
            <DialogDescription>
              Cadastre o planejamento da aula com objetivos de aprendizagem BNCC, metodologia e recursos didáticos.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSavePlan} className="space-y-3.5 py-2">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Turma *</Label>
                <Select value={formTurmaNome} onValueChange={handleChangeFormTurma}>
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
                <Label className="text-xs font-semibold">Disciplina *</Label>
                <Select value={formDisciplinaNome} onValueChange={setFormDisciplinaNome}>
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
                <Label className="text-xs font-semibold">Ciclo Letivo</Label>
                <Select value={formCicloId} onValueChange={setFormCicloId}>
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ciclosDisponiveis.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.nomePublico}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Data Prevista</Label>
                <Input
                  type="date"
                  value={formDataPrevista}
                  onChange={(e) => setFormDataPrevista(e.target.value)}
                  className="h-8 text-xs"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-semibold">
                  Horários da Turma *
                  {turmaSelecionadaForm?.turno && (
                    <span className="ml-1 font-normal text-slate-400">({turmaSelecionadaForm.turno})</span>
                  )}
                </Label>
                <Select
                  value={formHorario}
                  onValueChange={(val) => {
                    setFormHorario(val);
                    const matchOpcao = opcoesHorarioAgrupadas
                      .flatMap((g) => g.opcoes)
                      .find((o) => o.value === val);
                    if (
                      matchOpcao?.materiaSugerida &&
                      materias.some((m) => m.nome === matchOpcao.materiaSugerida)
                    ) {
                      setFormDisciplinaNome(matchOpcao.materiaSugerida);
                    }
                  }}
                >
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue placeholder="Selecione um horário da turma" />
                  </SelectTrigger>
                  <SelectContent className="max-h-72">
                    {opcoesHorarioAgrupadas.map((grupo) => (
                      <SelectGroup key={grupo.grupo}>
                        <SelectLabel className="text-[11px] font-bold text-purple-700">
                          {grupo.grupo === 'Horários da Turma'
                            ? `Grade de ${formTurmaNome}`
                            : `${grupo.grupo} — ${formTurmaNome}`}
                        </SelectLabel>
                        {grupo.opcoes.map((op) => (
                          <SelectItem key={op.value} value={op.value} className="text-xs">
                            {op.label}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-semibold">Status do Plano</Label>
                <Select value={formStatus} onValueChange={(v: PlanejamentoAulaItem['status']) => setFormStatus(v)}>
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Planejada">Planejada</SelectItem>
                    <SelectItem value="Em Andamento">Em Andamento</SelectItem>
                    <SelectItem value="Executada">Executada</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-semibold">Título do Plano / Tema da Aula *</Label>
              <Input
                value={formTitulo}
                onChange={(e) => setFormTitulo(e.target.value)}
                placeholder="Ex: Frações Equivalentes no Cotidiano"
                required
                className="h-8 text-xs"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-semibold">Competências e Habilidades (BNCC)</Label>
              <Input
                value={formObjetivosBncc}
                onChange={(e) => setFormObjetivosBncc(e.target.value)}
                placeholder="Ex: EF05MA03 - Identificar e representar frações..."
                className="h-8 text-xs"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-semibold">Conteúdo e Desenvolvimento da Aula *</Label>
              <Textarea
                value={formConteudo}
                onChange={(e) => setFormConteudo(e.target.value)}
                placeholder="Descreva o passo a passo da aula, conceitos a serem trabalhados e atividades..."
                required
                className="h-20 text-xs resize-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Recursos e Materiais Necessários</Label>
                <Input
                  value={formMateriais}
                  onChange={(e) => setFormMateriais(e.target.value)}
                  placeholder="Ex: Cartolinas, tesoura, apostilas..."
                  className="h-8 text-xs"
                />
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <Label className="text-xs font-semibold">Tarefa de Casa / Fixação</Label>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setEditingAtividadeDoc(null);
                      setIsAtividadeBuilderOpen(true);
                    }}
                    className="h-6 px-2 text-[11px] border-emerald-300 text-emerald-700 hover:bg-emerald-50 gap-1"
                  >
                    <BookOpenCheck size={12} /> Criar Atividade
                  </Button>
                </div>
                <Input
                  value={formTarefaCasa}
                  onChange={(e) => setFormTarefaCasa(e.target.value)}
                  placeholder="Ex: Exercícios 1 ao 5 da pág. 42"
                  className="h-8 text-xs"
                />
              </div>
            </div>

            <DialogFooter className="pt-2 border-t">
              <Button type="button" variant="outline" onClick={() => setIsModalOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" className="bg-purple-600 hover:bg-purple-700 text-white">
                {editingPlan ? 'Salvar Alterações' : 'Criar Plano de Aula'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal de Solicitação de Revisão (Amarelo) */}
      <Dialog
        open={Boolean(revisaoModalPlan)}
        onOpenChange={(open) => {
          if (!open) {
            setRevisaoModalPlan(null);
            setRevisaoObsInput('');
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-amber-800">
              <AlertTriangle className="h-5 w-5 text-amber-500" />
              Solicitar Revisão do Plano
            </DialogTitle>
            <DialogDescription>
              O compromisso ficará destacado em <strong>amarelo</strong> para o professor com a orientação abaixo. Assim que o professor editar e salvar, voltará para <strong>roxo</strong> (aguardando nova revisão).
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2 py-2">
            <Label className="text-xs font-semibold">O que precisa ser revisado / ajustado?</Label>
            <Textarea
              value={revisaoObsInput}
              onChange={(e) => setRevisaoObsInput(e.target.value)}
              placeholder="Ex: Informar código BNCC e detalhar atividade prática..."
              className="min-h-[90px] text-xs"
            />
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setRevisaoModalPlan(null);
                setRevisaoObsInput('');
              }}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              className="bg-amber-500 hover:bg-amber-600 text-white"
              onClick={() => {
                if (revisaoModalPlan) {
                  handleRevisarPlano(revisaoModalPlan, 'precisa_revisao', revisaoObsInput);
                }
                setRevisaoModalPlan(null);
                setRevisaoObsInput('');
              }}
            >
              Marcar como Precisa de Revisão
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal Construtor de Atividades (estilo Google Forms) */}
      <AvaliacaoAtividadeBuilderModal
        open={isAtividadeBuilderOpen}
        onOpenChange={setIsAtividadeBuilderOpen}
        categoria="atividade"
        initialDoc={editingAtividadeDoc}
        defaultData={isModalOpen ? formDataPrevista : selectedDateIso}
        defaultTurma={
          isModalOpen
            ? formTurmaNome
            : selectedTurmaFilter !== 'todas'
            ? selectedTurmaFilter
            : turmas[0]?.nome
        }
        defaultDisciplina={isModalOpen ? formDisciplinaNome : materias[0]?.nome}
        defaultBimestre={
          isModalOpen
            ? ciclosDisponiveis.find((c) => c.id === formCicloId)?.nomePublico
            : undefined
        }
        onSave={handleSaveAtividadeForm}
      />
    </div>
  );
};
