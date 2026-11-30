import React, { useEffect, useState } from 'react';
import { useLocalStorage } from '@/hooks/useLocalStorage';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import {
  ClipboardCheck,
  Calendar,
  FileText,
  Plus,
  Search,
  CheckCircle2,
  Clock,
  Trash2,
  MessageSquare,
  Sparkles,
  FileEdit,
  Printer,
  Copy,
  Maximize2,
} from 'lucide-react';
import { toast } from 'sonner';
import { formatDate } from '@/lib/utils';
import { usePagination } from '@/hooks/usePagination';
import { DataTablePagination } from '@/components/common/DataTablePagination';
import {
  TurmaPedagogica,
  Materia,
  ConfiguracaoAcademica,
  DEFAULT_TURMAS_PEDAGOGICO,
  DEFAULT_MATERIAS,
  DEFAULT_CONFIG_ACADEMICA,
} from '@/types/pedagogico';
import {
  AvaliacaoAtividadeDocumento,
  DEFAULT_FORMATACAO_AVALIACAO_ATIVIDADE,
  FormatacaoAvaliacaoAtividadeConfig,
  STORAGE_KEY_AVALIACOES_ATIVIDADES_DOCS,
  STORAGE_KEY_FORMATACAO_AVALIACOES,
} from '@/types/avaliacaoAtividade';
import {
  AvaliacaoAtividadeBuilderModal,
  abrirImpressaoDocumento,
} from '@/components/pedagogico/AvaliacaoAtividadeBuilderModal';
import { calcularPontuacaoTotal } from '@/utils/avaliacaoAtividadeFormatter';
import { filterRealAvaliacoes, filterRealPareceres } from '@/utils/purgeMockData';

export interface AvaliacaoItem {
  id: string;
  titulo: string;
  turma: string;
  disciplina: string;
  bimestre: string;
  tipo: 'Prova Escrita' | 'Trabalho em Grupo' | 'Seminário' | 'Avaliação Prática' | 'Diagnóstica';
  dataAplicacao: string;
  pesoMaximo: number;
  descricao?: string;
  status: 'Agendada' | 'Em Andamento' | 'Concluída';
}

export interface ParecerAvaliativo {
  id: string;
  alunoNome: string;
  turma: string;
  disciplina: string;
  bimestre: string;  
  nivelDesempenho: 'Abaixo do Esperado' | 'Em Desenvolvimento' | 'Adequado' | 'Excelente';
  parecerDescritivo: string;
  dataRegistro: string;
}

export const AvaliacoesTab: React.FC = () => {
  const [turmasPedagogico] = useLocalStorage<TurmaPedagogica[]>('escolinha_turmas_pedagogico_v1', DEFAULT_TURMAS_PEDAGOGICO);
  const [materias] = useLocalStorage<Materia[]>('escolinha_materias_v1', DEFAULT_MATERIAS);
  const [configAcademica] = useLocalStorage<ConfiguracaoAcademica>('escolinha_config_academica_v1', DEFAULT_CONFIG_ACADEMICA);

  const [avaliacoes, setAvaliacoes] = useLocalStorage<AvaliacaoItem[]>('escolinha_avaliacoes_v1', []);
  const [pareceres, setPareceres] = useLocalStorage<ParecerAvaliativo[]>('escolinha_pareceres_v1', []);

  useEffect(() => {
    const realAv = filterRealAvaliacoes(avaliacoes);
    if (realAv.length !== avaliacoes.length) setAvaliacoes(realAv);
    const realPar = filterRealPareceres(pareceres);
    if (realPar.length !== pareceres.length) setPareceres(realPar);
  }, []);
  const [documentosForms, setDocumentosForms] = useLocalStorage<AvaliacaoAtividadeDocumento[]>(
    STORAGE_KEY_AVALIACOES_ATIVIDADES_DOCS,
    []
  );
  const [formatacaoDocs] = useLocalStorage<FormatacaoAvaliacaoAtividadeConfig>(
    STORAGE_KEY_FORMATACAO_AVALIACOES,
    DEFAULT_FORMATACAO_AVALIACAO_ATIVIDADE
  );

  const [activeSubTab, setActiveSubTab] = useState<'planejamento' | 'formularios' | 'pareceres'>('planejamento');
  const [isBuilderOpen, setIsBuilderOpen] = useState(false);
  const [editingDoc, setEditingDoc] = useState<AvaliacaoAtividadeDocumento | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedTurma, setSelectedTurma] = useState('todas');
  const [selectedBimestre, setSelectedBimestre] = useState('todos');

  const ciclosDisponiveis = configAcademica?.ciclos || DEFAULT_CONFIG_ACADEMICA.ciclos;
  const defaultTurmaNome = turmasPedagogico[0]?.nome || '1º Ano A';
  const defaultCicloNome = ciclosDisponiveis[0]?.nomePublico || '1º Bimestre';
  const defaultDisciplinaNome = materias[0]?.nome || 'Língua Portuguesa';

  // Modal State - Nova Avaliação
  const [isModalAvaliacaoOpen, setIsModalAvaliacaoOpen] = useState(false);
  const [novoTitulo, setNovoTitulo] = useState('');
  const [novaTurma, setNovaTurma] = useState(defaultTurmaNome);
  const [novoBimestre, setNovoBimestre] = useState(defaultCicloNome);
  const [novaDisciplina, setNovaDisciplina] = useState(defaultDisciplinaNome);
  const [novoTipo, setNovoTipo] = useState<AvaliacaoItem['tipo']>('Avaliação Prática');
  const [novaData, setNovaData] = useState(new Date().toISOString().split('T')[0]);
  const [novoPeso, setNovoPeso] = useState<number>(10);
  const [novaDescricao, setNovaDescricao] = useState('');

  // Modal State - Novo Parecer
  const [isModalParecerOpen, setIsModalParecerOpen] = useState(false);
  const [parecerAluno, setParecerAluno] = useState('');
  const [parecerTurma, setParecerTurma] = useState(defaultTurmaNome);
  const [parecerBimestre, setParecerBimestre] = useState(defaultCicloNome);
  const [parecerDisciplina, setParecerDisciplina] = useState(defaultDisciplinaNome);
  const [parecerNivel, setParecerNivel] = useState<ParecerAvaliativo['nivelDesempenho']>('Adequado');
  const [parecerTexto, setParecerTexto] = useState('');

  // Filtragem Avaliações
  const filteredAvaliacoes = avaliacoes.filter((item) => {
    const matchesSearch =
      item.titulo.toLowerCase().includes(searchTerm.toLowerCase()) ||
      item.disciplina.toLowerCase().includes(searchTerm.toLowerCase()) ||
      item.tipo.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesTurma = selectedTurma === 'todas' || item.turma === selectedTurma;
    const matchesBimestre = selectedBimestre === 'todos' || item.bimestre === selectedBimestre;
    return matchesSearch && matchesTurma && matchesBimestre;
  });

  // Filtragem Avaliações Criadas (Formulário Google Forms)
  const filteredAvaliacoesForms = documentosForms.filter((doc) => {
    if (doc.categoria !== 'avaliacao') return false;
    const matchesSearch =
      doc.titulo.toLowerCase().includes(searchTerm.toLowerCase()) ||
      doc.disciplina.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesTurma = selectedTurma === 'todas' || doc.turma === selectedTurma;
    const matchesBimestre = selectedBimestre === 'todos' || doc.bimestre === selectedBimestre;
    return matchesSearch && matchesTurma && matchesBimestre;
  });

  const handleSaveAvaliacaoForm = (doc: AvaliacaoAtividadeDocumento) => {
    setDocumentosForms((prev) => {
      const exists = prev.some((d) => d.id === doc.id);
      return exists ? prev.map((d) => (d.id === doc.id ? doc : d)) : [doc, ...prev];
    });
    toast.success(editingDoc ? 'Avaliação atualizada com sucesso!' : 'Avaliação criada com sucesso!');
    setActiveSubTab('formularios');
  };

  const handleDuplicateAvaliacaoForm = (doc: AvaliacaoAtividadeDocumento) => {
    const copia: AvaliacaoAtividadeDocumento = {
      ...doc,
      id: `doc-${Date.now()}`,
      titulo: `${doc.titulo} (Cópia)`,
      criadoEm: new Date().toISOString(),
      atualizadoEm: new Date().toISOString(),
    };
    setDocumentosForms((prev) => [copia, ...prev]);
    toast.success('Avaliação duplicada.');
  };

  const handleDeleteAvaliacaoForm = (id: string) => {
    setDocumentosForms((prev) => prev.filter((d) => d.id !== id));
    toast.success('Avaliação removida.');
  };

  // Filtragem Pareceres
  const filteredPareceres = pareceres.filter((item) => {
    const matchesSearch =
      item.alunoNome.toLowerCase().includes(searchTerm.toLowerCase()) ||
      item.disciplina.toLowerCase().includes(searchTerm.toLowerCase()) ||
      item.parecerDescritivo.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesTurma = selectedTurma === 'todas' || item.turma === selectedTurma;
    const matchesBimestre = selectedBimestre === 'todos' || item.bimestre === selectedBimestre;
    return matchesSearch && matchesTurma && matchesBimestre;
  });

  const paginationAvaliacoes = usePagination({
    items: filteredAvaliacoes,
    pageSize: 30,
  });

  const paginationPareceres = usePagination({
    items: filteredPareceres,
    pageSize: 30,
  });

  const handleCreateAvaliacao = (e: React.FormEvent) => {
    e.preventDefault();
    if (!novoTitulo.trim()) {
      toast.error('Informe o título da avaliação.');
      return;
    }

    const item: AvaliacaoItem = {
      id: crypto.randomUUID(),
      titulo: novoTitulo.trim(),
      turma: novaTurma,
      disciplina: novaDisciplina.trim() || 'Geral',
      bimestre: novoBimestre,
      tipo: novoTipo,
      dataAplicacao: novaData,
      pesoMaximo: Number(novoPeso) || 10,
      descricao: novaDescricao.trim() || undefined,
      status: 'Agendada',
    };

    setAvaliacoes([item, ...avaliacoes]);
    toast.success('Avaliação agendada com sucesso!');
    setIsModalAvaliacaoOpen(false);
    setNovoTitulo('');
    setNovaDescricao('');
  };

  const handleCreateParecer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!parecerAluno.trim()) {
      toast.error('Informe o nome do aluno.');
      return;
    }
    if (!parecerTexto.trim()) {
      toast.error('Escreva o parecer descritivo.');
      return;
    }

    const item: ParecerAvaliativo = {
      id: crypto.randomUUID(),
      alunoNome: parecerAluno.trim(),
      turma: parecerTurma,
      disciplina: parecerDisciplina.trim() || 'Geral',
      bimestre: parecerBimestre,
      nivelDesempenho: parecerNivel,
      parecerDescritivo: parecerTexto.trim(),
      dataRegistro: new Date().toISOString().split('T')[0],
    };

    setPareceres([item, ...pareceres]);
    toast.success('Parecer avaliativo registrado com sucesso!');
    setIsModalParecerOpen(false);
    setParecerAluno('');
    setParecerTexto('');
  };

  const handleDeleteAvaliacao = (id: string) => {
    setAvaliacoes(avaliacoes.filter((a) => a.id !== id));
    toast.success('Avaliação excluída com sucesso.');
  };

  const handleDeleteParecer = (id: string) => {
    setPareceres(pareceres.filter((p) => p.id !== id));
    toast.success('Parecer removido com sucesso.');
  };

  const toggleStatusAvaliacao = (id: string) => {
    setAvaliacoes(
      avaliacoes.map((a) => {
        if (a.id === id) {
          const nextStatus: AvaliacaoItem['status'] =
            a.status === 'Agendada'
              ? 'Em Andamento'
              : a.status === 'Em Andamento'
              ? 'Concluída'
              : 'Agendada';
          return { ...a, status: nextStatus };
        }
        return a;
      })
    );
  };

  const getStatusBadge = (status: AvaliacaoItem['status']) => {
    switch (status) {
      case 'Agendada':
        return (
          <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-200 gap-1">
            <Clock className="h-3 w-3" /> Agendada
          </Badge>
        );
      case 'Em Andamento':
        return (
          <Badge variant="outline" className="bg-amber-50 text-amber-700 border-amber-200 gap-1">
            <Clock className="h-3 w-3" /> Em Andamento
          </Badge>
        );
      case 'Concluída':
        return (
          <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-200 gap-1">
            <CheckCircle2 className="h-3 w-3" /> Concluída
          </Badge>
        );
    }
  };

  const getNivelBadge = (nivel: ParecerAvaliativo['nivelDesempenho']) => {
    switch (nivel) {
      case 'Excelente':
        return <Badge className="bg-purple-100 text-purple-800 border-purple-200">Excelente</Badge>;
      case 'Adequado':
        return <Badge className="bg-emerald-100 text-emerald-800 border-emerald-200">Adequado</Badge>;
      case 'Em Desenvolvimento':
        return <Badge className="bg-amber-100 text-amber-800 border-amber-200">Em Desenvolvimento</Badge>;
      case 'Abaixo do Esperado':
        return <Badge className="bg-red-100 text-red-800 border-red-200">Abaixo do Esperado</Badge>;
    }
  };

  const totalAgendadas = avaliacoes.filter((a) => a.status === 'Agendada').length;
  const totalConcluidas = avaliacoes.filter((a) => a.status === 'Concluída').length;

  return (
    <div className="space-y-6">
      {/* Metric Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="bg-white/60 backdrop-blur-sm border-slate-200 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
            <CardTitle className="text-sm font-medium text-slate-600">Total de Avaliações</CardTitle>
            <ClipboardCheck className="h-4 w-4 text-purple-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-slate-800">{avaliacoes.length}</div>
            <p className="text-xs text-slate-500 mt-1">
              {totalAgendadas} agendada(s) • {totalConcluidas} concluída(s)
            </p>
          </CardContent>
        </Card>

        <Card className="bg-white/60 backdrop-blur-sm border-slate-200 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
            <CardTitle className="text-sm font-medium text-slate-600">Pareceres Descritivos</CardTitle>
            <MessageSquare className="h-4 w-4 text-emerald-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-slate-800">{pareceres.length}</div>
            <p className="text-xs text-slate-500 mt-1">Registros de avaliações qualitativas</p>
          </CardContent>
        </Card>

        <Card className="bg-white/60 backdrop-blur-sm border-slate-200 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
            <CardTitle className="text-sm font-medium text-slate-600">Ações Rápidas</CardTitle>
            <Sparkles className="h-4 w-4 text-amber-500" />
          </CardHeader>
          <CardContent className="pt-2">
            <div className="flex flex-wrap gap-2">
              <Button
                onClick={() => {
                  setEditingDoc(null);
                  setIsBuilderOpen(true);
                }}
                size="sm"
                className="bg-purple-600 hover:bg-purple-700 text-white text-xs gap-1.5"
              >
                <FileEdit className="h-3.5 w-3.5" /> Criar Avaliação
              </Button>
              <Button
                onClick={() => setIsModalAvaliacaoOpen(true)}
                size="sm"
                variant="outline"
                className="text-xs gap-1.5 border-purple-200 text-purple-700 hover:bg-purple-50"
              >
                <Plus className="h-3.5 w-3.5" /> Agendar
              </Button>
              <Button
                onClick={() => setIsModalParecerOpen(true)}
                size="sm"
                variant="outline"
                className="text-xs gap-1.5 border-emerald-200 text-emerald-700 hover:bg-emerald-50"
              >
                <Plus className="h-3.5 w-3.5" /> Parecer
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Navegação entre Planejamento de Avaliações e Pareceres Descritivos */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 bg-white p-3.5 rounded-xl border border-slate-200 shadow-sm">
        <div className="flex bg-slate-100 p-1 rounded-lg w-full sm:w-auto">
          <button
            type="button"
            onClick={() => setActiveSubTab('planejamento')}
            className={`px-4 py-1.5 text-xs font-semibold rounded-md transition-all flex items-center gap-1.5 ${
              activeSubTab === 'planejamento'
                ? 'bg-white text-purple-700 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Calendar className="h-3.5 w-3.5" /> Quadro de Avaliações ({filteredAvaliacoes.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveSubTab('formularios')}
            className={`px-4 py-1.5 text-xs font-semibold rounded-md transition-all flex items-center gap-1.5 ${
              activeSubTab === 'formularios'
                ? 'bg-white text-purple-700 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <FileEdit className="h-3.5 w-3.5" /> Avaliações Criadas ({filteredAvaliacoesForms.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveSubTab('pareceres')}
            className={`px-4 py-1.5 text-xs font-semibold rounded-md transition-all flex items-center gap-1.5 ${
              activeSubTab === 'pareceres'
                ? 'bg-white text-purple-700 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <FileText className="h-3.5 w-3.5" /> Pareceres dos Alunos ({filteredPareceres.length})
          </button>
        </div>

        {/* Filtros */}
        <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
            <Input
              placeholder={activeSubTab === 'planejamento' ? 'Buscar avaliação...' : 'Buscar aluno ou parecer...'}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-8 text-xs h-9"
            />
          </div>

          <Select value={selectedTurma} onValueChange={setSelectedTurma}>
            <SelectTrigger className="w-[150px] text-xs h-9">
              <SelectValue placeholder="Turma" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="todas">Todas as Turmas</SelectItem>
              {turmasPedagogico.map((t) => (
                <SelectItem key={t.id} value={t.nome}>
                  {t.nome}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={selectedBimestre} onValueChange={setSelectedBimestre}>
            <SelectTrigger className="w-[140px] text-xs h-9">
              <SelectValue placeholder="Ciclo Letivo" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">Todos os Ciclos</SelectItem>
              {ciclosDisponiveis.map((c) => (
                <SelectItem key={c.id} value={c.nomePublico}>
                  {c.nomePublico}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Sub-tab 1: Quadro de Avaliações Planejadas */}
      {activeSubTab === 'planejamento' && (
        <div className="space-y-4">
          <Card className="bg-white border-slate-200 shadow-sm overflow-hidden">
          <Table>
            <TableHeader className="bg-slate-50">
              <TableRow>
                <TableHead className="font-semibold text-slate-700">Título da Avaliação</TableHead>
                <TableHead className="font-semibold text-slate-700">Turma / Bimestre</TableHead>
                <TableHead className="font-semibold text-slate-700">Disciplina</TableHead>
                <TableHead className="font-semibold text-slate-700">Tipo</TableHead>
                <TableHead className="text-center font-semibold text-slate-700">Data Prevista</TableHead>
                <TableHead className="text-center font-semibold text-slate-700">Pontuação Máx.</TableHead>
                <TableHead className="text-center font-semibold text-slate-700">Status</TableHead>
                <TableHead className="text-right font-semibold text-slate-700">Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredAvaliacoes.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="text-center py-10 text-slate-500 text-sm">
                    Nenhuma avaliação agendada com os filtros atuais.
                  </TableCell>
                </TableRow>
              ) : (
                paginationAvaliacoes.paginatedItems.map((av) => (
                  <TableRow key={av.id} className="hover:bg-slate-50/80 transition-colors">
                    <TableCell className="font-medium text-slate-800">
                      <div>{av.titulo}</div>
                      {av.descricao && (
                        <div className="text-xs text-slate-500 truncate max-w-sm mt-0.5" title={av.descricao}>
                          {av.descricao}
                        </div>
                      )}
                    </TableCell>
                    <TableCell>
                      <div className="text-xs font-semibold text-slate-700">{av.turma}</div>
                      <div className="text-xs text-slate-500">{av.bimestre}</div>
                    </TableCell>
                    <TableCell className="text-xs text-slate-700">{av.disciplina}</TableCell>
                    <TableCell>
                      <Badge variant="outline" className="text-xs font-normal">
                        {av.tipo}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-center text-xs font-mono text-slate-700">
                      {formatDate(av.dataAplicacao)}
                    </TableCell>
                    <TableCell className="text-center text-xs font-mono font-bold text-slate-800">
                      {av.pesoMaximo.toFixed(1)}
                    </TableCell>
                    <TableCell className="text-center">
                      <button
                        type="button"
                        onClick={() => toggleStatusAvaliacao(av.id)}
                        title="Clique para alterar status"
                        className="cursor-pointer transition-transform hover:scale-105"
                      >
                        {getStatusBadge(av.status)}
                      </button>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-slate-400 hover:text-red-600 hover:bg-red-50"
                        onClick={() => handleDeleteAvaliacao(av.id)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </Card>
        <DataTablePagination
          currentPage={paginationAvaliacoes.currentPage}
          totalPages={paginationAvaliacoes.totalPages}
          totalItems={paginationAvaliacoes.totalItems}
          pageSize={paginationAvaliacoes.pageSize}
          startIndex={paginationAvaliacoes.startIndex}
          endIndex={paginationAvaliacoes.endIndex}
          onPageChange={paginationAvaliacoes.goToPage}
          onPageSizeChange={paginationAvaliacoes.setPageSize}
          itemName="avaliações"
        />
      </div>
      )}

      {/* Sub-tab 1.5: Avaliações Criadas (Construtor estilo Google Forms) */}
      {activeSubTab === 'formularios' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredAvaliacoesForms.length === 0 ? (
            <div className="col-span-full text-center py-12 bg-white rounded-xl border border-dashed border-slate-200 text-slate-500">
              <FileEdit className="h-10 w-10 mx-auto text-slate-300 mb-2" />
              <p className="font-semibold text-sm">Nenhuma avaliação montada com questões ainda.</p>
              <p className="text-xs text-slate-400 mt-1">
                Clique em <strong>Criar Avaliação</strong> para montar uma prova com título e questões.
              </p>
              <Button
                size="sm"
                className="mt-3 bg-purple-600 hover:bg-purple-700 text-white text-xs"
                onClick={() => {
                  setEditingDoc(null);
                  setIsBuilderOpen(true);
                }}
              >
                <FileEdit className="h-3.5 w-3.5 mr-1.5" /> Criar Primeira Avaliação
              </Button>
            </div>
          ) : (
            filteredAvaliacoesForms.map((doc) => {
              const totalPts = calcularPontuacaoTotal(doc.questoes);
              return (
                <Card key={doc.id} className="border-slate-200 hover:border-purple-300 transition-all shadow-sm">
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
                              <Maximize2 className="h-2.5 w-2.5" /> Página Inteira
                            </Badge>
                          )}
                        </div>
                        <CardTitle className="text-base font-bold text-slate-800">{doc.titulo}</CardTitle>
                      </div>
                      {totalPts > 0 && (
                        <Badge variant="secondary" className="text-[10px] font-bold shrink-0">
                          {totalPts} pts
                        </Badge>
                      )}
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-2 pb-3 text-xs text-slate-600">
                    <div className="text-[11px] text-slate-500">
                      {doc.bimestre} • Data: {formatDate(doc.dataAplicacao)}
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
                        <Printer className="h-3.5 w-3.5 mr-1" /> Imprimir / PDF
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 px-2 text-xs text-blue-600 hover:bg-blue-50"
                        onClick={() => {
                          setEditingDoc(doc);
                          setIsBuilderOpen(true);
                        }}
                      >
                        <FileEdit className="h-3.5 w-3.5 mr-1" /> Editar
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-slate-400 hover:text-slate-700"
                        onClick={() => handleDuplicateAvaliacaoForm(doc)}
                        title="Duplicar"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-slate-400 hover:text-rose-600"
                        onClick={() => handleDeleteAvaliacaoForm(doc.id)}
                        title="Excluir"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              );
            })
          )}
        </div>
      )}

      {/* Sub-tab 2: Pareceres Descritivos dos Alunos */}
      {activeSubTab === 'pareceres' && (
        <div className="space-y-4">
          <Card className="bg-white border-slate-200 shadow-sm overflow-hidden">
          <Table>
            <TableHeader className="bg-slate-50">
              <TableRow>
                <TableHead className="font-semibold text-slate-700">Aluno</TableHead>
                <TableHead className="font-semibold text-slate-700">Turma / Bimestre</TableHead>
                <TableHead className="font-semibold text-slate-700">Disciplina</TableHead>
                <TableHead className="font-semibold text-slate-700">Desempenho</TableHead>
                <TableHead className="font-semibold text-slate-700">Parecer Pedagógico</TableHead>
                <TableHead className="text-center font-semibold text-slate-700">Data</TableHead>
                <TableHead className="text-right font-semibold text-slate-700">Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredPareceres.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center py-10 text-slate-500 text-sm">
                    Nenhum parecer avaliativo registrado com os filtros aplicados.
                  </TableCell>
                </TableRow>
              ) : (
                paginationPareceres.paginatedItems.map((p) => (
                  <TableRow key={p.id} className="hover:bg-slate-50/80 transition-colors">
                    <TableCell className="font-medium text-slate-800">{p.alunoNome}</TableCell>
                    <TableCell>
                      <div className="text-xs font-semibold text-slate-700">{p.turma}</div>
                      <div className="text-xs text-slate-500">{p.bimestre}</div>
                    </TableCell>
                    <TableCell className="text-xs text-slate-700">{p.disciplina}</TableCell>
                    <TableCell>{getNivelBadge(p.nivelDesempenho)}</TableCell>
                    <TableCell className="text-xs text-slate-600 max-w-md">
                      <p className="line-clamp-2" title={p.parecerDescritivo}>
                        {p.parecerDescritivo}
                      </p>
                    </TableCell>
                    <TableCell className="text-center text-xs font-mono text-slate-600">
                      {formatDate(p.dataRegistro)}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-slate-400 hover:text-red-600 hover:bg-red-50"
                        onClick={() => handleDeleteParecer(p.id)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </Card>
        <DataTablePagination
          currentPage={paginationPareceres.currentPage}
          totalPages={paginationPareceres.totalPages}
          totalItems={paginationPareceres.totalItems}
          pageSize={paginationPareceres.pageSize}
          startIndex={paginationPareceres.startIndex}
          endIndex={paginationPareceres.endIndex}
          onPageChange={paginationPareceres.goToPage}
          onPageSizeChange={paginationPareceres.setPageSize}
          itemName="pareceres"
        />
      </div>
      )}

      {/* Modal - Cadastrar Nova Avaliação */}
      <Dialog open={isModalAvaliacaoOpen} onOpenChange={setIsModalAvaliacaoOpen}>
        <DialogContent className="sm:max-w-[550px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-slate-800">
              <ClipboardCheck className="h-5 w-5 text-purple-600" /> Cadastrar Nova Avaliação
            </DialogTitle>
            <DialogDescription>
              Planeje e agende uma atividade avaliativa, prova, trabalho ou teste para a turma.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreateAvaliacao} className="space-y-4 py-2">
            <div>
              <label className="text-xs font-medium text-slate-700 block mb-1">Título da Avaliação *</label>
              <Input
                value={novoTitulo}
                onChange={(e) => setNovoTitulo(e.target.value)}
                placeholder="Ex: Prova Teórica 1, Trabalho Prático de Tática..."
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-medium text-slate-700 block mb-1">Turma</label>
                <Select value={novaTurma} onValueChange={setNovaTurma}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {turmasPedagogico.map((t) => (
                      <SelectItem key={t.id} value={t.nome}>
                        {t.nome}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <label className="text-xs font-medium text-slate-700 block mb-1">Ciclo Letivo</label>
                <Select value={novoBimestre} onValueChange={setNovoBimestre}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ciclosDisponiveis.map((c) => (
                      <SelectItem key={c.id} value={c.nomePublico}>
                        {c.nomePublico}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-medium text-slate-700 block mb-1">Disciplina / Matéria</label>
                <Select value={novaDisciplina} onValueChange={setNovaDisciplina}>
                  <SelectTrigger>
                    <SelectValue placeholder="Selecione a disciplina..." />
                  </SelectTrigger>
                  <SelectContent>
                    {materias.map((m) => (
                      <SelectItem key={m.id} value={m.nome}>
                        <div className="flex items-center gap-2">
                          <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: m.cor }} />
                          <span>{m.nome}</span>
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <label className="text-xs font-medium text-slate-700 block mb-1">Tipo de Avaliação</label>
                <Select
                  value={novoTipo}
                  onValueChange={(val) => setNovoTipo(val as AvaliacaoItem['tipo'])}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Prova Escrita">Prova Escrita</SelectItem>
                    <SelectItem value="Trabalho em Grupo">Trabalho em Grupo</SelectItem>
                    <SelectItem value="Seminário">Seminário</SelectItem>
                    <SelectItem value="Avaliação Prática">Avaliação Prática</SelectItem>
                    <SelectItem value="Diagnóstica">Diagnóstica</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-medium text-slate-700 block mb-1">Data da Aplicação</label>
                <Input
                  type="date"
                  value={novaData}
                  onChange={(e) => setNovaData(e.target.value)}
                  required
                />
              </div>

              <div>
                <label className="text-xs font-medium text-slate-700 block mb-1">Pontuação Máxima</label>
                <Input
                  type="number"
                  step="0.5"
                  min="1"
                  max="100"
                  value={novoPeso}
                  onChange={(e) => setNovoPeso(Number(e.target.value))}
                  required
                />
              </div>
            </div>

            <div>
              <label className="text-xs font-medium text-slate-700 block mb-1">Critérios / Descrição da Avaliação</label>
              <Textarea
                value={novaDescricao}
                onChange={(e) => setNovaDescricao(e.target.value)}
                placeholder="Detalhes sobre o conteúdo cobrado, critérios de correção, etc."
                className="text-xs h-20"
              />
            </div>

            <DialogFooter className="pt-3 border-t">
              <Button type="button" variant="outline" onClick={() => setIsModalAvaliacaoOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" className="bg-purple-600 hover:bg-purple-700 text-white">
                Agendar Avaliação
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal - Registrar Parecer Avaliativo */}
      <Dialog open={isModalParecerOpen} onOpenChange={setIsModalParecerOpen}>
        <DialogContent className="sm:max-w-[550px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-slate-800">
              <FileText className="h-5 w-5 text-emerald-600" /> Registrar Parecer Avaliativo do Aluno
            </DialogTitle>
            <DialogDescription>
              Registre observações descritivas sobre o desenvolvimento e desempenho do aluno.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreateParecer} className="space-y-4 py-2">
            <div>
              <label className="text-xs font-medium text-slate-700 block mb-1">Nome do Aluno *</label>
              <Input
                value={parecerAluno}
                onChange={(e) => setParecerAluno(e.target.value)}
                placeholder="Digite o nome completo do aluno"
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-medium text-slate-700 block mb-1">Turma</label>
                <Select value={parecerTurma} onValueChange={setParecerTurma}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {turmasPedagogico.map((t) => (
                      <SelectItem key={t.id} value={t.nome}>
                        {t.nome}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <label className="text-xs font-medium text-slate-700 block mb-1">Ciclo Letivo</label>
                <Select value={parecerBimestre} onValueChange={setParecerBimestre}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ciclosDisponiveis.map((c) => (
                      <SelectItem key={c.id} value={c.nomePublico}>
                        {c.nomePublico}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-medium text-slate-700 block mb-1">Disciplina / Área</label>
                <Select value={parecerDisciplina} onValueChange={setParecerDisciplina}>
                  <SelectTrigger>
                    <SelectValue placeholder="Selecione a disciplina..." />
                  </SelectTrigger>
                  <SelectContent>
                    {materias.map((m) => (
                      <SelectItem key={m.id} value={m.nome}>
                        <div className="flex items-center gap-2">
                          <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: m.cor }} />
                          <span>{m.nome}</span>
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <label className="text-xs font-medium text-slate-700 block mb-1">Nível de Desempenho</label>
                <Select
                  value={parecerNivel}
                  onValueChange={(val) => setParecerNivel(val as ParecerAvaliativo['nivelDesempenho'])}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Excelente">Excelente</SelectItem>
                    <SelectItem value="Adequado">Adequado</SelectItem>
                    <SelectItem value="Em Desenvolvimento">Em Desenvolvimento</SelectItem>
                    <SelectItem value="Abaixo do Esperado">Abaixo do Esperado</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div>
              <label className="text-xs font-medium text-slate-700 block mb-1">Parecer Descritivo / Observações Pedagógicas *</label>
              <Textarea
                value={parecerTexto}
                onChange={(e) => setParecerTexto(e.target.value)}
                placeholder="Descreva a evolução do aluno, pontos fortes e habilidades em desenvolvimento..."
                className="text-xs h-28"
                required
              />
            </div>

            <DialogFooter className="pt-3 border-t">
              <Button type="button" variant="outline" onClick={() => setIsModalParecerOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" className="bg-emerald-600 hover:bg-emerald-700 text-white">
                Salvar Parecer
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      {/* Modal Construtor de Avaliação (estilo Google Forms) */}
      <AvaliacaoAtividadeBuilderModal
        open={isBuilderOpen}
        onOpenChange={setIsBuilderOpen}
        categoria="avaliacao"
        initialDoc={editingDoc}
        defaultTurma={selectedTurma !== 'todas' ? selectedTurma : defaultTurmaNome}
        defaultDisciplina={defaultDisciplinaNome}
        defaultBimestre={selectedBimestre !== 'todos' ? selectedBimestre : defaultCicloNome}
        onSave={handleSaveAvaliacaoForm}
      />
    </div>
  );
};

