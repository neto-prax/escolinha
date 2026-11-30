import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Trash2, AlertTriangle, Users, Briefcase, DollarSign, MessageSquare, RotateCcw } from 'lucide-react';
import { toast } from 'sonner';
import { getSchoolId, getSchoolStorageKey, removeAllCloudState, listCloudStateKeys, saveCloudState } from '@/lib/cloudState';
import { supabase } from '@/integrations/supabase/client';
import { OPERATIONAL_DATA_KEYS, OPERATIONAL_OBJECT_KEYS, sanitizeDefaultSedes } from '@/utils/schoolReset';
import { Sede } from '@/types/sede';
import { useAuth } from '@/contexts/AuthContext';

const clearKeys = async (keys: string[]) => {
  const schoolId = await getSchoolId();
  if (!schoolId) {
    toast.error('Escola não identificada. Entre novamente antes de apagar os dados.');
    return;
  }
  keys.forEach((key) => localStorage.removeItem(getSchoolStorageKey(key, schoolId)));
  await removeAllCloudState(keys);
};

export const DangerZoneSettings = () => {
  const { school } = useAuth();

  const resolveActiveSchoolId = async () => school?.id ?? (await getSchoolId());

  const handleClearAlunos = async () => {
    if (confirm('Tem certeza que deseja apagar TODOS os alunos, matrículas e mensalidades geradas? Esta ação não pode ser desfeita.')) {
      await clearKeys(['escolinha_alunos', 'escolinha_mensalidades']);
      toast.success('Todos os alunos foram apagados com sucesso.');
      setTimeout(() => window.location.reload(), 1500);
    }
  };

  const handleClearColaboradores = async () => {
    if (confirm('Tem certeza que deseja apagar TODOS os colaboradores e seus históricos de ocorrências? Esta ação não pode ser desfeita.')) {
      await clearKeys(['escolinha_funcionarios', 'escolinha_colaboradores']);
      toast.success('Todos os colaboradores foram apagados com sucesso.');
      setTimeout(() => window.location.reload(), 1500);
    }
  };

  const handleClearFinanceiro = async () => {
    if (confirm('Tem certeza que deseja apagar TODOS os extratos financeiros, lançamentos, caixas e orçamentos? Esta ação não pode ser desfeita.')) {
      await clearKeys([
        'escolinha_lancamentos',
        'escolinha_lancamentos_v2',
        'escolinha_caixas',
        'escolinha_orcamentos',
        'escolinha_salarios',
        'escolinha_cartoes',
      ]);
      toast.success('Todos os dados financeiros foram apagados com sucesso.');
      setTimeout(() => window.location.reload(), 1500);
    }
  };

  const handleClearWhatsApp = async () => {
    if (confirm('Tem certeza que deseja apagar TODAS as conversas, mensagens e anexos do WhatsApp desta escola? O aparelho continuará conectado, mas o histórico será zerado.')) {
      const schoolId = await getSchoolId();
      if (!schoolId) {
        toast.error('Escola não identificada. Entre novamente antes de apagar os dados.');
        return;
      }
      try {
        const { data: convs } = await supabase
          .from('whatsapp_conversations')
          .select('id')
          .eq('school_id', schoolId);
        const convIds = (convs || []).map((c: any) => c.id);
        if (convIds.length > 0) {
          await (supabase.from('whatsapp_messages') as any).delete().in('conversation_id', convIds);
        }
        await (supabase.from('whatsapp_messages') as any).delete().eq('school_id', schoolId);
        await (supabase.from('whatsapp_conversations') as any).delete().eq('school_id', schoolId);

        localStorage.removeItem('purple_whatsapp_active_conv');
        localStorage.setItem(getSchoolStorageKey('wa_auto_sync_disabled', schoolId), 'true');

        toast.success('Conversas e mensagens do WhatsApp foram apagadas com sucesso.');
        setTimeout(() => window.location.reload(), 1500);
      } catch (err: any) {
        toast.error('Erro ao apagar conversas: ' + (err?.message || 'Falha'));
      }
    }
  };

  const handleClearOperationalKeepConfig = async () => {
    if (
      !confirm(
        'Deseja limpar todos os dados operacionais (Alunos, Turmas, Valores Recebidos/Financeiro, Planejamentos, Diário/Frequência, Avaliações, Notas e Estoque) mantendo o cadastro da escola, todas as configurações do sistema e o usuário SuperAdmin?'
      )
    ) {
      return;
    }

    const schoolId = await resolveActiveSchoolId();
    if (!schoolId) {
      toast.error('Escola não identificada. Entre novamente antes de limpar os dados.');
      return;
    }

    try {
      const now = String(Date.now());

      // 1. Grava arrays vazios [] em todas as chaves operacionais (local e nuvem) e remove legados sem prefixo
      for (const key of OPERATIONAL_DATA_KEYS) {
        const scoped = getSchoolStorageKey(key, schoolId);
        localStorage.setItem(scoped, JSON.stringify([]));
        localStorage.setItem(`${scoped}_updated_at`, now);
        localStorage.removeItem(key);
        localStorage.removeItem(`${key}_updated_at`);
        await saveCloudState(key, [], schoolId);
      }

      // 1b. Grava objetos vazios {} nas chaves operacionais de mapa (ex.: presenças do diário)
      for (const key of OPERATIONAL_OBJECT_KEYS) {
        const scoped = getSchoolStorageKey(key, schoolId);
        localStorage.setItem(scoped, JSON.stringify({}));
        localStorage.setItem(`${scoped}_updated_at`, now);
        localStorage.removeItem(key);
        localStorage.removeItem(`${key}_updated_at`);
        await saveCloudState(key, {}, schoolId);
      }

      // 2. Higieniza sedes caso ainda contenham nomes da escola teste (converte para Sede 1 / Sede 2)
      const sedesKey = getSchoolStorageKey('escolinha_sedes', schoolId);
      const rawSedes = localStorage.getItem(sedesKey);
      const parsedSedes: Sede[] = rawSedes ? JSON.parse(rawSedes) : [];
      const sanitizedSedes = sanitizeDefaultSedes(parsedSedes);
      localStorage.setItem(sedesKey, JSON.stringify(sanitizedSedes));
      localStorage.setItem(`${sedesKey}_updated_at`, now);
      await saveCloudState('escolinha_sedes', sanitizedSedes, schoolId);

      // 3. Limpa registros operacionais no Supabase estritamente desta escola (preserva schools, profiles, user_roles, super_admins e settings)
      try {
        await (supabase.from('billing') as any).delete().eq('school_id', schoolId);
      } catch { /* tabela opcional */ }
      try {
        await (supabase.from('pedagogico_registros') as any).delete().eq('school_id', schoolId);
      } catch { /* tabela opcional */ }

      toast.success(
        'Limpeza concluída! Alunos, turmas, planejamentos e valores recebidos foram apagados. Escola, configurações e SuperAdmin preservados.'
      );
      setTimeout(() => window.location.reload(), 1500);
    } catch (err: any) {
      toast.error('Erro ao limpar dados operacionais: ' + (err?.message || 'Falha'));
    }
  };

  const handleClearAll = async () => {
    if (confirm('ATENÇÃO: Você está prestes a apagar TODOS os dados da escola (Alunos, Colaboradores, Financeiro, WhatsApp, Turmas e Configurações). Deseja continuar?')) {
      const promptText = prompt('Digite "APAGAR TUDO" para confirmar a exclusão de todos os dados:');
      if (promptText === 'APAGAR TUDO') {
        const schoolId = await getSchoolId();
        if (!schoolId) {
          toast.error('Escola não identificada. Entre novamente antes de apagar os dados.');
          return;
        }

        // 1. Apaga conversas e mensagens de WhatsApp desta escola no Supabase
        try {
          const { data: convs } = await supabase
            .from('whatsapp_conversations')
            .select('id')
            .eq('school_id', schoolId);
          const convIds = (convs || []).map((c: any) => c.id);
          if (convIds.length > 0) {
            await (supabase.from('whatsapp_messages') as any).delete().in('conversation_id', convIds);
          }
          await (supabase.from('whatsapp_messages') as any).delete().eq('school_id', schoolId);
          await (supabase.from('whatsapp_conversations') as any).delete().eq('school_id', schoolId);
        } catch (e) {
          console.warn('Erro ao limpar whatsapp_conversations no reset geral:', e);
        }

        // 2. Limpa dados locais e na tabela app_state
        const scopedPrefix = `s_${schoolId}_`;
        const localKeys: string[] = [];
        for (let i = 0; i < localStorage.length; i++) {
          const key = localStorage.key(i);
          if (key?.startsWith(scopedPrefix)) localKeys.push(key.slice(scopedPrefix.length));
        }
        localStorage.removeItem('purple_whatsapp_active_conv');
        localStorage.setItem(getSchoolStorageKey('wa_auto_sync_disabled', schoolId), 'true');

        const cloudKeys = await listCloudStateKeys();
        await clearKeys(Array.from(new Set([...localKeys, ...cloudKeys])));
        toast.success('ESCOLA RESETADA. Todos os dados (incluindo WhatsApp) foram apagados com sucesso.');
        setTimeout(() => window.location.reload(), 1500);
      } else {
        toast.error('Operação cancelada. O texto digitado não confere.');
      }
    }
  };

  return (
    <div className="space-y-6">
      <Card className="border-destructive/50 shadow-sm">
        <CardHeader>
          <div className="flex items-center gap-2 text-destructive mb-1">
            <AlertTriangle className="h-5 w-5" />
            <CardTitle>Zona de Perigo (Limpar Dados da Escola)</CardTitle>
          </div>
          <CardDescription>
            Estas ações são irreversíveis. Ao apagar os dados, eles não poderão ser recuperados. 
            Tenha certeza absoluta antes de prosseguir.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 border-2 border-amber-300 rounded-lg bg-amber-50/40">
            <div className="space-y-1">
              <div className="flex items-center gap-2 font-semibold text-amber-900">
                <RotateCcw className="h-4 w-4 text-amber-600" />
                Limpar Dados Operacionais (Manter Escola, Configurações e SuperAdmin)
              </div>
              <p className="text-sm text-amber-800/80">
                Apaga alunos, turmas, valores recebidos, mensalidades, notas e registros operacionais desta escola, preservando o cadastro da escola, configurações do sistema, sedes (Sede 1 / Sede 2) e o SuperAdmin.
              </p>
            </div>
            <Button
              variant="destructive"
              onClick={handleClearOperationalKeepConfig}
              className="whitespace-nowrap bg-amber-600 hover:bg-amber-700"
            >
              <RotateCcw className="mr-2 h-4 w-4" />
              Limpar Operacional
            </Button>
          </div>
          
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 border rounded-lg bg-background">
            <div className="space-y-1">
              <div className="flex items-center gap-2 font-medium">
                <Users className="h-4 w-4 text-muted-foreground" />
                Apagar todos os Alunos
              </div>
              <p className="text-sm text-muted-foreground">Remove todos os alunos, matrículas e boletos/mensalidades.</p>
            </div>
            <Button variant="destructive" onClick={handleClearAlunos} className="whitespace-nowrap">
              <Trash2 className="mr-2 h-4 w-4" />
              Limpar Alunos
            </Button>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 border rounded-lg bg-background">
            <div className="space-y-1">
              <div className="flex items-center gap-2 font-medium">
                <Briefcase className="h-4 w-4 text-muted-foreground" />
                Apagar todos os Colaboradores
              </div>
              <p className="text-sm text-muted-foreground">Remove todos os funcionários, cargos e ocorrências registrados.</p>
            </div>
            <Button variant="destructive" onClick={handleClearColaboradores} className="whitespace-nowrap">
              <Trash2 className="mr-2 h-4 w-4" />
              Limpar Colaboradores
            </Button>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 border rounded-lg bg-background">
            <div className="space-y-1">
              <div className="flex items-center gap-2 font-medium">
                <DollarSign className="h-4 w-4 text-muted-foreground" />
                Apagar Extratos Financeiros
              </div>
              <p className="text-sm text-muted-foreground">Remove todos os lançamentos de entrada/saída, salários, orçamentos e caixas.</p>
            </div>
            <Button variant="destructive" onClick={handleClearFinanceiro} className="whitespace-nowrap">
              <Trash2 className="mr-2 h-4 w-4" />
              Limpar Financeiro
            </Button>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 border rounded-lg bg-background">
            <div className="space-y-1">
              <div className="flex items-center gap-2 font-medium">
                <MessageSquare className="h-4 w-4 text-muted-foreground" />
                Apagar Conversas do WhatsApp
              </div>
              <p className="text-sm text-muted-foreground">Remove todas as conversas, mensagens e anexos do WhatsApp gravados para esta escola.</p>
            </div>
            <Button variant="destructive" onClick={handleClearWhatsApp} className="whitespace-nowrap">
              <Trash2 className="mr-2 h-4 w-4" />
              Limpar WhatsApp
            </Button>
          </div>

          <div className="mt-8 pt-6 border-t border-destructive/20">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-lg bg-destructive/10 border border-destructive/30">
              <div className="space-y-1">
                <div className="flex items-center gap-2 font-bold text-destructive">
                  <AlertTriangle className="h-5 w-5" />
                  RESETAR ESCOLA COMPLETA
                </div>
                <p className="text-sm text-destructive/80 font-medium">
                  Apaga absolutamente TODOS os dados: alunos, colaboradores, financeiro, WhatsApp, turmas e configurações locais.
                </p>
              </div>
              <Button variant="destructive" size="lg" onClick={handleClearAll} className="whitespace-nowrap shadow-md">
                <Trash2 className="mr-2 h-5 w-5" />
                APAGAR TUDO
              </Button>
            </div>
          </div>

        </CardContent>
      </Card>
    </div>
  );
};
