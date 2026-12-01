import React, { useEffect, useMemo, useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { BookOpen, Check, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { Materia, TurmaPedagogica } from '@/types/pedagogico';
import {
  DISCIPLINA_PRESET_COLORS,
  createDisciplinaItem,
  toggleDisciplinaNaTurma,
} from '@/utils/disciplinasTurma';
import { toast } from 'sonner';

interface DisciplinasTurmaModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  turma?: TurmaPedagogica | null;
  materias: Materia[];
  employees: any[];
  onCreateMateria: (nova: Materia, vincularATurmaId?: string) => void;
  onUpdateMateria: (
    materiaId: string,
    payload: {
      nome: string;
      sigla: string;
      cor: string;
      cargaHorariaSemanal: number;
      professorPadraoId?: string;
      professorPadraoNome?: string;
      ementa?: string;
    }
  ) => void;
  onDeleteMateria: (materiaId: string) => void;
  onUpdateTurmaDisciplinas?: (turmaId: string, disciplinasIds: string[]) => void;
}

export const DisciplinasTurmaModal: React.FC<DisciplinasTurmaModalProps> = ({
  open,
  onOpenChange,
  turma,
  materias,
  employees,
  onCreateMateria,
  onUpdateMateria,
  onDeleteMateria,
  onUpdateTurmaDisciplinas,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);

  // Campos do formulário de criar/editar disciplina
  const [nome, setNome] = useState('');
  const [sigla, setSigla] = useState('');
  const [cor, setCor] = useState<string>(DISCIPLINA_PRESET_COLORS[0]);
  const [cargaHorariaSemanal, setCargaHorariaSemanal] = useState<number>(3);
  const [professorPadraoId, setProfessorPadraoId] = useState<string>('none');
  const [ementa, setEmenta] = useState('');

  // Seleção de disciplinas da turma ativa
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  useEffect(() => {
    if (open) {
      setSearchTerm('');
      setShowForm(false);
      setEditingId(null);
      if (turma) {
        setSelectedIds(
          turma.disciplinasIds && turma.disciplinasIds.length > 0
            ? [...turma.disciplinasIds]
            : materias.map((m) => m.id)
        );
      }
    }
  }, [open, turma, materias]);

  const filteredMaterias = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return materias;
    return materias.filter(
      (m) =>
        m.nome.toLowerCase().includes(q) ||
        m.sigla.toLowerCase().includes(q) ||
        (m.professorPadraoNome || '').toLowerCase().includes(q)
    );
  }, [materias, searchTerm]);

  const openNewForm = () => {
    setEditingId(null);
    setNome('');
    setSigla('');
    setCor(DISCIPLINA_PRESET_COLORS[materias.length % DISCIPLINA_PRESET_COLORS.length]);
    setCargaHorariaSemanal(3);
    setProfessorPadraoId('none');
    setEmenta('');
    setShowForm(true);
  };

  const openEditForm = (m: Materia) => {
    setEditingId(m.id);
    setNome(m.nome);
    setSigla(m.sigla || '');
    setCor(m.cor || DISCIPLINA_PRESET_COLORS[0]);
    setCargaHorariaSemanal(m.cargaHorariaSemanal || 2);
    setProfessorPadraoId(m.professorPadraoId || 'none');
    setEmenta(m.ementa || '');
    setShowForm(true);
  };

  const handleSubmitForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nome.trim()) {
      toast.error('Informe o nome da disciplina.');
      return;
    }

    const profObj =
      professorPadraoId !== 'none'
        ? employees.find((emp) => String(emp.id) === String(professorPadraoId))
        : undefined;

    if (editingId) {
      onUpdateMateria(editingId, {
        nome: nome.trim(),
        sigla: sigla.trim().toUpperCase() || nome.trim().slice(0, 4).toUpperCase(),
        cor,
        cargaHorariaSemanal: Math.max(1, Number(cargaHorariaSemanal) || 1),
        professorPadraoId: profObj ? String(profObj.id) : undefined,
        professorPadraoNome: profObj?.name || undefined,
        ementa: ementa.trim(),
      });
      toast.success('Disciplina atualizada com sucesso!');
    } else {
      const nova = createDisciplinaItem({
        nome: nome.trim(),
        sigla,
        cor,
        cargaHorariaSemanal,
        professorPadraoId: profObj ? String(profObj.id) : undefined,
        professorPadraoNome: profObj?.name || undefined,
        ementa,
      });
      onCreateMateria(nova, turma?.id);
      if (turma) {
        setSelectedIds((prev) => Array.from(new Set([...prev, nova.id])));
      }
      toast.success(`Disciplina "${nova.nome}" criada com sucesso!`);
    }

    setShowForm(false);
    setEditingId(null);
  };

  const handleToggleForTurma = (materiaId: string) => {
    if (!turma) return;
    const next = toggleDisciplinaNaTurma(
      selectedIds,
      materiaId,
      materias.map((m) => m.id)
    );
    setSelectedIds(next);
    onUpdateTurmaDisciplinas?.(turma.id, next);
  };

  const handleSelectAllForTurma = () => {
    if (!turma) return;
    const all = materias.map((m) => m.id);
    setSelectedIds(all);
    onUpdateTurmaDisciplinas?.(turma.id, all);
  };

  const handleDelete = (m: Materia) => {
    if (window.confirm(`Deseja excluir a disciplina "${m.nome}" do catálogo da escola?`)) {
      onDeleteMateria(m.id);
      setSelectedIds((prev) => prev.filter((id) => id !== m.id));
      toast.success(`Disciplina "${m.nome}" excluída.`);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[90vh] flex flex-col p-0 overflow-hidden">
        <DialogHeader className="px-6 pt-5 pb-3 border-b bg-slate-50/70">
          <DialogTitle className="flex items-center gap-2 text-lg">
            <BookOpen className="h-5 w-5 text-purple-600" />
            {turma
              ? `Disciplinas da Turma: ${turma.nome}`
              : 'Criar e Editar Disciplinas das Turmas'}
          </DialogTitle>
          <DialogDescription>
            {turma
              ? 'Selecione quais disciplinas fazem parte desta turma e crie ou edite disciplinas diretamente.'
              : 'Crie novas disciplinas, edite nome, sigla, cor, carga horária semanal e professor padrão para usar nas turmas e horários.'}
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
          {/* Barra superior: busca + botão Nova Disciplina */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <Input
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Buscar disciplina por nome, sigla ou professor..."
                className="pl-9 h-8 text-xs"
              />
            </div>

            <div className="flex items-center gap-2">
              {turma && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={handleSelectAllForTurma}
                  className="h-8 text-xs"
                >
                  Marcar Todas ({materias.length})
                </Button>
              )}
              <Button
                type="button"
                size="sm"
                onClick={openNewForm}
                className="h-8 text-xs bg-purple-600 hover:bg-purple-700 text-white gap-1"
              >
                <Plus className="h-3.5 w-3.5" />
                Nova Disciplina
              </Button>
            </div>
          </div>

          {/* Formulário inline de Criar / Editar Disciplina */}
          {showForm && (
            <form
              onSubmit={handleSubmitForm}
              className="p-4 rounded-xl border border-purple-200 bg-purple-50/40 space-y-3"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-purple-900">
                  {editingId ? 'Editar Disciplina' : 'Nova Disciplina'}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-6 w-6 text-slate-500"
                  onClick={() => {
                    setShowForm(false);
                    setEditingId(null);
                  }}
                >
                  <X className="h-3.5 w-3.5" />
                </Button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-5 space-y-1">
                  <Label className="text-xs font-semibold">Nome da Disciplina *</Label>
                  <Input
                    value={nome}
                    onChange={(e) => setNome(e.target.value)}
                    placeholder="Ex: Matemática, Robótica, Redação..."
                    className="h-8 text-xs bg-white"
                    required
                  />
                </div>

                <div className="sm:col-span-2 space-y-1">
                  <Label className="text-xs font-semibold">Sigla</Label>
                  <Input
                    value={sigla}
                    onChange={(e) => setSigla(e.target.value.toUpperCase())}
                    placeholder="MAT"
                    maxLength={8}
                    className="h-8 text-xs bg-white uppercase"
                  />
                </div>

                <div className="sm:col-span-2 space-y-1">
                  <Label className="text-xs font-semibold">Aulas/Sem.</Label>
                  <Input
                    type="number"
                    min={1}
                    max={20}
                    value={cargaHorariaSemanal}
                    onChange={(e) => setCargaHorariaSemanal(Number(e.target.value) || 1)}
                    className="h-8 text-xs bg-white"
                  />
                </div>

                <div className="sm:col-span-3 space-y-1">
                  <Label className="text-xs font-semibold">Professor Padrão</Label>
                  <Select value={professorPadraoId} onValueChange={setProfessorPadraoId}>
                    <SelectTrigger className="h-8 text-xs bg-white">
                      <SelectValue placeholder="Opcional" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Sem professor fixo</SelectItem>
                      {employees.map((emp) => (
                        <SelectItem key={emp.id} value={String(emp.id)}>
                          {emp.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
                <div className="space-y-1">
                  <Label className="text-xs font-semibold">Cor de Identificação</Label>
                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                    {DISCIPLINA_PRESET_COLORS.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setCor(preset)}
                        className={`h-6 w-6 rounded-full border-2 flex items-center justify-center transition-transform ${
                          cor === preset ? 'border-slate-900 scale-110' : 'border-white'
                        }`}
                        style={{ backgroundColor: preset }}
                        title={preset}
                      >
                        {cor === preset && <Check className="h-3 w-3 text-white" />}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1">
                  <Label className="text-xs font-semibold">Ementa / Observações (Opcional)</Label>
                  <Textarea
                    value={ementa}
                    onChange={(e) => setEmenta(e.target.value)}
                    placeholder="Breve descrição do conteúdo da disciplina..."
                    className="min-h-[56px] text-xs bg-white resize-none"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 text-xs bg-white"
                  onClick={() => {
                    setShowForm(false);
                    setEditingId(null);
                  }}
                >
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  className="h-8 text-xs bg-purple-600 hover:bg-purple-700 text-white"
                >
                  {editingId ? 'Salvar Alterações' : 'Criar Disciplina'}
                </Button>
              </div>
            </form>
          )}

          {/* Lista de disciplinas */}
          <div className="space-y-2">
            {filteredMaterias.length === 0 ? (
              <div className="text-center py-10 border border-dashed rounded-xl text-slate-500 text-xs">
                Nenhuma disciplina encontrada. Clique em <strong>+ Nova Disciplina</strong> para cadastrar.
              </div>
            ) : (
              filteredMaterias.map((m) => {
                const isSelected = !turma || selectedIds.includes(m.id);
                return (
                  <div
                    key={m.id}
                    className={`p-3 rounded-xl border flex items-center justify-between gap-3 transition-colors ${
                      isSelected
                        ? 'bg-white border-slate-200 hover:border-purple-300'
                        : 'bg-slate-50/70 border-slate-200/70 opacity-65'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {turma && (
                        <Checkbox
                          checked={selectedIds.includes(m.id)}
                          onCheckedChange={() => handleToggleForTurma(m.id)}
                        />
                      )}
                      <span
                        className="h-3.5 w-3.5 rounded-full shrink-0"
                        style={{ backgroundColor: m.cor || '#3b82f6' }}
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-sm font-semibold text-slate-800 truncate">
                            {m.nome}
                          </span>
                          <Badge variant="outline" className="text-[10px] font-mono">
                            {m.sigla}
                          </Badge>
                          {m.cargaHorariaSemanal && (
                            <Badge variant="secondary" className="text-[10px]">
                              {m.cargaHorariaSemanal} aula(s)/sem
                            </Badge>
                          )}
                        </div>
                        {(m.professorPadraoNome || m.ementa) && (
                          <p className="text-[11px] text-slate-500 truncate mt-0.5">
                            {m.professorPadraoNome ? `Prof. ${m.professorPadraoNome}` : ''}
                            {m.professorPadraoNome && m.ementa ? ' • ' : ''}
                            {m.ementa || ''}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-7 px-2 text-xs text-blue-600 hover:bg-blue-50"
                        onClick={() => openEditForm(m)}
                      >
                        <Pencil className="h-3.5 w-3.5 mr-1" />
                        Editar
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-rose-600 hover:bg-rose-50"
                        title="Excluir disciplina"
                        onClick={() => handleDelete(m)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        <DialogFooter className="px-6 py-3.5 border-t bg-slate-50/70 flex items-center justify-between">
          <span className="text-xs text-slate-500">
            {turma
              ? `${selectedIds.length} de ${materias.length} disciplina(s) ativa(s) em ${turma.nome}`
              : `Total de ${materias.length} disciplina(s) cadastrada(s)`}
          </span>
          <Button type="button" onClick={() => onOpenChange(false)}>
            Concluir
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
