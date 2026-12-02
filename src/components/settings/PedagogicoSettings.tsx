import React, { useState } from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { TurmasPedagogicoTab } from '@/components/pedagogico/TurmasPedagogicoTab';
import { DocsEscolaresSettings } from '@/components/settings/DocsEscolaresSettings';
import { MateriasTab } from '@/components/pedagogico/MateriasTab';
import { CiclosMediasTab } from '@/components/pedagogico/CiclosMediasTab';
import { NotasTab } from '@/components/pedagogico/NotasTab';
import { DailyReportSettings } from '@/components/settings/DailyReportSettings';
import { CalendarioEscolarTab } from '@/components/pedagogico/CalendarioEscolarTab';
import { GoogleDriveSettings } from '@/components/settings/GoogleDriveSettings';
import { AvaliacaoAtividadeFormatacaoSettings } from '@/components/settings/AvaliacaoAtividadeFormatacaoSettings';
import { HorariosSegmentoSettings } from '@/components/settings/HorariosSegmentoSettings';
import { Layers, Calculator, GraduationCap, MessageCircle, Settings2, Users, FileText, CalendarDays, ClipboardList, Clock, HardDrive } from 'lucide-react';

interface PedagogicoSettingsProps {
  defaultTab?: 'turmas' | 'horarios-segmento' | 'docs-escolar' | 'avaliacoes-atividades' | 'materias' | 'ciclos-medias' | 'notas' | 'relatorio' | 'calendario';
}

export const PedagogicoSettings: React.FC<PedagogicoSettingsProps> = ({
  defaultTab = 'turmas',
}) => {
  const [activeSubTab, setActiveSubTab] = useState<string>(new URLSearchParams(window.location.search).get('sub') === 'drive' ? 'drive' : defaultTab);

  const tabTriggerClass =
    'justify-start gap-2 px-3 py-2 h-9 rounded-lg text-xs font-medium text-slate-600 transition-all hover:text-slate-900 hover:bg-white/70 data-[state=active]:bg-white data-[state=active]:text-purple-700 data-[state=active]:font-semibold data-[state=active]:shadow-xs data-[state=active]:ring-1 data-[state=active]:ring-purple-200';

  return (
    <div className="space-y-5">
      <div className="bg-white px-5 py-4 border border-slate-200/90 rounded-2xl shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="h-10 w-10 rounded-xl bg-purple-50 border border-purple-100 flex items-center justify-center shrink-0">
            <Settings2 className="text-purple-600" size={20} />
          </div>
          <div>
            <h2 className="text-lg font-bold tracking-tight text-slate-900">
              Configurações Pedagógicas
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Gerencie turmas, horários por segmento, disciplinas, avaliações, ciclos, calendário e integrações.
            </p>
          </div>
        </div>
      </div>

      <Tabs value={activeSubTab} onValueChange={setActiveSubTab} className="space-y-5">
        <TabsList className="h-auto w-full bg-slate-100/90 p-1.5 rounded-xl border border-slate-200/80 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-1">
          <TabsTrigger value="turmas" className={tabTriggerClass}>
            <Users className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Turmas & Horários</span>
          </TabsTrigger>

          <TabsTrigger value="horarios-segmento" className={tabTriggerClass}>
            <Clock className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Horários por Segmento</span>
          </TabsTrigger>

          <TabsTrigger value="materias" className={tabTriggerClass}>
            <Layers className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Disciplinas & Matérias</span>
          </TabsTrigger>

          <TabsTrigger value="avaliacoes-atividades" className={tabTriggerClass}>
            <ClipboardList className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Avaliações e Atividades</span>
          </TabsTrigger>

          <TabsTrigger value="calendario" className={tabTriggerClass}>
            <CalendarDays className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Calendário Escolar</span>
          </TabsTrigger>

          <TabsTrigger value="ciclos-medias" className={tabTriggerClass}>
            <Calculator className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Ciclos & Médias</span>
          </TabsTrigger>

          <TabsTrigger value="notas" className={tabTriggerClass}>
            <GraduationCap className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Notas & Boletins</span>
          </TabsTrigger>

          <TabsTrigger value="docs-escolar" className={tabTriggerClass}>
            <FileText className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Docs. Escolar</span>
          </TabsTrigger>

          <TabsTrigger value="relatorio" className={tabTriggerClass}>
            <MessageCircle className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Relatório WhatsApp</span>
          </TabsTrigger>

          <TabsTrigger value="drive" className={tabTriggerClass}>
            <HardDrive className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Google Drive</span>
          </TabsTrigger>
        </TabsList>

        {/* 1. Turmas & Horários */}
        <TabsContent value="drive" className="pt-2"><GoogleDriveSettings /></TabsContent>
        <TabsContent value="turmas" className="pt-2">
          <TurmasPedagogicoTab />
        </TabsContent>

        {/* 1.5 Horários Globais por Segmento */}
        <TabsContent value="horarios-segmento" className="pt-2">
          <HorariosSegmentoSettings />
        </TabsContent>

        {/* 2. Documentos Escolares (Editor estilo WordPress) */}
        <TabsContent value="docs-escolar" className="pt-2">
          <DocsEscolaresSettings />
        </TabsContent>

        {/* 2.5 Formatação de Avaliações e Atividades */}
        <TabsContent value="avaliacoes-atividades" className="pt-2">
          <AvaliacaoAtividadeFormatacaoSettings />
        </TabsContent>

        {/* 3. Disciplinas & Matérias */}
        <TabsContent value="materias" className="pt-2">
          <MateriasTab />
        </TabsContent>

        {/* 4. Ciclos & Médias */}
        <TabsContent value="ciclos-medias" className="pt-2">
          <CiclosMediasTab />
        </TabsContent>

        {/* 5. Notas & Boletins */}
        <TabsContent value="notas" className="pt-2">
          <NotasTab />
        </TabsContent>

        {/* 6. Relatório Diário WhatsApp */}
        <TabsContent value="relatorio" className="pt-2">
          <DailyReportSettings />
        </TabsContent>

        {/* 7. Calendário Escolar */}
        <TabsContent value="calendario" className="pt-2">
          <CalendarioEscolarTab />
        </TabsContent>
      </Tabs>
    </div>
  );
};

