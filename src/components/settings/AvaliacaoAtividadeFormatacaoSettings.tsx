import React, { useMemo, useState } from 'react';
import { useLocalStorage } from '@/hooks/useLocalStorage';
import {
  AvaliacaoAtividadeDocumento,
  CategoriaDocumentoPedagogico,
  DEFAULT_FORMATACAO_ATIVIDADE,
  DEFAULT_FORMATACAO_AVALIACAO_ATIVIDADE,
  FormatacaoAvaliacaoAtividadeConfig,
  STORAGE_KEY_FORMATACAO_ATIVIDADES,
  STORAGE_KEY_FORMATACAO_AVALIACOES,
} from '@/types/avaliacaoAtividade';
import { gerarHtmlImpressaoDocumento } from '@/utils/avaliacaoAtividadeFormatter';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { FileSpreadsheet, RotateCcw, Maximize2, Eye, CheckCircle2, Upload, Trash2, ClipboardCheck, BookOpenCheck } from 'lucide-react';
import { toast } from 'sonner';

const SAMPLE_DOC: AvaliacaoAtividadeDocumento = {
  id: 'preview-sample',
  categoria: 'avaliacao',
  titulo: 'AVALIAÇÃO GLOBAL III TRIMESTRE',
  paginaInteira: false,
  turma: '8º ano',
  disciplina: 'Geometria',
  bimestre: '3º Trimestre',
  dataAplicacao: new Date().toISOString().split('T')[0],
  questoes: [
    {
      id: 's1',
      tipo: 'multipla_escolha',
      enunciado: 'Considere oito tanques com total de **600 metros cúbicos** de água. Quantos litros há em cada tanque?',
      pontos: 0.4,
      opcoes: [
        { id: 'o1', texto: '70', correta: false },
        { id: 'o2', texto: '125', correta: false },
        { id: 'o3', texto: '75 000', correta: true },
        { id: 'o4', texto: '125 000', correta: false },
      ],
    },
    {
      id: 's2',
      tipo: 'multipla_escolha',
      enunciado: 'Calcule o valor de $\\frac{x^{2} + 1}{2}$ quando $x = 3$:',
      pontos: 0.4,
      opcoes: [
        { id: 'o5', texto: '4', correta: false },
        { id: 'o6', texto: '5', correta: true },
        { id: 'o7', texto: '6', correta: false },
        { id: 'o8', texto: '10', correta: false },
      ],
    },
    {
      id: 's3',
      tipo: 'paragrafo',
      enunciado: 'Determine o volume de tinta, em litros, de uma lata retangular de 24 cm × 24 cm × 40 cm.',
      pontos: 0.4,
      linhasResposta: 3,
    },
  ],
  criadoEm: '',
  atualizadoEm: '',
};

const SAMPLE_ATIVIDADE_DOC: AvaliacaoAtividadeDocumento = {
  ...SAMPLE_DOC,
  id: 'preview-sample-atividade',
  categoria: 'atividade',
  titulo: 'ATIVIDADE DE FIXAÇÃO — GEOMETRIA',
  questoes: [
    {
      id: 'a1',
      tipo: 'multipla_escolha',
      enunciado: 'Qual é o valor de $\\sqrt{16} + 2^{3}$?',
      pontos: 0,
      opcoes: [
        { id: 'ao1', texto: '10', correta: false },
        { id: 'ao2', texto: '12', correta: true },
        { id: 'ao3', texto: '14', correta: false },
        { id: 'ao4', texto: '16', correta: false },
      ],
    },
    {
      id: 'a2',
      tipo: 'paragrafo',
      enunciado: 'Explique com suas palavras a diferença entre **área** e **volume**.',
      pontos: 0,
      linhasResposta: 3,
    },
  ],
};

export const AvaliacaoAtividadeFormatacaoSettings: React.FC = () => {
  const [selectedTipo, setSelectedTipo] = useState<CategoriaDocumentoPedagogico>('avaliacao');
  const [configAvaliacao, setConfigAvaliacao] = useLocalStorage<FormatacaoAvaliacaoAtividadeConfig>(
    STORAGE_KEY_FORMATACAO_AVALIACOES,
    DEFAULT_FORMATACAO_AVALIACAO_ATIVIDADE
  );
  const [configAtividade, setConfigAtividade] = useLocalStorage<FormatacaoAvaliacaoAtividadeConfig>(
    STORAGE_KEY_FORMATACAO_ATIVIDADES,
    DEFAULT_FORMATACAO_ATIVIDADE
  );

  const config = selectedTipo === 'avaliacao' ? configAvaliacao : configAtividade;
  const setConfig = selectedTipo === 'avaliacao' ? setConfigAvaliacao : setConfigAtividade;

  const [previewPaginaInteira, setPreviewPaginaInteira] = useState(false);

  const updateConfig = (patch: Partial<FormatacaoAvaliacaoAtividadeConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
  };

  const updateCampoAluno = (
    campo: keyof FormatacaoAvaliacaoAtividadeConfig['camposAluno'],
    val: boolean
  ) => {
    setConfig((prev) => ({
      ...prev,
      camposAluno: {
        ...prev.camposAluno,
        [campo]: val,
      },
    }));
  };

  const handleUploadLogo = (file?: File | null) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast.error('Selecione uma imagem válida para a logo.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        updateConfig({ logoUrl: reader.result });
        toast.success('Logo da escola atualizada!');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleReset = () => {
    if (selectedTipo === 'avaliacao') {
      setConfigAvaliacao(DEFAULT_FORMATACAO_AVALIACAO_ATIVIDADE);
      toast.success('Template padrão de Avaliações restaurado.');
    } else {
      setConfigAtividade(DEFAULT_FORMATACAO_ATIVIDADE);
      toast.success('Template padrão de Atividades restaurado.');
    }
  };

  const baseSample = selectedTipo === 'avaliacao' ? SAMPLE_DOC : SAMPLE_ATIVIDADE_DOC;

  const previewHtml = useMemo(
    () =>
      gerarHtmlImpressaoDocumento(
        {
          ...baseSample,
          titulo: previewPaginaInteira ? 'Página Inteira' : baseSample.titulo,
          paginaInteira: previewPaginaInteira,
        },
        config
      ),
    [baseSample, config, previewPaginaInteira]
  );

  return (
    <div className="space-y-4">
      <div className="bg-white p-4 border rounded-xl shadow-sm flex flex-col gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-800 flex items-center gap-2">
              <FileSpreadsheet className="h-5 w-5 text-emerald-600" />
              Formatação de Avaliações e Atividades
            </h3>
            <p className="text-xs text-slate-500">
              Edite separadamente o modelo padrão das <strong>Avaliativas (Provas)</strong> e das <strong>Atividades</strong>.
            </p>
          </div>
          <Button variant="outline" size="sm" onClick={handleReset} className="text-xs gap-1.5 self-start sm:self-auto">
            <RotateCcw className="h-3.5 w-3.5" /> Restaurar Padrão ({selectedTipo === 'avaliacao' ? 'Avaliativas' : 'Atividades'})
          </Button>
        </div>

        {/* Seletor Separado: Avaliativas vs Atividades */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
          <Button
            type="button"
            size="sm"
            variant={selectedTipo === 'avaliacao' ? 'default' : 'outline'}
            onClick={() => setSelectedTipo('avaliacao')}
            className={`text-xs gap-1.5 ${
              selectedTipo === 'avaliacao'
                ? 'bg-purple-600 hover:bg-purple-700 text-white'
                : 'text-slate-700 hover:bg-purple-50 border-purple-200'
            }`}
          >
            <ClipboardCheck className="h-3.5 w-3.5" /> Editar Formatação de Avaliativas
          </Button>
          <Button
            type="button"
            size="sm"
            variant={selectedTipo === 'atividade' ? 'default' : 'outline'}
            onClick={() => setSelectedTipo('atividade')}
            className={`text-xs gap-1.5 ${
              selectedTipo === 'atividade'
                ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                : 'text-slate-700 hover:bg-emerald-50 border-emerald-200'
            }`}
          >
            <BookOpenCheck className="h-3.5 w-3.5" /> Editar Formatação de Atividades
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Coluna de Configurações */}
        <div className="xl:col-span-6 space-y-4">
          {/* 1. Cabeçalho Institucional */}
          <Card className="border-slate-200 shadow-xs">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-sm font-bold text-slate-800">Cabeçalho Institucional</CardTitle>
                  <CardDescription className="text-xs">
                    Caixa arredondada com logo à esquerda e campos do educando/turma/nota à direita.
                  </CardDescription>
                </div>
                <Switch
                  checked={config.mostrarCabecalho}
                  onCheckedChange={(v) => updateConfig({ mostrarCabecalho: v })}
                />
              </div>
            </CardHeader>
            {config.mostrarCabecalho && (
              <CardContent className="space-y-3 pt-0">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label className="text-xs">Nome da Escola</Label>
                    <Input
                      value={config.nomeEscola}
                      onChange={(e) => updateConfig({ nomeEscola: e.target.value })}
                      className="h-8 text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Educador(a) Padrão (opcional)</Label>
                    <Input
                      value={config.nomeEducadorPadrao || ''}
                      onChange={(e) => updateConfig({ nomeEducadorPadrao: e.target.value })}
                      placeholder="Deixe vazio para preencher à mão"
                      className="h-8 text-xs"
                    />
                  </div>
                </div>

                {/* Logo da Escola */}
                <div className="space-y-1.5">
                  <Label className="text-xs">Logo da Escola</Label>
                  <div className="flex items-center gap-2">
                    <label className="inline-flex items-center gap-1.5 px-2.5 h-8 rounded-md bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 text-xs font-medium cursor-pointer shrink-0">
                      <Upload className="h-3.5 w-3.5" /> Enviar Logo
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => handleUploadLogo(e.target.files?.[0])}
                      />
                    </label>
                    <Input
                      value={config.logoUrl?.startsWith('data:') ? '' : config.logoUrl || ''}
                      onChange={(e) => updateConfig({ logoUrl: e.target.value.trim() })}
                      placeholder="Ou cole a URL da logo..."
                      className="h-8 text-xs flex-1"
                    />
                    {config.logoUrl && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-rose-600"
                        onClick={() => updateConfig({ logoUrl: '' })}
                        title="Remover logo"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                </div>

                <div className="space-y-1.5 pt-1">
                  <Label className="text-xs text-slate-600">Campos do Cabeçalho</Label>
                  <div className="flex flex-wrap gap-3">
                    {(
                      [
                        ['nome', 'Educando(a)'],
                        ['turma', 'Turma'],
                        ['data', 'Data'],
                        ['professor', 'Educador(a)'],
                        ['nota', 'Peso e Nota'],
                      ] as const
                    ).map(([key, label]) => (
                      <label key={key} className="flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={config.camposAluno[key]}
                          onChange={(e) => updateCampoAluno(key, e.target.checked)}
                          className="rounded border-slate-300 text-emerald-600"
                        />
                        {label}
                      </label>
                    ))}
                  </div>
                </div>
              </CardContent>
            )}
          </Card>

          {/* 2. Orientações Metodológicas e Tabela de Respostas */}
          <Card className="border-slate-200 shadow-xs">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-sm font-bold text-slate-800">Orientações e Tabela de Respostas</CardTitle>
                  <CardDescription className="text-xs">
                    Quadro de instruções metodológicas e grade automática de gabarito do aluno.
                  </CardDescription>
                </div>
                <Switch
                  checked={config.mostrarOrientacoes}
                  onCheckedChange={(v) => updateConfig({ mostrarOrientacoes: v })}
                />
              </div>
            </CardHeader>
            <CardContent className="space-y-3 pt-0">
              {config.mostrarOrientacoes && (
                <>
                  <div className="space-y-1">
                    <Label className="text-xs">Título da Caixa de Orientações</Label>
                    <Input
                      value={config.tituloOrientacoes}
                      onChange={(e) => updateConfig({ tituloOrientacoes: e.target.value })}
                      className="h-8 text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Instruções (uma por linha)</Label>
                    <Textarea
                      value={config.orientacoesTexto}
                      onChange={(e) => updateConfig({ orientacoesTexto: e.target.value })}
                      className="text-xs min-h-[105px]"
                    />
                  </div>
                </>
              )}

              {selectedTipo === 'avaliacao' && (
                <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                  <div>
                    <Label className="text-xs font-semibold">Tabela de Respostas (Q.1, Q.2...)</Label>
                    <p className="text-[11px] text-slate-500">
                      Gerada automaticamente apenas em Avaliações com questões objetivas.
                    </p>
                  </div>
                  <Switch
                    checked={config.mostrarTabelaRespostas}
                    onCheckedChange={(v) => updateConfig({ mostrarTabelaRespostas: v })}
                  />
                </div>
              )}

              <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                <Label className="text-xs font-semibold">Alternativas em 2 colunas (a/c, b/d)</Label>
                <Switch
                  checked={config.alternativasEmDuasColunas}
                  onCheckedChange={(v) => updateConfig({ alternativasEmDuasColunas: v })}
                />
              </div>
            </CardContent>
          </Card>

          {/* 3. Borda, Cores e Tipografia */}
          <Card className="border-slate-200 shadow-xs">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-sm font-bold text-slate-800">Borda, Cores e Tipografia</CardTitle>
                <Switch
                  checked={config.mostrarBorda}
                  onCheckedChange={(v) => updateConfig({ mostrarBorda: v })}
                />
              </div>
            </CardHeader>
            <CardContent className="space-y-3 pt-0">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs">Cor Principal</Label>
                  <Input
                    type="color"
                    value={config.corBorda}
                    onChange={(e) => updateConfig({ corBorda: e.target.value })}
                    className="h-8 p-1 cursor-pointer"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Cor Secundária</Label>
                  <Input
                    type="color"
                    value={config.corSecundaria}
                    onChange={(e) => updateConfig({ corSecundaria: e.target.value })}
                    className="h-8 p-1 cursor-pointer"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Borda (px)</Label>
                  <Input
                    type="number"
                    min={1}
                    max={5}
                    value={config.espessuraBordaPx}
                    onChange={(e) =>
                      updateConfig({ espessuraBordaPx: Math.max(1, Math.min(5, Number(e.target.value) || 2)) })
                    }
                    className="h-8 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Margem (mm)</Label>
                  <Input
                    type="number"
                    min={6}
                    max={25}
                    value={config.margemMm}
                    onChange={(e) =>
                      updateConfig({ margemMm: Math.max(6, Math.min(25, Number(e.target.value) || 10)) })
                    }
                    className="h-8 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs">Fonte</Label>
                  <Select
                    value={config.fonte}
                    onValueChange={(v: FormatacaoAvaliacaoAtividadeConfig['fonte']) => updateConfig({ fonte: v })}
                  >
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Arial, sans-serif">Arial</SelectItem>
                      <SelectItem value='"Times New Roman", serif'>Times New Roman</SelectItem>
                      <SelectItem value="Georgia, serif">Georgia</SelectItem>
                      <SelectItem value="Verdana, sans-serif">Verdana</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <Label className="text-xs">Tamanho (px)</Label>
                  <Input
                    type="number"
                    min={10}
                    max={18}
                    value={config.tamanhoFontePx}
                    onChange={(e) =>
                      updateConfig({ tamanhoFontePx: Math.max(10, Math.min(18, Number(e.target.value) || 12)) })
                    }
                    className="h-8 text-xs"
                  />
                </div>

                <div className="space-y-1">
                  <Label className="text-xs">Colunas</Label>
                  <Select
                    value={String(config.colunas)}
                    onValueChange={(v) => updateConfig({ colunas: v === '2' ? 2 : 1 })}
                  >
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="1">1 Coluna</SelectItem>
                      <SelectItem value="2">2 Colunas</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <Label className="text-xs">Numeração Questões</Label>
                  <Select
                    value={config.numeracaoQuestoes}
                    onValueChange={(v: FormatacaoAvaliacaoAtividadeConfig['numeracaoQuestoes']) =>
                      updateConfig({ numeracaoQuestoes: v })
                    }
                  >
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Questão 01 -">Questão 01 -</SelectItem>
                      <SelectItem value="1.">1. / 2. / 3.</SelectItem>
                      <SelectItem value="1)">1) / 2) / 3)</SelectItem>
                      <SelectItem value="Questão 1:">Questão 1:</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <Label className="text-xs">Alternativas</Label>
                  <Select
                    value={config.numeracaoAlternativas}
                    onValueChange={(v: FormatacaoAvaliacaoAtividadeConfig['numeracaoAlternativas']) =>
                      updateConfig({ numeracaoAlternativas: v })
                    }
                  >
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="a)">a) b) c) d)</SelectItem>
                      <SelectItem value="A)">A) B) C) D)</SelectItem>
                      <SelectItem value="(A)">(A) (B) (C)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <Label className="text-xs">Estilo Borda</Label>
                  <Select
                    value={config.estiloBorda}
                    onValueChange={(v: FormatacaoAvaliacaoAtividadeConfig['estiloBorda']) =>
                      updateConfig({ estiloBorda: v })
                    }
                  >
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="solid">Sólida</SelectItem>
                      <SelectItem value="double">Dupla</SelectItem>
                      <SelectItem value="dashed">Tracejada</SelectItem>
                      <SelectItem value="none">Sem Borda</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="flex items-center gap-1.5 text-[11px] text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                Template salvo automaticamente para todas as avaliações e atividades.
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Coluna de Pré-visualização ao vivo */}
        <Card className="xl:col-span-6 border-slate-200 shadow-sm overflow-hidden xl:sticky xl:top-4">
          <CardHeader className="py-3 px-4 bg-slate-50 border-b border-slate-200">
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                <Eye className="h-4 w-4 text-emerald-600" /> Pré-visualização do Template A4
              </CardTitle>
              <Button
                type="button"
                size="sm"
                variant={previewPaginaInteira ? 'default' : 'outline'}
                className={`h-7 text-[11px] gap-1 ${
                  previewPaginaInteira ? 'bg-amber-600 hover:bg-amber-700 text-white' : ''
                }`}
                onClick={() => setPreviewPaginaInteira((v) => !v)}
              >
                <Maximize2 className="h-3 w-3" />
                {previewPaginaInteira ? 'Testando: Página Inteira' : 'Testar Página Inteira'}
              </Button>
            </div>
          </CardHeader>
          <CardContent className="p-3 bg-slate-200/70">
            <iframe
              title="Pré-visualização Formatação A4"
              srcDoc={previewHtml}
              className="w-full h-[640px] bg-white rounded border border-slate-300 shadow-sm"
            />
          </CardContent>
        </Card>
      </div>
    </div>
  );
};
