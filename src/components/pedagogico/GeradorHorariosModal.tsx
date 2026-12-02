import React, { useEffect, useMemo, useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Clock,
  Layers,
  Plus,
  Sparkles,
  Trash2,
  Users,
  Wand2,
} from 'lucide-react';
import {
  DIAS_SEMANA_PADRAO,
  INTERVALOS_PADRAO,
  Materia,
  TurmaPedagogica,
} from '@/types/pedagogico';
import { useLocalStorage } from '@/hooks/useLocalStorage';
import {
  AlocacaoDemandaTurma,
  ProfessorHorarioConfig,
  RelatorioGeracaoHorarios,
  STORAGE_KEY_DEMANDAS_HORARIO_TURMAS,
  STORAGE_KEY_PROFESSORES_HORARIO_CONFIG,
  TipoVinculoProfessor,
  gerarHorariosAutomatico,
  getIntervalosLetivos,
} from '@/utils/geradorHorariosTurmas';
import { getDisciplinasDaTurma } from '@/utils/disciplinasTurma';
import { toast } from 'sonner';

interface GeradorHorariosModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  turmas: TurmaPedagogica[];
  materias: Materia[];
  employees: any[];
  onApplyTurmas: (turmasAtualizadas: TurmaPedagogica[]) => void;
}

export const GeradorHorariosModal: React.FC<GeradorHorariosModalProps> = ({
  open,
  onOpenChange,
  turmas,
  materias,
  employees,
  onApplyTurmas,
}) => {
  const [activeStep, setActiveStep] = useState<'professores' | 'alocacao' | 'resultado'>('professores');

  const [professoresConfig, setProfessoresConfig] = useLocalStorage<ProfessorHorarioConfig[]>(
    STORAGE_KEY_PROFESSORES_HORARIO_CONFIG,
    []
  );
  const [demandas, setDemandas] = useLocalStorage<AlocacaoDemandaTurma[]>(
    STORAGE_KEY_DEMANDAS_HORARIO_TURMAS,
    []
  );

  const [selectedTurmaIds, setSelectedTurmaIds] = useState<string[]>([]);
  const [selectedProfEditId, setSelectedProfEditId] = useState<string>('');
  const [preservarExistentes, setPreservarExistentes] = useState(false);

  // Form para adicionar demanda rápida
  const [novaDemandaTurmaId, setNovaDemandaTurmaId] = useState('');
  const [novaDemandaMateriaId, setNovaDemandaMateriaId] = useState('');
  const [novaDemandaProfId, setNovaDemandaProfId] = useState('');
  const [novaDemandaAulas, setNovaDemandaAulas] = useState<number>(2);

  // Relatório / Prévia da geração
  const [relatorio, setRelatorio] = useState<RelatorioGeracaoHorarios | null>(null);
  const [previewTurmaId, setPreviewTurmaId] = useState<string>('');

  const turmasAtivas = useMemo(
    () => turmas.filter((t) => t.status !== 'Concluída'),
    [turmas]
  );

  // Todos os intervalos letivos das turmas ativas (sem recreio)
  const intervalosLetivosDisponiveis = useMemo(() => {
    const set = new Set<string>();
    turmasAtivas.forEach((t) => {
      const lista =
        t.gradeHoraria?.intervalos && t.gradeHoraria.intervalos.length > 0
          ? t.gradeHoraria.intervalos
          : INTERVALOS_PADRAO;
      getIntervalosLetivos(lista).forEach((i) => set.add(i));
    });
    if (set.size === 0) {
      getIntervalosLetivos(INTERVALOS_PADRAO).forEach((i) => set.add(i));
    }
    return Array.from(set);
  }, [turmasAtivas]);

  // Sincroniza lista de colaboradores cadastrados com professoresConfig
  useEffect(() => {
    if (!open) return;

    setSelectedTurmaIds((prev) =>
      prev.length > 0 ? prev.filter((id) => turmasAtivas.some((t) => t.id === id)) : turmasAtivas.map((t) => t.id)
    );
    if (!novaDemandaTurmaId && turmasAtivas[0]) {
      setNovaDemandaTurmaId(turmasAtivas[0].id);
    }
    if (!novaDemandaMateriaId && materias[0]) {
      setNovaDemandaMateriaId(materias[0].id);
    }

    if (employees.length > 0) {
      setProfessoresConfig((prev) => {
        const existingMap = new Map(prev.map((p) => [String(p.professorId), p]));
        let changed = false;
        const merged: ProfessorHorarioConfig[] = [...prev];

        employees.forEach((emp: any) => {
          const id = String(emp.id);
          if (!existingMap.has(id)) {
            const isHoristaEmp = emp.contract_type === 'horista';
            merged.push({
              professorId: id,
              professorNome: emp.name || 'Professor',
              tipoVinculo: isHoristaEmp ? 'horista' : 'regente',
              disponibilidade: {},
            });
            changed = true;
          }
        });

        return changed ? merged : prev;
      });
    }
  }, [open, employees, turmasAtivas, materias]);

  useEffect(() => {
    if (open && !selectedProfEditId && professoresConfig[0]) {
      setSelectedProfEditId(professoresConfig[0].professorId);
    }
    if (open && !novaDemandaProfId && professoresConfig[0]) {
      setNovaDemandaProfId(professoresConfig[0].professorId);
    }
  }, [open, professoresConfig, selectedProfEditId, novaDemandaProfId]);

  const profEditando = useMemo(
    () => professoresConfig.find((p) => p.professorId === selectedProfEditId) || null,
    [professoresConfig, selectedProfEditId]
  );

  const handleChangeTipoVinculo = (profId: string, tipo: TipoVinculoProfessor) => {
    setProfessoresConfig((prev) =>
      prev.map((p) => (p.professorId === profId ? { ...p, tipoVinculo: tipo } : p))
    );
  };

  const handleToggleSlotDisponibilidade = (profId: string, dia: string, intervalo: string) => {
    setProfessoresConfig((prev) =>
      prev.map((p) => {
        if (p.professorId !== profId) return p;
        const atualDia = p.disponibilidade[dia] || [];
        const existe = atualDia.includes(intervalo);
        const proximoDia = existe
          ? atualDia.filter((i) => i !== intervalo)
          : [...atualDia, intervalo];
        return {
          ...p,
          disponibilidade: {
            ...p.disponibilidade,
            [dia]: proximoDia,
          },
        };
      })
    );
  };

  const handleToggleDiaInteiro = (profId: string, dia: string) => {
    setProfessoresConfig((prev) =>
      prev.map((p) => {
        if (p.professorId !== profId) return p;
        const atualDia = p.disponibilidade[dia] || [];
        const todosMarcados =
          intervalosLetivosDisponiveis.length > 0 &&
          intervalosLetivosDisponiveis.every((i) => atualDia.includes(i));
        return {
          ...p,
          disponibilidade: {
            ...p.disponibilidade,
            [dia]: todosMarcados ? [] : [...intervalosLetivosDisponiveis],
          },
        };
      })
    );
  };

  const handleAddDemanda = () => {
    if (!novaDemandaTurmaId || !novaDemandaMateriaId || !novaDemandaProfId) {
      toast.error('Selecione turma, disciplina e professor.');
      return;
    }
    const nova: AlocacaoDemandaTurma = {
      id: `dem-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      turmaId: novaDemandaTurmaId,
      materiaId: novaDemandaMateriaId,
      professorId: novaDemandaProfId,
      aulasPorSemana: Math.max(1, Number(novaDemandaAulas) || 1),
      preferirAglutinadas: true,
    };
    setDemandas((prev) => [...prev, nova]);
    toast.success('Alocação adicionada!');
  };

  const handleAutoPreencherDemandas = () => {
    if (selectedTurmaIds.length === 0) {
      toast.error('Selecione ao menos uma turma.');
      return;
    }
    if (professoresConfig.length === 0) {
      toast.error('Cadastre colaboradores/professores em Equipe antes de gerar horários.');
      return;
    }

    const novas: AlocacaoDemandaTurma[] = [];
    const existingKeys = new Set(
      demandas.map((d) => `${d.turmaId}__${d.materiaId}`)
    );

    selectedTurmaIds.forEach((turmaId) => {
      const turma = turmasAtivas.find((t) => t.id === turmaId);
      if (!turma) return;
      const matsTurma = getDisciplinasDaTurma(turma, materias);

      matsTurma.forEach((mat) => {
        const key = `${turmaId}__${mat.id}`;
        if (existingKeys.has(key)) return;
        const profId =
          mat.professorPadraoId ||
          turma.professorRegenteId ||
          professoresConfig[0]?.professorId;
        if (!profId) return;

        novas.push({
          id: `dem-auto-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          turmaId,
          materiaId: mat.id,
          professorId: String(profId),
          aulasPorSemana: Math.max(1, mat.cargaHorariaSemanal || 2),
          preferirAglutinadas: true,
        });
        existingKeys.add(key);
      });
    });

    if (novas.length === 0) {
      toast.info('Todas as disciplinas das turmas selecionadas já possuem alocação.');
      return;
    }

    setDemandas((prev) => [...prev, ...novas]);
    toast.success(`${novas.length} alocação(ões) preenchida(s) automaticamente!`);
  };

  const handleExecutarGerador = () => {
    if (selectedTurmaIds.length === 0) {
      toast.error('Selecione pelo menos uma turma para gerar horários.');
      return;
    }
    const demandasAlvo = demandas.filter((d) => selectedTurmaIds.includes(d.turmaId));
    if (demandasAlvo.length === 0) {
      toast.error('Adicione pelo menos uma alocação de professor/disciplina no Passo 2.');
      return;
    }

    const res = gerarHorariosAutomatico({
      turmas,
      turmaIdsAlvo: selectedTurmaIds,
      materias,
      professoresConfig,
      demandas: demandasAlvo,
      preservarHorariosExistentes: preservarExistentes,
    });

    setRelatorio(res);
    setPreviewTurmaId(selectedTurmaIds[0] || '');
    setActiveStep('resultado');

    if (res.naoAlocadas.length === 0) {
      toast.success(
        `Grade gerada! ${res.totalAulasAlocadas} aula(s) alocada(s) com 0 janelas entre aulas.`
      );
    } else {
      toast.warning(
        `${res.totalAulasAlocadas}/${res.totalAulasSolicitadas} aula(s) alocada(s). Confira os avisos de disponibilidade.`
      );
    }
  };

  const previewTurma = useMemo(
    () =>
      relatorio?.turmasAtualizadas.find((t) => t.id === previewTurmaId) || null,
    [relatorio, previewTurmaId]
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-6xl max-h-[92vh] flex flex-col p-0 overflow-hidden">
        <DialogHeader className="px-6 pt-5 pb-3 border-b bg-slate-50/70">
          <DialogTitle className="flex items-center gap-2 text-lg">
            <Wand2 className="h-5 w-5 text-purple-600" />
            Gerador Inteligente de Horários das Turmas
          </DialogTitle>
          <DialogDescription>
            Defina se cada professor é <strong>Regente</strong> ou <strong>Horista</strong> (com dias e horários disponíveis), aloque nas turmas e gere a grade sem janelas entre aulas e com aulas aglutinadas.
          </DialogDescription>
        </DialogHeader>

        <Tabs
          value={activeStep}
          onValueChange={(v) => setActiveStep(v as 'professores' | 'alocacao' | 'resultado')}
          className="flex-1 flex flex-col overflow-hidden"
        >
          <div className="px-6 pt-3 pb-2 border-b bg-white">
            <TabsList className="grid grid-cols-3 w-full">
              <TabsTrigger value="professores" className="text-xs gap-1.5">
                <Users className="h-3.5 w-3.5" />
                1. Professores & Disponibilidade
              </TabsTrigger>
              <TabsTrigger value="alocacao" className="text-xs gap-1.5">
                <Layers className="h-3.5 w-3.5" />
                2. Alocação nas Turmas ({demandas.length})
              </TabsTrigger>
              <TabsTrigger value="resultado" className="text-xs gap-1.5">
                <Calendar className="h-3.5 w-3.5" />
                3. Prévia & Aplicar Grade
              </TabsTrigger>
            </TabsList>
          </div>

          {/* PASSO 1: PROFESSORES (REGENTE vs HORISTA + DISPONIBILIDADE) */}
          <TabsContent value="professores" className="flex-1 overflow-y-auto px-6 py-4 m-0 space-y-4">
            {professoresConfig.length === 0 ? (
              <div className="p-10 text-center border border-dashed rounded-xl text-slate-500 text-xs space-y-2">
                <Users className="h-8 w-8 mx-auto text-slate-300" />
                <p className="font-semibold text-slate-700">Nenhum colaborador/professor cadastrado ainda.</p>
                <p>Cadastre os professores em <strong>Usuários → Equipe</strong> (ou Administrativo) para configurar disponibilidade e gerar horários.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                {/* Lista de Professores */}
                <div className="lg:col-span-5 space-y-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-500 block">
                    Equipe Docente ({professoresConfig.length})
                  </span>
                  <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
                    {professoresConfig.map((prof) => {
                      const isSelected = prof.professorId === selectedProfEditId;
                      const totalHorarios = Object.values(prof.disponibilidade).reduce(
                        (acc, arr) => acc + arr.length,
                        0
                      );

                      return (
                        <div
                          key={prof.professorId}
                          onClick={() => setSelectedProfEditId(prof.professorId)}
                          className={`p-3 rounded-xl border cursor-pointer transition-all space-y-2 ${
                            isSelected
                              ? 'border-purple-500 bg-purple-50/50 shadow-xs'
                              : 'border-slate-200 bg-white hover:border-purple-300'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-semibold text-slate-800 truncate">
                              {prof.professorNome}
                            </span>
                            <Badge
                              variant="outline"
                              className={`text-[10px] shrink-0 ${
                                prof.tipoVinculo === 'horista'
                                  ? 'bg-amber-50 text-amber-800 border-amber-300'
                                  : 'bg-purple-50 text-purple-700 border-purple-300'
                              }`}
                            >
                              {prof.tipoVinculo === 'horista'
                                ? `Horista (${totalHorarios}h)`
                                : 'Regente (Integral)'}
                            </Badge>
                          </div>

                          <div className="flex items-center gap-1.5">
                            <Button
                              type="button"
                              size="sm"
                              variant={prof.tipoVinculo === 'regente' ? 'default' : 'outline'}
                              className={`h-6 px-2.5 text-[11px] flex-1 ${
                                prof.tipoVinculo === 'regente'
                                  ? 'bg-purple-600 hover:bg-purple-700 text-white'
                                  : ''
                              }`}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleChangeTipoVinculo(prof.professorId, 'regente');
                                setSelectedProfEditId(prof.professorId);
                              }}
                            >
                              Regente
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant={prof.tipoVinculo === 'horista' ? 'default' : 'outline'}
                              className={`h-6 px-2.5 text-[11px] flex-1 ${
                                prof.tipoVinculo === 'horista'
                                  ? 'bg-amber-500 hover:bg-amber-600 text-white'
                                  : ''
                              }`}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleChangeTipoVinculo(prof.professorId, 'horista');
                                setSelectedProfEditId(prof.professorId);
                              }}
                            >
                              Horista
                            </Button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Painel de Disponibilidade do Professor Selecionado */}
                <div className="lg:col-span-7 border rounded-xl p-4 bg-white space-y-3">
                  {!profEditando ? (
                    <p className="text-xs text-slate-400 text-center py-12">
                      Selecione um professor à esquerda para configurar seu vínculo e disponibilidade.
                    </p>
                  ) : profEditando.tipoVinculo === 'regente' ? (
                    <div className="py-10 text-center space-y-2">
                      <Badge className="bg-purple-100 text-purple-800 border-purple-300">
                        Professor Regente
                      </Badge>
                      <h4 className="text-sm font-bold text-slate-800">{profEditando.professorNome}</h4>
                      <p className="text-xs text-slate-500 max-w-md mx-auto">
                        Como <strong>Regente</strong>, este professor fica disponível em todos os horários letivos da turma (sem necessidade de marcar grade de disponibilidade). Para limitar dias e horários específicos, altere o vínculo para <strong>Horista</strong>.
                      </p>
                    </div>
                  ) : (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b">
                        <div>
                          <h4 className="text-sm font-bold text-slate-800 flex items-center gap-1.5">
                            <Clock className="h-4 w-4 text-amber-600" />
                            Disponibilidade de {profEditando.professorNome} (Horista)
                          </h4>
                          <p className="text-[11px] text-slate-500">
                            Marque os dias da semana e os horários exatos em que este professor pode lecionar.
                          </p>
                        </div>
                      </div>

                      <div className="overflow-x-auto">
                        <table className="w-full text-xs border-collapse">
                          <thead>
                            <tr className="bg-slate-50 border-b">
                              <th className="p-2 text-left font-semibold text-slate-600">Horário</th>
                              {DIAS_SEMANA_PADRAO.map((dia) => (
                                <th key={dia} className="p-2 text-center font-semibold text-slate-700">
                                  <div>{dia}</div>
                                  <button
                                    type="button"
                                    onClick={() => handleToggleDiaInteiro(profEditando.professorId, dia)}
                                    className="text-[10px] font-normal text-purple-600 hover:underline"
                                  >
                                    Dia todo
                                  </button>
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody className="divide-y">
                            {intervalosLetivosDisponiveis.map((intervalo) => (
                              <tr key={intervalo} className="hover:bg-slate-50/70">
                                <td className="p-2 font-mono text-[11px] font-semibold text-slate-700 whitespace-nowrap">
                                  {intervalo}
                                </td>
                                {DIAS_SEMANA_PADRAO.map((dia) => {
                                  const checked = (profEditando.disponibilidade[dia] || []).includes(intervalo);
                                  return (
                                    <td key={dia} className="p-2 text-center">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleToggleSlotDisponibilidade(
                                            profEditando.professorId,
                                            dia,
                                            intervalo
                                          )
                                        }
                                        className={`h-7 w-full rounded-md border text-[11px] font-semibold transition-all ${
                                          checked
                                            ? 'bg-emerald-600 text-white border-emerald-600 shadow-2xs'
                                            : 'bg-slate-50 text-slate-400 border-slate-200 hover:border-purple-300'
                                        }`}
                                      >
                                        {checked ? 'Pode' : '—'}
                                      </button>
                                    </td>
                                  );
                                })}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </>
                  )}
                </div>
              </div>
            )}
          </TabsContent>

          {/* PASSO 2: ALOCAÇÃO NAS TURMAS */}
          <TabsContent value="alocacao" className="flex-1 overflow-y-auto px-6 py-4 m-0 space-y-4">
            {/* Turmas Alvo */}
            <div className="p-3 rounded-xl border bg-slate-50/70 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-700">
                  Turmas incluídas na geração ({selectedTurmaIds.length}/{turmasAtivas.length})
                </span>
                <div className="flex items-center gap-2">
                  <label className="flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer">
                    <Checkbox
                      checked={preservarExistentes}
                      onCheckedChange={(c) => setPreservarExistentes(Boolean(c))}
                    />
                    Manter aulas já preenchidas
                  </label>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={handleAutoPreencherDemandas}
                    className="h-7 text-xs border-purple-300 text-purple-700 bg-white hover:bg-purple-50 gap-1"
                  >
                    <Sparkles className="h-3.5 w-3.5" /> Auto-preencher Disciplinas
                  </Button>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {turmasAtivas.map((t) => {
                  const selected = selectedTurmaIds.includes(t.id);
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() =>
                        setSelectedTurmaIds((prev) =>
                          selected ? prev.filter((id) => id !== t.id) : [...prev, t.id]
                        )
                      }
                      className={`px-2.5 py-1 rounded-lg border text-xs font-medium transition-colors ${
                        selected
                          ? 'bg-purple-600 text-white border-purple-600'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {t.nome}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Adicionar nova alocação */}
            <div className="p-3.5 rounded-xl border border-purple-200 bg-purple-50/40 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
              <div className="sm:col-span-3 space-y-1">
                <Label className="text-[11px] font-semibold">Turma</Label>
                <Select value={novaDemandaTurmaId} onValueChange={setNovaDemandaTurmaId}>
                  <SelectTrigger className="h-8 text-xs bg-white">
                    <SelectValue placeholder="Turma..." />
                  </SelectTrigger>
                  <SelectContent>
                    {turmasAtivas.map((t) => (
                      <SelectItem key={t.id} value={t.id}>
                        {t.nome}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="sm:col-span-3 space-y-1">
                <Label className="text-[11px] font-semibold">Disciplina</Label>
                <Select value={novaDemandaMateriaId} onValueChange={setNovaDemandaMateriaId}>
                  <SelectTrigger className="h-8 text-xs bg-white">
                    <SelectValue placeholder="Disciplina..." />
                  </SelectTrigger>
                  <SelectContent>
                    {materias.map((m) => (
                      <SelectItem key={m.id} value={m.id}>
                        {m.nome}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="sm:col-span-3 space-y-1">
                <Label className="text-[11px] font-semibold">Professor</Label>
                <Select value={novaDemandaProfId} onValueChange={setNovaDemandaProfId}>
                  <SelectTrigger className="h-8 text-xs bg-white">
                    <SelectValue placeholder="Professor..." />
                  </SelectTrigger>
                  <SelectContent>
                    {professoresConfig.map((p) => (
                      <SelectItem key={p.professorId} value={p.professorId}>
                        {p.professorNome} ({p.tipoVinculo === 'horista' ? 'Horista' : 'Regente'})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="sm:col-span-1 space-y-1">
                <Label className="text-[11px] font-semibold">Aulas</Label>
                <Input
                  type="number"
                  min={1}
                  max={25}
                  value={novaDemandaAulas}
                  onChange={(e) => setNovaDemandaAulas(Math.max(1, Number(e.target.value) || 1))}
                  className="h-8 text-xs bg-white"
                />
              </div>

              <div className="sm:col-span-2">
                <Button
                  type="button"
                  size="sm"
                  onClick={handleAddDemanda}
                  className="w-full h-8 text-xs bg-purple-600 hover:bg-purple-700 text-white gap-1"
                >
                  <Plus className="h-3.5 w-3.5" /> Alocar
                </Button>
              </div>
            </div>

            {/* Lista de alocações cadastradas */}
            <div className="space-y-1.5">
              {demandas.length === 0 ? (
                <div className="p-8 text-center border border-dashed rounded-xl text-xs text-slate-500">
                  Nenhuma alocação adicionada ainda. Use o formulário acima ou clique em <strong>Auto-preencher Disciplinas</strong>.
                </div>
              ) : (
                demandas.map((d) => {
                  const turma = turmas.find((t) => t.id === d.turmaId);
                  const mat = materias.find((m) => m.id === d.materiaId);
                  const prof = professoresConfig.find((p) => p.professorId === d.professorId);
                  return (
                    <div
                      key={d.id}
                      className="p-2.5 rounded-lg border bg-white flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="outline" className="bg-purple-50 text-purple-700 border-purple-200">
                          {turma?.nome || 'Turma'}
                        </Badge>
                        <span className="font-semibold text-slate-800">{mat?.nome || 'Disciplina'}</span>
                        <span className="text-slate-500">•</span>
                        <span className="text-slate-700">{prof?.professorNome || 'Professor'}</span>
                        <Badge
                          variant="secondary"
                          className={`text-[10px] ${
                            prof?.tipoVinculo === 'horista'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {prof?.tipoVinculo === 'horista' ? 'Horista' : 'Regente'}
                        </Badge>
                      </div>

                      <div className="flex items-center gap-2">
                        <div className="flex items-center gap-1">
                          <Input
                            type="number"
                            min={1}
                            max={25}
                            value={d.aulasPorSemana}
                            onChange={(e) =>
                              setDemandas((prev) =>
                                prev.map((item) =>
                                  item.id === d.id
                                    ? { ...item, aulasPorSemana: Math.max(1, Number(e.target.value) || 1) }
                                    : item
                                )
                              )
                            }
                            className="h-7 w-14 text-xs text-center"
                          />
                          <span className="text-[11px] text-slate-500">aulas/sem</span>
                        </div>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 text-rose-500 hover:bg-rose-50"
                          onClick={() => setDemandas((prev) => prev.filter((item) => item.id !== d.id))}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </TabsContent>

          {/* PASSO 3: RESULTADO E PRÉVIA */}
          <TabsContent value="resultado" className="flex-1 overflow-y-auto px-6 py-4 m-0 space-y-4">
            {!relatorio ? (
              <div className="p-10 text-center border border-dashed rounded-xl space-y-3">
                <Wand2 className="h-9 w-9 mx-auto text-purple-400" />
                <p className="text-sm font-semibold text-slate-700">Pronto para gerar os horários!</p>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  O algoritmo respeita a disponibilidade de cada horista, garante <strong>0 horários livres (janelas) entre aulas</strong> e aglutina aulas consecutivas sempre que possível.
                </p>
                <Button
                  type="button"
                  onClick={handleExecutarGerador}
                  className="bg-purple-600 hover:bg-purple-700 text-white gap-1.5"
                >
                  <Wand2 className="h-4 w-4" /> Gerar Horários Agora
                </Button>
              </div>
            ) : (
              <div className="space-y-4">
                {/* Resumo de métricas */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="p-3 rounded-xl border bg-slate-50">
                    <span className="text-[11px] text-slate-500 block">Aulas Alocadas</span>
                    <strong className="text-lg text-slate-900">
                      {relatorio.totalAulasAlocadas} / {relatorio.totalAulasSolicitadas}
                    </strong>
                  </div>
                  <div className="p-3 rounded-xl border bg-emerald-50 border-emerald-200">
                    <span className="text-[11px] text-emerald-700 block">Janelas entre Aulas</span>
                    <strong className="text-lg text-emerald-800">{relatorio.janelasDetectadas}</strong>
                  </div>
                  <div className="p-3 rounded-xl border bg-purple-50 border-purple-200">
                    <span className="text-[11px] text-purple-700 block">Aulas Aglutinadas</span>
                    <strong className="text-lg text-purple-800">{relatorio.blocosAglutinados} par(es)</strong>
                  </div>
                  <div className="p-3 rounded-xl border bg-amber-50 border-amber-200">
                    <span className="text-[11px] text-amber-800 block">Pendências</span>
                    <strong className="text-lg text-amber-900">{relatorio.naoAlocadas.length}</strong>
                  </div>
                </div>

                {/* Avisos de pendências (se houver) */}
                {relatorio.naoAlocadas.length > 0 && (
                  <div className="p-3 rounded-xl border border-amber-300 bg-amber-50/80 space-y-1.5">
                    <div className="text-xs font-bold text-amber-900 flex items-center gap-1.5">
                      <AlertTriangle className="h-4 w-4 text-amber-600" />
                      Algumas aulas não puderam ser alocadas sem violar disponibilidade ou janelas:
                    </div>
                    {relatorio.naoAlocadas.map((p, i) => (
                      <div key={i} className="text-xs text-amber-900">
                        • <strong>{p.turmaNome}</strong> — {p.materiaNome} ({p.professorNome}): faltaram{' '}
                        <strong>{p.faltantes}</strong> aula(s). <span className="text-amber-700">{p.motivo}</span>
                      </div>
                    ))}
                  </div>
                )}

                {/* Prévia da grade por turma */}
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Label className="text-xs font-bold text-slate-700">Prévia da Grade Gerada:</Label>
                    <Select value={previewTurmaId} onValueChange={setPreviewTurmaId}>
                      <SelectTrigger className="h-8 w-[220px] text-xs bg-white">
                        <SelectValue placeholder="Escolha a turma..." />
                      </SelectTrigger>
                      <SelectContent>
                        {selectedTurmaIds.map((id) => {
                          const t = relatorio.turmasAtualizadas.find((x) => x.id === id);
                          return t ? (
                            <SelectItem key={t.id} value={t.id}>
                              {t.nome}
                            </SelectItem>
                          ) : null;
                        })}
                      </SelectContent>
                    </Select>
                  </div>

                  {previewTurma && (
                    <div className="border rounded-xl overflow-x-auto bg-white">
                      <table className="w-full text-xs border-collapse">
                        <thead>
                          <tr className="bg-slate-50 border-b">
                            <th className="p-2 text-left font-semibold text-slate-600">Horário</th>
                            {(previewTurma.gradeHoraria?.dias || DIAS_SEMANA_PADRAO).map((dia) => (
                              <th key={dia} className="p-2 text-center font-semibold text-slate-700">
                                {dia}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y">
                          {(previewTurma.gradeHoraria?.intervalos || INTERVALOS_PADRAO).map((intervalo) => (
                            <tr key={intervalo}>
                              <td className="p-2 font-mono text-[11px] font-semibold text-slate-600 whitespace-nowrap">
                                {intervalo}
                              </td>
                              {(previewTurma.gradeHoraria?.dias || DIAS_SEMANA_PADRAO).map((dia) => {
                                const slot = previewTurma.gradeHoraria?.slots?.[`${dia}_${intervalo}`];
                                return (
                                  <td key={dia} className="p-1.5 text-center border-l">
                                    {slot?.materiaNome ? (
                                      <div
                                        className="p-1.5 rounded-md text-left border"
                                        style={{
                                          borderLeftWidth: 3,
                                          borderLeftColor: slot.materiaCor || '#8b5cf6',
                                          backgroundColor: '#faf5ff',
                                        }}
                                      >
                                        <div className="font-bold text-[11px] text-slate-800 truncate">
                                          {slot.materiaNome}
                                        </div>
                                        <div className="text-[10px] text-slate-500 truncate">
                                          {slot.professorNome}
                                        </div>
                                      </div>
                                    ) : (
                                      <span className="text-slate-300 text-[10px]">—</span>
                                    )}
                                  </td>
                                );
                              })}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            )}
          </TabsContent>
        </Tabs>

        <DialogFooter className="px-6 py-3.5 border-t bg-slate-50/70 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div className="text-[11px] text-slate-500">
            Regras ativas: <strong>Disponibilidade estrita (horistas)</strong> • <strong>0 janelas entre aulas</strong> • <strong>Aulas aglutinadas</strong>
          </div>
          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Fechar
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={handleExecutarGerador}
              className="border-purple-300 text-purple-700 hover:bg-purple-50 gap-1.5"
            >
              <Wand2 className="h-4 w-4" />
              {relatorio ? 'Regerar Horários' : 'Gerar Horários'}
            </Button>
            {relatorio && (
              <Button
                type="button"
                onClick={() => {
                  onApplyTurmas(relatorio.turmasAtualizadas);
                  toast.success('Horários aplicados às turmas com sucesso!');
                  onOpenChange(false);
                }}
                className="bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5"
              >
                <CheckCircle2 className="h-4 w-4" />
                Aplicar Horários às Turmas
              </Button>
            )}
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
