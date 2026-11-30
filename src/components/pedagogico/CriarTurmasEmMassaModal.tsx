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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Layers, Plus, Sparkles, Trash2, CheckSquare, Square } from 'lucide-react';
import { TurmaPedagogica } from '@/types/pedagogico';
import {
  BULK_TURMA_LETRAS_OPCOES,
  BULK_TURMA_SETORES,
  BULK_TURMA_TURNOS,
  BulkTurmaDraft,
  applyBulkEditToSelected,
  countTurmasToCreate,
  createInitialBulkTurmasDraft,
  normalizeLetras,
  parseLetrasInput,
  toggleSegmentSelection,
} from '@/utils/bulkTurmas';

interface CriarTurmasEmMassaModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  anoLetivoDefault: string;
  pedagogicalOnly?: boolean;
  onConfirm: (drafts: BulkTurmaDraft[]) => void;
}

export const CriarTurmasEmMassaModal: React.FC<CriarTurmasEmMassaModalProps> = ({
  open,
  onOpenChange,
  anoLetivoDefault,
  pedagogicalOnly = false,
  onConfirm,
}) => {
  const anoInicial =
    anoLetivoDefault && anoLetivoDefault !== 'todos'
      ? anoLetivoDefault
      : String(new Date().getFullYear());

  const [drafts, setDrafts] = useState<BulkTurmaDraft[]>(() =>
    createInitialBulkTurmasDraft(anoInicial)
  );
  const [setorViewFilter, setSetorViewFilter] = useState<string>('todos');

  // Controles de edição em massa (aplicar a todas as selecionadas)
  const [bulkTurno, setBulkTurno] = useState<TurmaPedagogica['turno']>('Matutino');
  const [bulkLetrasText, setBulkLetrasText] = useState<string>('A');
  const [bulkMaxAlunos, setBulkMaxAlunos] = useState<string>('25');
  const [bulkValor, setBulkValor] = useState<string>('750');
  const [bulkAnoLetivo, setBulkAnoLetivo] = useState<string>(anoInicial);

  useEffect(() => {
    if (open) {
      setDrafts(createInitialBulkTurmasDraft(anoInicial));
      setBulkAnoLetivo(anoInicial);
      setSetorViewFilter('todos');
    }
  }, [open, anoInicial]);

  const visibleDrafts = useMemo(() => {
    if (setorViewFilter === 'todos') return drafts;
    return drafts.filter((d) => d.setor === setorViewFilter);
  }, [drafts, setorViewFilter]);

  const selectedSeriesCount = useMemo(
    () => drafts.filter((d) => d.selected && d.nomeBase.trim().length > 0).length,
    [drafts]
  );

  const totalTurmasCount = useMemo(() => countTurmasToCreate(drafts), [drafts]);

  const updateRow = (id: string, patch: Partial<BulkTurmaDraft>) => {
    setDrafts((prev) => prev.map((row) => (row.id === id ? { ...row, ...patch } : row)));
  };

  const toggleRowLetter = (row: BulkTurmaDraft, letra: string) => {
    const exists = row.letras.includes(letra);
    const next = exists
      ? row.letras.filter((l) => l !== letra)
      : [...row.letras, letra];
    updateRow(row.id, { letras: normalizeLetras(next) });
  };

  const handleAddCustomRow = () => {
    const targetSetor =
      setorViewFilter !== 'todos' ? setorViewFilter : 'Ensino Fundamental 1';
    const newRow: BulkTurmaDraft = {
      id: `bulk-custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      selected: true,
      setor: targetSetor,
      nomeBase: 'Nova Série',
      letras: ['A'],
      turno: bulkTurno,
      maxAlunos: Number(bulkMaxAlunos) || 25,
      valorMensalidade: Number(bulkValor) || 750,
      anoLetivo: bulkAnoLetivo || anoInicial,
      salaPrefixo: 'Sala',
      isCustom: true,
    };
    setDrafts((prev) => [...prev, newRow]);
  };

  const handleRemoveRow = (id: string) => {
    setDrafts((prev) => prev.filter((row) => row.id !== id));
  };

  const isSegmentFullySelected = (setor: string) => {
    const rows = drafts.filter((d) => d.setor === setor);
    return rows.length > 0 && rows.every((d) => d.selected);
  };

  const isSegmentPartiallySelected = (setor: string) => {
    const rows = drafts.filter((d) => d.setor === setor);
    const selected = rows.filter((d) => d.selected).length;
    return selected > 0 && selected < rows.length;
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-6xl max-h-[92vh] flex flex-col p-0 overflow-hidden">
        <DialogHeader className="px-6 pt-5 pb-3 border-b bg-slate-50/70">
          <DialogTitle className="flex items-center gap-2 text-lg">
            <Layers className="h-5 w-5 text-purple-600" />
            Criar Turmas em Massa
          </DialogTitle>
          <DialogDescription>
            Escolha quais séries sua escola oferece, personalize letras (A, B, C...), turno e capacidade — ou aplique edições em massa para todas as selecionadas de uma vez.
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
          {/* Seleção rápida por Segmento */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                1. Selecione os Segmentos da Escola
              </span>
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs gap-1"
                  onClick={() => setDrafts((prev) => toggleSegmentSelection(prev, 'todos', true))}
                >
                  <CheckSquare className="h-3.5 w-3.5 text-purple-600" />
                  Marcar Todas
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs gap-1"
                  onClick={() => setDrafts((prev) => toggleSegmentSelection(prev, 'todos', false))}
                >
                  <Square className="h-3.5 w-3.5 text-slate-400" />
                  Desmarcar Todas
                </Button>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {BULK_TURMA_SETORES.map((setor) => {
                const full = isSegmentFullySelected(setor);
                const partial = isSegmentPartiallySelected(setor);
                const countInSetor = drafts.filter((d) => d.setor === setor && d.selected).length;
                const totalInSetor = drafts.filter((d) => d.setor === setor).length;

                return (
                  <button
                    key={setor}
                    type="button"
                    onClick={() =>
                      setDrafts((prev) => toggleSegmentSelection(prev, setor, !full))
                    }
                    className={`px-3 py-1.5 rounded-lg border text-xs font-medium transition-all flex items-center gap-2 ${
                      full
                        ? 'bg-purple-600 text-white border-purple-600 shadow-xs'
                        : partial
                        ? 'bg-purple-50 text-purple-800 border-purple-300'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <span>{setor}</span>
                    <Badge
                      variant="secondary"
                      className={`h-5 px-1.5 text-[10px] ${
                        full ? 'bg-purple-500 text-white' : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {countInSetor}/{totalInSetor}
                    </Badge>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Barra de Edição em Massa */}
          <div className="p-3.5 rounded-xl border border-purple-200 bg-purple-50/40 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-purple-900">
                <Sparkles className="h-4 w-4 text-purple-600" />
                2. Edição em Massa (aplica a todas as séries marcadas{setorViewFilter !== 'todos' ? ` em ${setorViewFilter}` : ''})
              </div>
              <div className="flex items-center gap-2">
                <Select value={setorViewFilter} onValueChange={setSetorViewFilter}>
                  <SelectTrigger className="h-7 w-[190px] text-xs bg-white">
                    <SelectValue placeholder="Filtrar visualização" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="todos">Ver Todos os Segmentos</SelectItem>
                    {BULK_TURMA_SETORES.map((s) => (
                      <SelectItem key={s} value={s}>
                        {s}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={handleAddCustomRow}
                  className="h-7 text-xs bg-white border-purple-300 text-purple-700 hover:bg-purple-50 gap-1"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Adicionar Série
                </Button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 items-end">
              {/* Ano Letivo */}
              <div className="space-y-1">
                <Label className="text-[11px] text-slate-600">Ano Letivo</Label>
                <div className="flex gap-1">
                  <Input
                    value={bulkAnoLetivo}
                    onChange={(e) => setBulkAnoLetivo(e.target.value)}
                    className="h-8 text-xs bg-white"
                    placeholder="2026"
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    className="h-8 text-xs px-2.5 shrink-0"
                    onClick={() =>
                      setDrafts((prev) =>
                        applyBulkEditToSelected(prev, { anoLetivo: bulkAnoLetivo }, setorViewFilter)
                      )
                    }
                  >
                    Aplicar
                  </Button>
                </div>
              </div>

              {/* Turno */}
              <div className="space-y-1">
                <Label className="text-[11px] text-slate-600">Turno Padrão</Label>
                <div className="flex gap-1">
                  <Select
                    value={bulkTurno}
                    onValueChange={(v) => setBulkTurno(v as TurmaPedagogica['turno'])}
                  >
                    <SelectTrigger className="h-8 text-xs bg-white">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {BULK_TURMA_TURNOS.map((t) => (
                        <SelectItem key={t} value={t}>
                          {t}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    className="h-8 text-xs px-2.5 shrink-0"
                    onClick={() =>
                      setDrafts((prev) =>
                        applyBulkEditToSelected(prev, { turno: bulkTurno }, setorViewFilter)
                      )
                    }
                  >
                    Aplicar
                  </Button>
                </div>
              </div>

              {/* Letras */}
              <div className="space-y-1">
                <Label className="text-[11px] text-slate-600">Turmas / Letras (ex: A, B)</Label>
                <div className="flex gap-1">
                  <Input
                    value={bulkLetrasText}
                    onChange={(e) => setBulkLetrasText(e.target.value)}
                    className="h-8 text-xs bg-white uppercase"
                    placeholder="A, B"
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    className="h-8 text-xs px-2.5 shrink-0"
                    onClick={() =>
                      setDrafts((prev) =>
                        applyBulkEditToSelected(
                          prev,
                          { letras: parseLetrasInput(bulkLetrasText) },
                          setorViewFilter
                        )
                      )
                    }
                  >
                    Aplicar
                  </Button>
                </div>
              </div>

              {/* Capacidade */}
              <div className="space-y-1">
                <Label className="text-[11px] text-slate-600">Vagas / Capacidade</Label>
                <div className="flex gap-1">
                  <Input
                    type="number"
                    min={1}
                    value={bulkMaxAlunos}
                    onChange={(e) => setBulkMaxAlunos(e.target.value)}
                    className="h-8 text-xs bg-white"
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    className="h-8 text-xs px-2.5 shrink-0"
                    onClick={() =>
                      setDrafts((prev) =>
                        applyBulkEditToSelected(
                          prev,
                          { maxAlunos: Number(bulkMaxAlunos) || 25 },
                          setorViewFilter
                        )
                      )
                    }
                  >
                    Aplicar
                  </Button>
                </div>
              </div>

              {/* Mensalidade (apenas fora do modo pedagógico) */}
              {!pedagogicalOnly && (
                <div className="space-y-1">
                  <Label className="text-[11px] text-slate-600">Mensalidade (R$)</Label>
                  <div className="flex gap-1">
                    <Input
                      type="number"
                      min={0}
                      value={bulkValor}
                      onChange={(e) => setBulkValor(e.target.value)}
                      className="h-8 text-xs bg-white"
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      className="h-8 text-xs px-2.5 shrink-0"
                      onClick={() =>
                        setDrafts((prev) =>
                          applyBulkEditToSelected(
                            prev,
                            { valorMensalidade: Number(bulkValor) || 0 },
                            setorViewFilter
                          )
                        )
                      }
                    >
                      Aplicar
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Tabela editável de séries */}
          <div className="border rounded-xl overflow-hidden bg-white">
            <Table>
              <TableHeader className="bg-slate-50">
                <TableRow>
                  <TableHead className="w-10 text-center">Criar</TableHead>
                  <TableHead className="w-[180px]">Segmento</TableHead>
                  <TableHead className="min-w-[160px]">Série / Classe</TableHead>
                  <TableHead className="min-w-[200px]">Turmas (Letras)</TableHead>
                  <TableHead className="w-[130px]">Turno</TableHead>
                  <TableHead className="w-[90px]">Vagas</TableHead>
                  <TableHead className="w-[85px]">Ano</TableHead>
                  {!pedagogicalOnly && <TableHead className="w-[105px]">Valor (R$)</TableHead>}
                  <TableHead className="w-10" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {visibleDrafts.map((row) => (
                  <TableRow
                    key={row.id}
                    className={row.selected ? 'bg-white' : 'bg-slate-50/60 opacity-60'}
                  >
                    <TableCell className="text-center">
                      <Checkbox
                        checked={row.selected}
                        onCheckedChange={(checked) =>
                          updateRow(row.id, { selected: Boolean(checked) })
                        }
                      />
                    </TableCell>
                    <TableCell>
                      <Select
                        value={row.setor}
                        onValueChange={(v) => updateRow(row.id, { setor: v })}
                      >
                        <SelectTrigger className="h-8 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {BULK_TURMA_SETORES.map((s) => (
                            <SelectItem key={s} value={s}>
                              {s}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </TableCell>
                    <TableCell>
                      <Input
                        value={row.nomeBase}
                        onChange={(e) => updateRow(row.id, { nomeBase: e.target.value })}
                        className="h-8 text-xs font-medium"
                      />
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1 flex-wrap">
                        {BULK_TURMA_LETRAS_OPCOES.map((letra) => {
                          const active = row.letras.includes(letra);
                          return (
                            <button
                              key={letra}
                              type="button"
                              onClick={() => toggleRowLetter(row, letra)}
                              className={`h-6 w-6 rounded text-[11px] font-bold border transition-colors ${
                                active
                                  ? 'bg-purple-600 text-white border-purple-600'
                                  : 'bg-white text-slate-500 border-slate-200 hover:bg-slate-100'
                              }`}
                            >
                              {letra}
                            </button>
                          );
                        })}
                      </div>
                    </TableCell>
                    <TableCell>
                      <Select
                        value={row.turno}
                        onValueChange={(v) =>
                          updateRow(row.id, { turno: v as TurmaPedagogica['turno'] })
                        }
                      >
                        <SelectTrigger className="h-8 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {BULK_TURMA_TURNOS.map((t) => (
                            <SelectItem key={t} value={t}>
                              {t}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </TableCell>
                    <TableCell>
                      <Input
                        type="number"
                        min={1}
                        value={row.maxAlunos}
                        onChange={(e) =>
                          updateRow(row.id, { maxAlunos: Math.max(1, Number(e.target.value) || 1) })
                        }
                        className="h-8 text-xs"
                      />
                    </TableCell>
                    <TableCell>
                      <Input
                        value={row.anoLetivo}
                        onChange={(e) => updateRow(row.id, { anoLetivo: e.target.value })}
                        className="h-8 text-xs"
                      />
                    </TableCell>
                    {!pedagogicalOnly && (
                      <TableCell>
                        <Input
                          type="number"
                          min={0}
                          value={row.valorMensalidade}
                          onChange={(e) =>
                            updateRow(row.id, {
                              valorMensalidade: Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                          className="h-8 text-xs"
                        />
                      </TableCell>
                    )}
                    <TableCell className="text-right">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-slate-400 hover:text-red-600"
                        title="Remover linha"
                        onClick={() => handleRemoveRow(row.id)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </div>

        <DialogFooter className="px-6 py-4 border-t bg-slate-50/70 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="text-xs text-slate-600">
            <span className="font-semibold text-slate-800">{selectedSeriesCount}</span> série(s) selecionada(s) →{' '}
            <span className="font-bold text-purple-700">{totalTurmasCount} turma(s)</span> serão criadas
          </div>
          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button
              type="button"
              disabled={totalTurmasCount === 0}
              onClick={() => {
                onConfirm(drafts);
                onOpenChange(false);
              }}
              className="bg-purple-600 hover:bg-purple-700 text-white gap-1.5"
            >
              <Layers className="h-4 w-4" />
              Criar {totalTurmasCount} Turma{totalTurmasCount !== 1 ? 's' : ''} em Massa
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
