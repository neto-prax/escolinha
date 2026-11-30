import React, { useEffect, useMemo, useState } from 'react';
import { useLocalStorage } from '@/hooks/useLocalStorage';
import {
  DEFAULT_TURMAS_PEDAGOGICO,
  DIAS_SEMANA_PADRAO,
  INTERVALOS_PADRAO,
  TurmaPedagogica,
} from '@/types/pedagogico';
import {
  MapaPadroesHorarioSegmento,
  SEGMENTOS_DISPONIVEIS,
  STORAGE_KEY_HORARIOS_SEGMENTO,
  TurnoFiltroSegmento,
  addMinutesToTimeStr,
  aplicarHorariosGlobalmenteNoSegmento,
  contarSlotsPreenchidos,
  gerarIntervalosAutomaticos,
  getChavePadraoSegmento,
  replicarPadroesParaAnoSeguinte,
  resolverIntervalosPadraoParaTurma,
  verificarAlinhamentoTurma,
} from '@/utils/horariosSegmento';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  Clock,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  Wand2,
  CheckCircle2,
  AlertTriangle,
  Layers,
  Copy,
  Save,
  CalendarDays,
  Repeat,
} from 'lucide-react';
import { toast } from 'sonner';

const TURNOS_OPCOES: TurnoFiltroSegmento[] = ['Todos', 'Matutino', 'Vespertino', 'Noturno', 'Integral'];

export const HorariosSegmentoSettings: React.FC = () => {
  const [turmas, setTurmas] = useLocalStorage<TurmaPedagogica[]>(
    'escolinha_turmas_pedagogico_v1',
    DEFAULT_TURMAS_PEDAGOGICO
  );
  const [padroes, setPadroes] = useLocalStorage<MapaPadroesHorarioSegmento>(
    STORAGE_KEY_HORARIOS_SEGMENTO,
    {}
  );

  // Segmentos dinâmicos (padrão + eventuais setores customizados)
  const segmentosLista = useMemo(() => {
    const set = new Set<string>(SEGMENTOS_DISPONIVEIS);
    turmas.forEach((t) => {
      if (t.setor?.trim()) set.add(t.setor.trim());
    });
    return Array.from(set);
  }, [turmas]);

  const [storedAnoAtivo] = useLocalStorage<string>(
    'escolinha_ano_letivo_ativo',
    String(new Date().getFullYear())
  );

  // Anos letivos disponíveis (ano atual -1 até +3 + anos já existentes nas turmas/padrões)
  const anosDisponiveis = useMemo(() => {
    const baseYear = new Date().getFullYear();
    const set = new Set<string>([
      String(baseYear - 1),
      String(baseYear),
      String(baseYear + 1),
      String(baseYear + 2),
      String(baseYear + 3),
    ]);
    turmas.forEach((t) => {
      if (t.anoLetivo?.trim()) set.add(t.anoLetivo.trim());
    });
    Object.values(padroes).forEach((p) => {
      if (p.anoLetivo?.trim()) set.add(p.anoLetivo.trim());
    });
    return Array.from(set).sort();
  }, [turmas, padroes]);

  const [selectedAno, setSelectedAno] = useState<string>(() =>
    storedAnoAtivo && storedAnoAtivo !== 'todos' ? storedAnoAtivo : String(new Date().getFullYear())
  );
  const [selectedSetor, setSelectedSetor] = useState<string>(segmentosLista[0] || 'Educação Infantil');
  const [selectedTurno, setSelectedTurno] = useState<TurnoFiltroSegmento>('Matutino');

  // Lista editável de intervalos do padrão atual
  const [intervalosEdit, setIntervalosEdit] = useState<string[]>([...INTERVALOS_PADRAO]);
  const [editorMode, setEditorMode] = useState<'lista' | 'gerador'>('lista');

  // Gerador automático
  const [genInicio, setGenInicio] = useState('07:30');
  const [genDuracaoAula, setGenDuracaoAula] = useState(50);
  const [genQtdAulas, setGenQtdAulas] = useState(5);
  const [genTemRecreio, setGenTemRecreio] = useState(true);
  const [genRecreioAposAula, setGenRecreioAposAula] = useState(2);
  const [genDuracaoRecreio, setGenDuracaoRecreio] = useState(20);

  // Opção de copiar também a grade de matérias de uma turma modelo
  const [copiarGradeCompleta, setCopiarGradeCompleta] = useState(false);
  const [turmaModeloId, setTurmaModeloId] = useState<string>('');

  const turmasDoFiltro = useMemo(() => {
    return turmas.filter((t) => {
      const matchSetor = t.setor.trim().toLowerCase() === selectedSetor.trim().toLowerCase();
      const matchTurno = selectedTurno === 'Todos' || t.turno === selectedTurno;
      const matchAno = !selectedAno || t.anoLetivo === selectedAno;
      return matchSetor && matchTurno && matchAno;
    });
  }, [turmas, selectedSetor, selectedTurno, selectedAno]);

  // Carrega o padrão salvo para Ano + Segmento + Turno
  useEffect(() => {
    const chaveExata = getChavePadraoSegmento(selectedSetor, selectedTurno, selectedAno);
    const salvo = padroes[chaveExata];
    if (salvo && salvo.intervalos.length > 0) {
      setIntervalosEdit([...salvo.intervalos]);
    } else if (selectedTurno !== 'Todos') {
      setIntervalosEdit(resolverIntervalosPadraoParaTurma(selectedSetor, selectedTurno, padroes, selectedAno));
    } else {
      const primeiraComGrade = turmasDoFiltro.find((t) => (t.gradeHoraria?.intervalos?.length || 0) > 0);
      setIntervalosEdit(
        primeiraComGrade?.gradeHoraria?.intervalos?.length
          ? [...primeiraComGrade.gradeHoraria.intervalos]
          : [...INTERVALOS_PADRAO]
      );
    }
    setCopiarGradeCompleta(false);
    setTurmaModeloId('');
  }, [selectedSetor, selectedTurno, selectedAno]);

  const resumoAlinhamento = useMemo(() => {
    let noPadrao = 0;
    let divergentes = 0;
    turmasDoFiltro.forEach((t) => {
      if (verificarAlinhamentoTurma(t, intervalosEdit) === 'no_padrao') {
        noPadrao += 1;
      } else {
        divergentes += 1;
      }
    });
    return { noPadrao, divergentes };
  }, [turmasDoFiltro, intervalosEdit]);

  const handleUpdateIntervalo = (idx: number, val: string) => {
    setIntervalosEdit((prev) => prev.map((item, i) => (i === idx ? val : item)));
  };

  const handleMoveIntervalo = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= intervalosEdit.length) return;
    setIntervalosEdit((prev) => {
      const copy = [...prev];
      const [removed] = copy.splice(idx, 1);
      copy.splice(target, 0, removed);
      return copy;
    });
  };

  const handleRemoveIntervalo = (idx: number) => {
    if (intervalosEdit.length <= 1) {
      toast.error('Mantenha pelo menos 1 intervalo de horário.');
      return;
    }
    setIntervalosEdit((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleAddIntervalo = () => {
    let nextStart = '12:00';
    let nextEnd = '12:50';
    if (intervalosEdit.length > 0) {
      const last = intervalosEdit[intervalosEdit.length - 1];
      const parts = last.split('-');
      if (parts.length >= 2) {
        const lastEnd = parts[1].replace(/\(.*?\)/g, '').trim();
        nextStart = lastEnd;
        nextEnd = addMinutesToTimeStr(lastEnd, 50);
      }
    }
    setIntervalosEdit((prev) => [...prev, `${nextStart} - ${nextEnd}`]);
  };

  const handleGerarAutomatico = () => {
    const gerados = gerarIntervalosAutomaticos({
      inicio: genInicio,
      duracaoAula: genDuracaoAula,
      qtdAulas: genQtdAulas,
      temRecreio: genTemRecreio,
      recreioAposAula: genRecreioAposAula,
      duracaoRecreio: genDuracaoRecreio,
    });
    setIntervalosEdit(gerados);
    setEditorMode('lista');
    toast.success(`${gerados.length} horários gerados! Confira abaixo e clique em Aplicar Globalmente.`);
  };

  const handleAplicarGlobalmente = () => {
    const limpos = intervalosEdit.map((i) => i.trim()).filter(Boolean);
    if (limpos.length === 0) {
      toast.error('Informe pelo menos 1 horário válido.');
      return;
    }
    if (copiarGradeCompleta && !turmaModeloId) {
      toast.error('Selecione a turma modelo de onde deseja copiar as matérias.');
      return;
    }

    // 1. Salvar como padrão oficial do Ano Letivo + Segmento + Turno para futuras turmas
    const chave = getChavePadraoSegmento(selectedSetor, selectedTurno, selectedAno);
    setPadroes((prev) => ({
      ...prev,
      [chave]: {
        chave,
        anoLetivo: selectedAno,
        setor: selectedSetor,
        turno: selectedTurno,
        dias: [...DIAS_SEMANA_PADRAO],
        intervalos: limpos,
        atualizadoEm: new Date().toISOString(),
      },
    }));

    // 2. Aplicar globalmente às turmas existentes do ano/segmento/turno
    const { turmasAtualizadas, totalAfetadas } = aplicarHorariosGlobalmenteNoSegmento({
      turmas,
      setor: selectedSetor,
      turno: selectedTurno,
      anoLetivo: selectedAno,
      novosIntervalos: limpos,
      copiarGradeDeTurmaId: copiarGradeCompleta ? turmaModeloId : null,
    });

    setTurmas(turmasAtualizadas);
    toast.success(
      `Horários de ${selectedAno} aplicados a ${totalAfetadas} turma(s) de ${selectedSetor} (${selectedTurno}) e salvos como padrão!`
    );
  };

  const proximoAno = String((parseInt(selectedAno, 10) || new Date().getFullYear()) + 1);

  const handleRepetirParaAnoSeguinte = () => {
    const limpos = intervalosEdit.map((i) => i.trim()).filter(Boolean);
    const chaveAtual = getChavePadraoSegmento(selectedSetor, selectedTurno, selectedAno);

    // Garante que o padrão atualmente em edição também seja incluído na replicação
    const basePadroes: MapaPadroesHorarioSegmento = {
      ...padroes,
      ...(limpos.length > 0
        ? {
            [chaveAtual]: {
              chave: chaveAtual,
              anoLetivo: selectedAno,
              setor: selectedSetor,
              turno: selectedTurno,
              dias: [...DIAS_SEMANA_PADRAO],
              intervalos: limpos,
              atualizadoEm: new Date().toISOString(),
            },
          }
        : {}),
    };

    const { padroesAtualizados, totalReplicados } = replicarPadroesParaAnoSeguinte({
      padroes: basePadroes,
      anoOrigem: selectedAno,
      anoDestino: proximoAno,
    });

    setPadroes(padroesAtualizados);

    // Se já existirem turmas cadastradas no ano seguinte, atualiza seus horários também
    let turmasReplicadas = 0;
    const turmasProximoAno = turmas.map((t) => {
      if (t.anoLetivo !== proximoAno) return t;
      const novosInts = resolverIntervalosPadraoParaTurma(t.setor, t.turno, padroesAtualizados, proximoAno);
      turmasReplicadas += 1;
      return {
        ...t,
        gradeHoraria: {
          dias: t.gradeHoraria?.dias?.length ? t.gradeHoraria.dias : [...DIAS_SEMANA_PADRAO],
          intervalos: novosInts,
          slots: t.gradeHoraria?.slots || {},
        },
      };
    });
    if (turmasReplicadas > 0) {
      setTurmas(turmasProximoAno);
    }

    toast.success(
      `${totalReplicados} padrão(ões) de horário de ${selectedAno} replicado(s) para ${proximoAno}${
        turmasReplicadas > 0 ? ` (${turmasReplicadas} turma(s) atualizada(s))` : ''
      }!`
    );
  };

  return (
    <div className="space-y-5">
      {/* Cabeçalho e Filtros de Segmento + Turno */}
      <Card className="border-slate-200 shadow-xs">
        <CardHeader className="pb-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <CardTitle className="text-base font-bold text-slate-800 flex items-center gap-2">
                <Clock className="h-5 w-5 text-purple-600" />
                Horários Globais por Segmento & Conferência de Turmas
              </CardTitle>
              <CardDescription className="text-xs mt-0.5">
                Confira os horários atuais de todas as turmas de um segmento, ajuste globalmente e salve o padrão para novas turmas.
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleRepetirParaAnoSeguinte}
                className="h-8 text-xs border-purple-300 text-purple-700 hover:bg-purple-50 gap-1.5"
                title={`Copiar os padrões de horário de ${selectedAno} para ${proximoAno}`}
              >
                <Repeat className="h-3.5 w-3.5" /> Repetir para {proximoAno}
              </Button>
              <Badge className="bg-emerald-100 text-emerald-800 border-emerald-300">
                <CheckCircle2 className="h-3 w-3 mr-1" /> {resumoAlinhamento.noPadrao} no padrão
              </Badge>
              <Badge className="bg-amber-100 text-amber-800 border-amber-300">
                <AlertTriangle className="h-3 w-3 mr-1" /> {resumoAlinhamento.divergentes} divergente(s)
              </Badge>
            </div>
          </div>
        </CardHeader>
        <CardContent className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-0">
          <div className="space-y-1">
            <Label className="text-xs font-semibold flex items-center gap-1">
              <CalendarDays className="h-3.5 w-3.5 text-purple-600" /> Ano Letivo *
            </Label>
            <Select value={selectedAno} onValueChange={setSelectedAno}>
              <SelectTrigger className="h-9 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {anosDisponiveis.map((ano) => (
                  <SelectItem key={ano} value={ano} className="text-xs">
                    Ano Letivo {ano}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1">
            <Label className="text-xs font-semibold">Segmento *</Label>
            <Select value={selectedSetor} onValueChange={setSelectedSetor}>
              <SelectTrigger className="h-9 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {segmentosLista.map((seg) => (
                  <SelectItem key={seg} value={seg} className="text-xs">
                    {seg}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1">
            <Label className="text-xs font-semibold">Turno</Label>
            <Select value={selectedTurno} onValueChange={(v) => setSelectedTurno(v as TurnoFiltroSegmento)}>
              <SelectTrigger className="h-9 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {TURNOS_OPCOES.map((turno) => (
                  <SelectItem key={turno} value={turno} className="text-xs">
                    {turno === 'Todos' ? 'Todos os Turnos do Segmento' : turno}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Coluna Esquerda: Editor Global de Horários */}
        <Card className="xl:col-span-5 border-slate-200 shadow-sm">
          <CardHeader className="pb-3 border-b border-slate-100">
            <div className="flex items-center justify-between gap-2">
              <div>
                <CardTitle className="text-sm font-bold text-slate-800">
                  Padrão de Horários — {selectedSetor}
                </CardTitle>
                <CardDescription className="text-[11px]">
                  Turno: <strong>{selectedTurno}</strong> • {intervalosEdit.length} horário(s)
                </CardDescription>
              </div>
              <div className="flex bg-slate-100 p-0.5 rounded-lg border border-slate-200">
                <Button
                  type="button"
                  size="sm"
                  variant={editorMode === 'lista' ? 'default' : 'ghost'}
                  className={`h-7 text-[11px] px-2 ${
                    editorMode === 'lista' ? 'bg-white text-purple-700 shadow-xs hover:bg-white' : 'text-slate-600'
                  }`}
                  onClick={() => setEditorMode('lista')}
                >
                  Lista
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={editorMode === 'gerador' ? 'default' : 'ghost'}
                  className={`h-7 text-[11px] px-2 ${
                    editorMode === 'gerador' ? 'bg-white text-purple-700 shadow-xs hover:bg-white' : 'text-slate-600'
                  }`}
                  onClick={() => setEditorMode('gerador')}
                >
                  <Wand2 className="h-3 w-3 mr-1" /> Gerador
                </Button>
              </div>
            </div>
          </CardHeader>

          <CardContent className="p-4 space-y-4">
            {editorMode === 'lista' ? (
              <div className="space-y-2">
                {intervalosEdit.map((intervalo, idx) => (
                  <div key={idx} className="flex items-center gap-1.5">
                    <span className="text-[11px] font-mono text-slate-400 w-5 text-right">{idx + 1}.</span>
                    <Input
                      value={intervalo}
                      onChange={(e) => handleUpdateIntervalo(idx, e.target.value)}
                      placeholder="07:30 - 08:20"
                      className="h-8 text-xs font-mono flex-1"
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 text-slate-400 hover:text-slate-700"
                      onClick={() => handleMoveIntervalo(idx, -1)}
                      disabled={idx === 0}
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 text-slate-400 hover:text-slate-700"
                      onClick={() => handleMoveIntervalo(idx, 1)}
                      disabled={idx === intervalosEdit.length - 1}
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 text-slate-400 hover:text-rose-600"
                      onClick={() => handleRemoveIntervalo(idx)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                ))}

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="w-full h-8 text-xs border-dashed text-purple-700 border-purple-200 hover:bg-purple-50"
                  onClick={handleAddIntervalo}
                >
                  <Plus className="h-3.5 w-3.5 mr-1" /> Adicionar Horário
                </Button>
              </div>
            ) : (
              <div className="space-y-3 bg-slate-50 p-3 rounded-lg border border-slate-200">
                <div className="grid grid-cols-3 gap-2.5">
                  <div className="space-y-1">
                    <Label className="text-[11px]">Início</Label>
                    <Input
                      type="time"
                      value={genInicio}
                      onChange={(e) => setGenInicio(e.target.value)}
                      className="h-8 text-xs bg-white"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[11px]">Duração (min)</Label>
                    <Input
                      type="number"
                      min={15}
                      max={120}
                      value={genDuracaoAula}
                      onChange={(e) => setGenDuracaoAula(Number(e.target.value) || 50)}
                      className="h-8 text-xs bg-white"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[11px]">Qtd. Aulas</Label>
                    <Input
                      type="number"
                      min={1}
                      max={12}
                      value={genQtdAulas}
                      onChange={(e) => setGenQtdAulas(Number(e.target.value) || 5)}
                      className="h-8 text-xs bg-white"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between pt-1">
                  <Label className="text-xs">Incluir Recreio / Intervalo</Label>
                  <Switch checked={genTemRecreio} onCheckedChange={setGenTemRecreio} />
                </div>

                {genTemRecreio && (
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <Label className="text-[11px]">Após qual aula?</Label>
                      <Input
                        type="number"
                        min={1}
                        max={genQtdAulas}
                        value={genRecreioAposAula}
                        onChange={(e) => setGenRecreioAposAula(Number(e.target.value) || 2)}
                        className="h-8 text-xs bg-white"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[11px]">Duração Recreio (min)</Label>
                      <Input
                        type="number"
                        min={5}
                        max={60}
                        value={genDuracaoRecreio}
                        onChange={(e) => setGenDuracaoRecreio(Number(e.target.value) || 20)}
                        className="h-8 text-xs bg-white"
                      />
                    </div>
                  </div>
                )}

                <Button
                  type="button"
                  size="sm"
                  className="w-full bg-purple-600 hover:bg-purple-700 text-white text-xs"
                  onClick={handleGerarAutomatico}
                >
                  <Wand2 className="h-3.5 w-3.5 mr-1.5" /> Gerar Lista de Horários
                </Button>
              </div>
            )}

            {/* Opção de Copiar Grade Completa de Matérias */}
            <div className="p-3 rounded-lg border border-slate-200 bg-slate-50/70 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <Label className="text-xs font-semibold flex items-center gap-1.5">
                    <Copy className="h-3.5 w-3.5 text-purple-600" />
                    Copiar também matérias/grade completa
                  </Label>
                  <p className="text-[11px] text-slate-500">
                    Desligado: altera só os horários e preserva as matérias de cada turma.
                  </p>
                </div>
                <Switch checked={copiarGradeCompleta} onCheckedChange={setCopiarGradeCompleta} />
              </div>

              {copiarGradeCompleta && (
                <div className="space-y-1">
                  <Label className="text-[11px] text-slate-600">Turma Modelo (origem das matérias)</Label>
                  <Select value={turmaModeloId} onValueChange={setTurmaModeloId}>
                    <SelectTrigger className="h-8 text-xs bg-white">
                      <SelectValue placeholder="Selecione uma turma modelo..." />
                    </SelectTrigger>
                    <SelectContent>
                      {turmasDoFiltro.map((t) => (
                        <SelectItem key={t.id} value={t.id} className="text-xs">
                          {t.nome} ({t.turno}) — {contarSlotsPreenchidos(t)} aula(s) preenchida(s)
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
            </div>

            <Button
              type="button"
              onClick={handleAplicarGlobalmente}
              className="w-full bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold gap-2"
            >
              <Save className="h-4 w-4" />
              Aplicar a {turmasDoFiltro.length} Turma(s) & Salvar Padrão
            </Button>
          </CardContent>
        </Card>

        {/* Coluna Direita: Painel Comparativo de Conferência das Turmas */}
        <Card className="xl:col-span-7 border-slate-200 shadow-sm">
          <CardHeader className="pb-3 border-b border-slate-100">
            <CardTitle className="text-sm font-bold text-slate-800 flex items-center gap-2">
              <Layers className="h-4 w-4 text-purple-600" />
              Conferência das Turmas ({turmasDoFiltro.length})
            </CardTitle>
            <CardDescription className="text-xs">
              Compare os horários atuais de cada turma em <strong>{selectedSetor}</strong> ({selectedTurno}) com o padrão ao lado.
            </CardDescription>
          </CardHeader>

          <CardContent className="p-4 space-y-3 max-h-[600px] overflow-y-auto">
            {turmasDoFiltro.length === 0 ? (
              <div className="text-center py-10 text-xs text-slate-500 border border-dashed rounded-xl">
                Nenhuma turma encontrada em <strong>{selectedSetor}</strong> para o turno <strong>{selectedTurno}</strong>.
              </div>
            ) : (
              turmasDoFiltro.map((turma) => {
                const status = verificarAlinhamentoTurma(turma, intervalosEdit);
                const horariosTurma = turma.gradeHoraria?.intervalos || [];
                const aulasPreenchidas = contarSlotsPreenchidos(turma);

                return (
                  <div
                    key={turma.id}
                    className={`p-3 rounded-xl border transition-all space-y-2 ${
                      status === 'no_padrao'
                        ? 'bg-white border-emerald-200'
                        : 'bg-amber-50/30 border-amber-200'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-sm text-slate-800">{turma.nome}</span>
                        <Badge variant="outline" className="text-[10px]">
                          {turma.turno}
                        </Badge>
                        <span className="text-[11px] text-slate-500">
                          {aulasPreenchidas} aula(s) alocada(s)
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        {horariosTurma.length > 0 && status === 'divergente' && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-6 px-2 text-[10px] text-purple-700 hover:bg-purple-50"
                            onClick={() => {
                              setIntervalosEdit([...horariosTurma]);
                              toast.info(`Horários de "${turma.nome}" carregados no editor.`);
                            }}
                          >
                            Usar como base
                          </Button>
                        )}
                        <Badge
                          className={`text-[10px] font-semibold ${
                            status === 'no_padrao'
                              ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                              : 'bg-amber-100 text-amber-800 border-amber-300'
                          }`}
                        >
                          {status === 'no_padrao' ? 'No padrão' : 'Divergente'}
                        </Badge>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {horariosTurma.length === 0 ? (
                        <span className="text-[11px] text-slate-400 italic">
                          Sem grade personalizada (usando padrão genérico)
                        </span>
                      ) : (
                        horariosTurma.map((h, i) => {
                          const bate = intervalosEdit[i]?.trim() === h.trim();
                          return (
                            <span
                              key={i}
                              className={`text-[10px] font-mono px-2 py-0.5 rounded border ${
                                bate
                                  ? 'bg-slate-50 text-slate-700 border-slate-200'
                                  : 'bg-amber-100/80 text-amber-900 border-amber-300 font-semibold'
                              }`}
                            >
                              {h}
                            </span>
                          );
                        })
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
};
