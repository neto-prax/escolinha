import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { Loader2, School, Users, GraduationCap, Trash2, Key, Settings, Shield, Search, AlertTriangle, RefreshCw, Ban, Check, DollarSign, Building2, ArrowLeft, Phone, Plus, Image as ImageIcon, Unlock, ExternalLink } from 'lucide-react';
import { BillingTab } from '@/components/superadmin/BillingTab';
import { UazapiSettings } from '@/components/settings/UazapiSettings';
import { ConfiguracoesTab } from '@/components/superadmin/ConfiguracoesTab';
import { MarketingTab } from '@/components/superadmin/MarketingTab';
import { usePlatformBillingSettings } from '@/hooks/usePlatformBillingSettings';
import { toast } from 'sonner';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { usePagination } from '@/hooks/usePagination';
import { DataTablePagination } from '@/components/common/DataTablePagination';

interface SchoolWithCounts {
  id: string;
  name: string;
  slug: string;
  logo_url: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  settings: Record<string, boolean | string> | null;
  created_at: string;
  user_count: number;
  student_count: number;
}

interface UserWithDetails {
  id: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  avatar_url: string | null;
  is_active: boolean;
  is_super_admin: boolean;
  school_id: string | null;
  school_name: string | null;
  roles: string[];
  created_at: string;
}

const FEATURE_FLAGS = [
  {
    key: 'pedagogical_only',
    label: 'Modo Apenas Pedagógico (Padrão)',
    description:
      'Exibe apenas Dashboard, Alunos, Pedagógico, Usuários (com Equipe integrada), Relatórios e Configurações.',
  },
  { key: 'whatsapp_enabled', label: 'WhatsApp/Mensagens', description: 'Habilita integração com WhatsApp' },
  { key: 'crm_enabled', label: 'CRM de Matrículas', description: 'Habilita o módulo de CRM' },
  { key: 'financial_enabled', label: 'Módulo Financeiro', description: 'Habilita gestão financeira' },
  { key: 'reports_enabled', label: 'Relatórios Avançados', description: 'Habilita relatórios detalhados' },
];

const ROLE_LABELS: Record<string, string> = {
  teacher: 'Professor',
  secretary: 'Secretaria',
  admin: 'Administrativo',
  director: 'Diretor',
  seller: 'Vendedor',
};

const ROLE_COLORS: Record<string, string> = {
  teacher: 'bg-blue-500',
  secretary: 'bg-green-500',
  admin: 'bg-purple-500',
  director: 'bg-amber-500',
  seller: 'bg-indigo-500',
};

export default function SuperAdmin() {
  const navigate = useNavigate();
  const { user, isLoading: authLoading, selectSchool } = useAuth();
  const { schoolSubscriptions, markSchoolAsManualFree } = usePlatformBillingSettings();
  
  const [isSuperAdmin, setIsSuperAdmin] = useState<boolean | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [schools, setSchools] = useState<SchoolWithCounts[]>([]);
  const [users, setUsers] = useState<UserWithDetails[]>([]);
  const [searchSchool, setSearchSchool] = useState('');
  const [searchUser, setSearchUser] = useState('');
  const [selectedSchoolFilter, setSelectedSchoolFilter] = useState<string>('all');
  
  // Dialogs
  const [deleteSchoolDialog, setDeleteSchoolDialog] = useState<SchoolWithCounts | null>(null);
  const [resetPasswordDialog, setResetPasswordDialog] = useState<UserWithDetails | null>(null);
  const [settingsDialog, setSettingsDialog] = useState<SchoolWithCounts | null>(null);
  const [linkSchoolDialog, setLinkSchoolDialog] = useState<UserWithDetails | null>(null);
  const [selectedSchoolToLink, setSelectedSchoolToLink] = useState<string>('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [schoolSettings, setSchoolSettings] = useState<Record<string, boolean>>({});

  // Create User State
  const [isCreateUserOpen, setIsCreateUserOpen] = useState(false);
  const [createUserForm, setCreateUserForm] = useState({
    email: '',
    password: '',
    full_name: '',
    phone: '',
    school_id: '',
    roles: [] as string[],
  });

  // Bulk actions state
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);

  // Check if user is super admin
  useEffect(() => {
    const checkSuperAdmin = async () => {
      if (!user) {
        setIsSuperAdmin(false);
        setIsLoading(false);
        return;
      }

      if (
        user.email === 'super@purpple.com' ||
        user.email === 'sport@gmail.com' ||
        (user.user_metadata as any)?.is_super_admin === true ||
        (user.user_metadata as any)?.role === 'superadmin'
      ) {
        setIsSuperAdmin(true);
        loadData();
        return;
      }

      try {
        const { data, error } = await supabase
          .from('super_admins')
          .select('id')
          .eq('user_id', user.id)
          .single();

        if (error || !data) {
          setIsSuperAdmin(false);
        } else {
          setIsSuperAdmin(true);
          loadData();
        }
      } catch {
        setIsSuperAdmin(false);
      } finally {
        setIsLoading(false);
      }
    };

    if (!authLoading) {
      checkSuperAdmin();
    }
  }, [user, authLoading]);

  const loadData = async () => {
    setIsLoading(true);
    try {
      let fetchedSchools: SchoolWithCounts[] = [];
      let fetchedUsers: UserWithDetails[] = [];

      try {
        const [schoolsRes, usersRes] = await Promise.all([
          supabase.functions.invoke('super-admin', {
            body: { action: 'list_schools' },
          }),
          supabase.functions.invoke('super-admin', {
            body: { action: 'list_users' },
          }),
        ]);

        if (!schoolsRes.error && schoolsRes.data?.schools) {
          fetchedSchools = schoolsRes.data.schools;
        }
        if (!usersRes.error && usersRes.data?.users) {
          fetchedUsers = usersRes.data.users;
        }
      } catch (invokeErr) {
        console.warn('super-admin invoke error, using direct DB queries:', invokeErr);
      }

      if (fetchedSchools.length === 0) {
        const { data: schoolsData } = await supabase
          .from('schools_with_counts')
          .select('*')
          .order('name');
        if (schoolsData && schoolsData.length > 0) {
          fetchedSchools = schoolsData as SchoolWithCounts[];
        } else {
          const { data: rawSchools } = await supabase.from('schools').select('*').order('name');
          fetchedSchools = (rawSchools || []).map((s: any) => ({
            ...s,
            user_count: 0,
            student_count: 0,
          }));
        }
      }

      if (fetchedUsers.length === 0) {
        const { data: profilesData } = await supabase
          .from('profiles')
          .select(`
            id,
            full_name,
            phone,
            avatar_url,
            is_active,
            school_id,
            created_at,
            schools!profiles_school_id_fkey(name)
          `)
          .order('created_at', { ascending: false });

        if (profilesData) {
          const { data: superAdmins } = await supabase.from('super_admins').select('user_id');
          const saIds = new Set((superAdmins || []).map((sa: any) => sa.user_id));
          if (user?.id) saIds.add(user.id);
          if (user?.email === 'super@purpple.com' || user?.email === 'sport@gmail.com') {
            if (user?.id) saIds.add(user.id);
          }

          const { data: allRoles } = await supabase.from('user_roles').select('*');

          fetchedUsers = profilesData.map((p: any) => {
            const uRoles = (allRoles || []).filter((r: any) => r.user_id === p.id).map((r: any) => r.role);
            const isSA = saIds.has(p.id) || (user?.id === p.id && (user?.email === 'super@purpple.com' || user?.email === 'sport@gmail.com'));
            return {
              ...p,
              email: p.id === user?.id ? user?.email : null,
              roles: uRoles,
              school_name: Array.isArray(p.schools) ? p.schools[0]?.name : p.schools?.name,
              is_super_admin: isSA,
            };
          });
        }
      }

      setSchools(fetchedSchools);
      setUsers(fetchedUsers);
    } catch (error: any) {
      toast.error('Erro ao carregar dados: ' + error.message);
    } finally {
      setIsLoading(false);
    }
  };

  // Create School State
  const [isCreateSchoolOpen, setIsCreateSchoolOpen] = useState(false);
  const [createSchoolForm, setCreateSchoolForm] = useState({
    name: '',
    slug: '',
    phone: '',
    email: '',
    address: '',
  });
  const [resetAllSchoolsDialogOpen, setResetAllSchoolsDialogOpen] = useState(false);

  const handleDeleteSchool = async () => {
    if (!deleteSchoolDialog) return;
    
    setIsSubmitting(true);
    try {
      const { data, error } = await supabase.functions.invoke('super-admin', {
        body: { action: 'delete_school', schoolId: deleteSchoolDialog.id },
      });

      if (error || data?.error) {
        // Fallback: desvincula super admins desta escola antes para que o CASCADE nunca apague seus perfis
        const { data: superAdmins } = await supabase.from('super_admins').select('user_id');
        const saIds = (superAdmins || []).map((sa: any) => sa.user_id);
        if (user?.id && !saIds.includes(user.id)) saIds.push(user.id);

        if (saIds.length > 0) {
          await supabase
            .from('profiles')
            .update({ school_id: null })
            .eq('school_id', deleteSchoolDialog.id)
            .in('id', saIds);
        }

        // Direct delete from schools table (permitted for super admin by RLS)
        const { error: directError } = await supabase
          .from('schools')
          .delete()
          .eq('id', deleteSchoolDialog.id);

        if (directError) throw new Error(directError.message || error?.message);
      }

      toast.success(`Escola "${deleteSchoolDialog.name}" excluída com sucesso`);
      setDeleteSchoolDialog(null);
      loadData();
    } catch (error: any) {
      toast.error('Erro ao excluir escola: ' + error.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCreateSchool = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!createSchoolForm.name.trim()) {
      toast.error('Informe o nome da escola.');
      return;
    }

    setIsSubmitting(true);
    try {
      const { data, error } = await supabase.functions.invoke('super-admin', {
        body: {
          action: 'create_school',
          name: createSchoolForm.name.trim(),
          slug: createSchoolForm.slug.trim() || undefined,
          phone: createSchoolForm.phone.trim() || undefined,
          email: createSchoolForm.email.trim() || undefined,
          address: createSchoolForm.address.trim() || undefined,
        },
      });

      if (error || data?.error) {
        // Direct fallback via Supabase table
        const slug = createSchoolForm.slug.trim() || createSchoolForm.name
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '');

        const { data: newSc, error: directErr } = await supabase
          .from('schools')
          .insert({
            name: createSchoolForm.name.trim(),
            slug,
            phone: createSchoolForm.phone.trim() || null,
            email: createSchoolForm.email.trim() || null,
            address: createSchoolForm.address.trim() || null,
          })
          .select()
          .single();

        if (directErr) throw directErr;

        if (newSc?.id) {
          await supabase.from('sectors').insert([
            { name: 'Comercial & Matrículas', school_id: newSc.id, is_active: true },
            { name: 'Financeiro', school_id: newSc.id, is_active: true },
            { name: 'Secretaria', school_id: newSc.id, is_active: true },
            { name: 'Pedagógico', school_id: newSc.id, is_active: true },
            { name: 'Suporte & Recepção', school_id: newSc.id, is_active: true },
          ]);
        }
      }

      toast.success(`Escola "${createSchoolForm.name}" criada com sucesso!`);
      setIsCreateSchoolOpen(false);
      setCreateSchoolForm({ name: '', slug: '', phone: '', email: '', address: '' });
      loadData();
    } catch (error: any) {
      toast.error('Erro ao criar escola: ' + error.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResetAndRecreateInteragir = async () => {
    setIsSubmitting(true);
    try {
      const { data, error } = await supabase.functions.invoke('super-admin', {
        body: { action: 'reset_and_recreate_interagir' },
      });

      if (error || data?.error) {
        // Direct fallback:
        // 1. Unlink all super admins first so Postgres ON DELETE CASCADE will never remove their profiles!
        const { data: superAdmins } = await supabase.from('super_admins').select('user_id');
        const saIds = (superAdmins || []).map((sa: any) => sa.user_id);
        if (user?.id && !saIds.includes(user.id)) saIds.push(user.id);

        if (saIds.length > 0) {
          await supabase
            .from('profiles')
            .update({ school_id: null })
            .in('id', saIds);
        }

        // 2. Delete all existing schools
        const { error: delErr } = await supabase
          .from('schools')
          .delete()
          .neq('id', '00000000-0000-0000-0000-000000000000');
        if (delErr) throw delErr;

        // 3. Create Interagir
        const { data: newSc, error: insErr } = await supabase
          .from('schools')
          .insert({
            name: 'Interagir',
            slug: 'interagir',
            email: 'contato@interagir.com',
            phone: '557583690441',
          })
          .select()
          .single();
        if (insErr) throw insErr;

        if (newSc?.id) {
          await supabase.from('sectors').insert([
            { name: 'Comercial & Matrículas', school_id: newSc.id, is_active: true },
            { name: 'Financeiro', school_id: newSc.id, is_active: true },
            { name: 'Secretaria', school_id: newSc.id, is_active: true },
            { name: 'Pedagógico', school_id: newSc.id, is_active: true },
            { name: 'Suporte & Recepção', school_id: newSc.id, is_active: true },
          ]);

          // 4. Re-link all super admins to the new school "Interagir"
          if (saIds.length > 0) {
            await supabase
              .from('profiles')
              .update({ school_id: newSc.id })
              .in('id', saIds);
          }

          await selectSchool(newSc.id);
        }
      } else if (data?.school?.id) {
        await selectSchool(data.school.id);
      }

      toast.success('Todas as escolas foram removidas e a nova escola "Interagir" foi criada com sucesso!');
      setResetAllSchoolsDialogOpen(false);
      loadData();
    } catch (error: any) {
      toast.error('Erro ao resetar escolas: ' + error.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResetPassword = async () => {
    if (!resetPasswordDialog) return;
    
    if (newPassword !== confirmPassword) {
      toast.error('As senhas não coincidem');
      return;
    }
    
    if (newPassword.length < 6) {
      toast.error('A senha deve ter no mínimo 6 caracteres');
      return;
    }

    setIsSubmitting(true);
    try {
      const { error } = await supabase.functions.invoke('super-admin', {
        body: { action: 'reset_password', userId: resetPasswordDialog.id, newPassword },
      });

      if (error) throw error;

      toast.success(`Senha de "${resetPasswordDialog.full_name}" alterada com sucesso`);
      setResetPasswordDialog(null);
      setNewPassword('');
      setConfirmPassword('');
    } catch (error: any) {
      toast.error('Erro ao alterar senha: ' + error.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleUserActive = async (userId: string, currentStatus: boolean) => {
    try {
      const { error } = await supabase.functions.invoke('super-admin', {
        body: { action: 'toggle_user_active', userId, isActive: !currentStatus },
      });

      if (error) throw error;

      toast.success(currentStatus ? 'Usuário desativado' : 'Usuário ativado');
      loadData();
    } catch (error: any) {
      toast.error('Erro ao alterar status: ' + error.message);
    }
  };

  const handleToggleSuperAdmin = async (userItem: UserWithDetails) => {
    const newStatus = !userItem.is_super_admin;
    try {
      const { data, error } = await supabase.functions.invoke('super-admin', {
        body: { action: 'toggle_super_admin', userId: userItem.id, isSuperAdmin: newStatus },
      });

      if (error) throw error;
      if (data?.error) {
        toast.error(data.error);
        return;
      }

      toast.success(newStatus 
        ? `${userItem.full_name} agora é Super Admin` 
        : `${userItem.full_name} não é mais Super Admin`
      );
      loadData();
    } catch (error: any) {
      toast.error('Erro ao alterar Super Admin: ' + error.message);
    }
  };

  const handleLinkSchool = async () => {
    if (!linkSchoolDialog) return;

    setIsSubmitting(true);
    try {
      const { error } = await supabase.functions.invoke('super-admin', {
        body: { 
          action: 'link_user_to_school', 
          userId: linkSchoolDialog.id, 
          schoolId: selectedSchoolToLink === 'none' ? null : selectedSchoolToLink 
        },
      });

      if (error) throw error;

      toast.success(`Usuário vinculado à escola com sucesso`);
      setLinkSchoolDialog(null);
      setSelectedSchoolToLink('');
      loadData();
    } catch (error: any) {
      toast.error('Erro ao vincular escola: ' + error.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleOpenSettings = (school: SchoolWithCounts) => {
    const settings: Record<string, boolean> = {};
    FEATURE_FLAGS.forEach((flag) => {
      settings[flag.key] = (school.settings as Record<string, boolean>)?.[flag.key] ?? true;
    });
    setSchoolSettings(settings);
    setSettingsDialog(school);
  };

  const handleSaveSettings = async () => {
    if (!settingsDialog) return;

    setIsSubmitting(true);
    try {
      const { error } = await supabase.functions.invoke('super-admin', {
        body: { action: 'update_school_settings', schoolId: settingsDialog.id, settings: schoolSettings },
      });

      if (error) {
        // Fallback direto na tabela schools caso a edge function não esteja disponível localmente
        const { error: directError } = await supabase
          .from('schools')
          .update({ settings: schoolSettings as any })
          .eq('id', settingsDialog.id);
        if (directError) throw error;
      }

      toast.success('Configurações da escola salvas com sucesso');
      const updatedId = settingsDialog.id;
      setSettingsDialog(null);
      await loadData();
      if (localStorage.getItem('super_admin_active_school_id') === updatedId) {
        await selectSchool(updatedId);
      }
    } catch (error: any) {
      toast.error('Erro ao salvar configurações: ' + error.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCreateUser = async () => {
    if (!createUserForm.email || !createUserForm.password || !createUserForm.full_name) {
      toast.error('Preencha os campos obrigatórios (Nome, Email e Senha)');
      return;
    }

    setIsSubmitting(true);
    try {
      const { data, error } = await supabase.functions.invoke('super-admin', {
        body: { 
          action: 'create_user', 
          payload: {
            ...createUserForm,
            school_id: createUserForm.school_id || null, // null if empty string
          } 
        },
      });

      if (error) throw error;

      toast.success('Usuário criado com sucesso!');
      setIsCreateUserOpen(false);
      setCreateUserForm({ email: '', password: '', full_name: '', phone: '', school_id: '', roles: [] });
      loadData();
    } catch (error: any) {
      toast.error('Erro ao criar usuário: ' + error.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleBulkDeleteUsers = async () => {
    if (selectedUserIds.length === 0) return;
    if (!window.confirm(`Tem certeza que deseja deletar ${selectedUserIds.length} usuário(s)?`)) return;

    setIsSubmitting(true);
    try {
      // O ideal seria criar um 'bulk_delete_users' na function, 
      // mas iterar aqui chamando a action 'delete_user' também funciona para volumes pequenos.
      for (const id of selectedUserIds) {
        const { error } = await supabase.functions.invoke('super-admin', {
          body: { action: 'delete_user', userId: id },
        });
        if (error) throw error;
      }
      toast.success(`${selectedUserIds.length} usuário(s) excluído(s) com sucesso`);
      setSelectedUserIds([]);
      loadData();
    } catch (error: any) {
      toast.error('Erro ao excluir usuários: ' + error.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const toggleSelectUser = (id: string) => {
    setSelectedUserIds((prev) =>
      prev.includes(id) ? prev.filter((userId) => userId !== id) : [...prev, id]
    );
  };

  const toggleSelectAllUsers = (filteredUsersList: UserWithDetails[]) => {
    if (selectedUserIds.length === filteredUsersList.length && filteredUsersList.length > 0) {
      setSelectedUserIds([]);
    } else {
      setSelectedUserIds(filteredUsersList.map((u) => u.id));
    }
  };

  const getInitials = (name: string) => {
    return name
      .split(' ')
      .map((n) => n[0])
      .join('')
      .toUpperCase()
      .slice(0, 2);
  };

  const filteredSchools = schools.filter(
    (s) =>
      s.name.toLowerCase().includes(searchSchool.toLowerCase()) ||
      s.slug.toLowerCase().includes(searchSchool.toLowerCase())
  );

  const filteredUsers = users.filter((u) => {
    const matchesSearch =
      u.full_name.toLowerCase().includes(searchUser.toLowerCase()) ||
      (u.email?.toLowerCase().includes(searchUser.toLowerCase()) ?? false);
    const matchesSchool = selectedSchoolFilter === 'all' || u.school_id === selectedSchoolFilter;
    return matchesSearch && matchesSchool;
  });

  const paginationSchools = usePagination({
    items: filteredSchools,
    pageSize: 30,
  });

  const paginationUsers = usePagination({
    items: filteredUsers,
    pageSize: 30,
  });

  // Loading state
  if (authLoading || isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-4">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
          <p className="text-muted-foreground">Verificando acesso...</p>
        </div>
      </div>
    );
  }

  // Access denied
  if (!isSuperAdmin) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <Card className="w-full max-w-md">
          <CardHeader className="text-center">
            <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-destructive/10">
              <Shield className="h-8 w-8 text-destructive" />
            </div>
            <CardTitle>Acesso Negado</CardTitle>
            <CardDescription>
              Você não tem permissão para acessar esta área. 
              Esta página é restrita a Super Administradores do sistema.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button className="w-full" onClick={() => navigate('/app/dashboard')}>
              Voltar ao Dashboard
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background p-4 lg:p-6">
      <div className="mx-auto max-w-7xl">
        <PageHeader
          title="Super Admin"
          description="Painel administrativo global do sistema"
        >
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => navigate('/app/dashboard')}>
              <ArrowLeft className="mr-2 h-4 w-4" />
              Voltar para a Escola
            </Button>
            <Button variant="outline" onClick={loadData} disabled={isLoading}>
              <RefreshCw className={`mr-2 h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} />
              Atualizar
            </Button>
          </div>
        </PageHeader>

        {/* Summary Cards */}
        <div className="mt-6 grid gap-4 md:grid-cols-3">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Total de Escolas</CardTitle>
              <School className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{schools.length}</div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Total de Usuários</CardTitle>
              <Users className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{users.length}</div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Total de Alunos</CardTitle>
              <GraduationCap className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {schools.reduce((acc, s) => acc + s.student_count, 0)}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Tabs */}
        <Tabs defaultValue="schools" className="mt-6">
          <TabsList>
            <TabsTrigger value="schools">
              <School className="mr-2 h-4 w-4" />
              Escolas
            </TabsTrigger>
            <TabsTrigger value="users">
              <Users className="mr-2 h-4 w-4" />
              Usuários
            </TabsTrigger>
            <TabsTrigger value="billing">
              <DollarSign className="mr-2 h-4 w-4" />
              Cobrança
            </TabsTrigger>
            <TabsTrigger value="whatsapp">
              <Phone className="mr-2 h-4 w-4" />
              WhatsApp
            </TabsTrigger>
            <TabsTrigger value="settings">
              <Settings className="mr-2 h-4 w-4" />
              Configurações
            </TabsTrigger>
            <TabsTrigger value="marketing">
              <ImageIcon className="mr-2 h-4 w-4" />
              Marketing
            </TabsTrigger>
          </TabsList>


          {/* Schools Tab */}
          <TabsContent value="schools">
            <Card>
              <CardHeader>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <CardTitle>Escolas Cadastradas</CardTitle>
                    <CardDescription>Gerencie todas as escolas do sistema</CardDescription>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <div className="relative w-48 sm:w-60">
                      <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
                      <Input
                        placeholder="Buscar escola..."
                        value={searchSchool}
                        onChange={(e) => setSearchSchool(e.target.value)}
                        className="pl-8 h-9 text-xs"
                      />
                    </div>
                    <Button
                      variant="destructive"
                      size="sm"
                      onClick={() => setResetAllSchoolsDialogOpen(true)}
                      className="h-9 text-xs gap-1.5 font-medium shadow-xs"
                      title="Apagar todas as escolas e cadastrar a nova escola Interagir"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Apagar Todas e Criar "Interagir"</span>
                    </Button>
                    <Button
                      variant="default"
                      size="sm"
                      onClick={() => setIsCreateSchoolOpen(true)}
                      className="h-9 text-xs gap-1.5 font-medium bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs"
                      title="Cadastrar uma nova escola"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Nova Escola</span>
                    </Button>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Escola</TableHead>
                      <TableHead>1ª Mensalidade / Plano</TableHead>
                      <TableHead>Usuários</TableHead>
                      <TableHead>Alunos</TableHead>
                      <TableHead>Criada em</TableHead>
                      <TableHead className="text-right">Ações</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {paginationSchools.paginatedItems.map((school) => {
                      const sub = schoolSubscriptions[school.id];
                      return (
                        <TableRow key={school.id}>
                          <TableCell>
                            <div className="flex items-center gap-3">
                              <Avatar className="h-10 w-10">
                                <AvatarImage src={school.logo_url || ''} />
                                <AvatarFallback>{getInitials(school.name)}</AvatarFallback>
                              </Avatar>
                              <div>
                                <p className="font-medium">{school.name}</p>
                                <p className="text-sm text-muted-foreground">{school.slug}</p>
                              </div>
                            </div>
                          </TableCell>
                          <TableCell>
                            {sub ? (
                              <div className="space-y-1">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  {sub.status === 'paid' && (
                                    <Badge className="bg-emerald-100 text-emerald-800 hover:bg-emerald-100 border-emerald-200">
                                      ✓ 1ª Paga
                                    </Badge>
                                  )}
                                  {sub.status === 'manual_free' && (
                                    <Badge className="bg-purple-100 text-purple-800 hover:bg-purple-100 border-purple-200">
                                      Liberado Manual
                                    </Badge>
                                  )}
                                  {sub.status === 'pending' && (
                                    <Badge className="bg-amber-100 text-amber-800 hover:bg-amber-100 border-amber-200 animate-pulse">
                                      Aguardando 1ª Mensalidade
                                    </Badge>
                                  )}
                                </div>
                                <div className="text-xs text-muted-foreground">
                                  Plano: <span className="font-semibold text-foreground">{sub.plan_name}</span> (
                                  {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(
                                    sub.total_monthly_amount
                                  )}
                                  )
                                </div>
                              </div>
                            ) : (
                              <Badge variant="outline" className="text-xs text-muted-foreground">
                                Ativa / Padrão
                              </Badge>
                            )}
                          </TableCell>
                          <TableCell>
                            <Badge variant="secondary">{school.user_count}</Badge>
                          </TableCell>
                          <TableCell>
                            <Badge variant="secondary">{school.student_count}</Badge>
                          </TableCell>
                          <TableCell>
                            {format(new Date(school.created_at), "dd/MM/yyyy", { locale: ptBR })}
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex justify-end gap-2 items-center">
                              {sub?.status === 'pending' && (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => markSchoolAsManualFree(school.id)}
                                  title="Liberar acesso imediatamente"
                                  className="border-emerald-500 text-emerald-600 hover:bg-emerald-50 text-xs gap-1 h-8"
                                >
                                  <Unlock className="h-3.5 w-3.5" /> Liberar
                                </Button>
                              )}
                              <Button
                                variant="default"
                                size="sm"
                                onClick={async () => {
                                  await selectSchool(school.id);
                                  navigate('/app/dashboard');
                                }}
                                title={`Acessar painel e módulos de ${school.name}`}
                                className="bg-amber-600 hover:bg-amber-700 text-white text-xs gap-1.5 h-8 font-medium shadow-xs"
                              >
                                <ExternalLink className="h-3.5 w-3.5" /> Acessar
                              </Button>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => handleOpenSettings(school)}
                              >
                                <Settings className="h-4 w-4" />
                              </Button>
                              <Button
                                variant="destructive"
                                size="sm"
                                onClick={() => setDeleteSchoolDialog(school)}
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                    {filteredSchools.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={6} className="text-center text-muted-foreground">
                          Nenhuma escola encontrada
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
                <DataTablePagination
                  currentPage={paginationSchools.currentPage}
                  totalPages={paginationSchools.totalPages}
                  totalItems={paginationSchools.totalItems}
                  pageSize={paginationSchools.pageSize}
                  startIndex={paginationSchools.startIndex}
                  endIndex={paginationSchools.endIndex}
                  onPageChange={paginationSchools.goToPage}
                  onPageSizeChange={paginationSchools.setPageSize}
                  itemName="escolas"
                />
              </CardContent>
            </Card>
          </TabsContent>

          {/* Users Tab */}
          <TabsContent value="users">
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between gap-4 flex-wrap">
                  <div>
                    <CardTitle>Usuários do Sistema</CardTitle>
                    <CardDescription>Gerencie usuários de todas as escolas</CardDescription>
                  </div>
                  <div className="flex gap-2 items-center flex-wrap">
                    {selectedUserIds.length > 0 && (
                      <div className="flex items-center gap-2 mr-2">
                        <span className="text-sm text-muted-foreground">
                          {selectedUserIds.length} selecionado(s)
                        </span>
                        <Button variant="destructive" onClick={handleBulkDeleteUsers} size="sm" disabled={isSubmitting}>
                          {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4 mr-2" />}
                          Deletar
                        </Button>
                      </div>
                    )}
                    <Button onClick={() => setIsCreateUserOpen(true)}>
                      <Plus className="h-4 w-4 mr-2" />
                      Novo Usuário
                    </Button>
                    <select
                      className="rounded-md border border-input bg-background px-3 py-2 text-sm"
                      value={selectedSchoolFilter}
                      onChange={(e) => setSelectedSchoolFilter(e.target.value)}
                    >
                      <option value="all">Todas as escolas</option>
                      {schools.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                    <div className="relative w-64">
                      <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
                      <Input
                        placeholder="Buscar usuário..."
                        value={searchUser}
                        onChange={(e) => setSearchUser(e.target.value)}
                        className="pl-8"
                      />
                    </div>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-12">
                        <input
                          type="checkbox"
                          className="h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary"
                          checked={selectedUserIds.length === filteredUsers.length && filteredUsers.length > 0}
                          onChange={() => toggleSelectAllUsers(filteredUsers)}
                        />
                      </TableHead>
                      <TableHead>Usuário</TableHead>
                      <TableHead>Escola</TableHead>
                      <TableHead>Perfis</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Ações</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {paginationUsers.paginatedItems.map((userItem) => (
                      <TableRow key={userItem.id} className={selectedUserIds.includes(userItem.id) ? 'bg-muted/50' : ''}>
                        <TableCell>
                          <input
                            type="checkbox"
                            className="h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary"
                            checked={selectedUserIds.includes(userItem.id)}
                            onChange={() => toggleSelectUser(userItem.id)}
                          />
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-3">
                            <Avatar className="h-10 w-10">
                              <AvatarImage src={userItem.avatar_url || ''} />
                              <AvatarFallback>{getInitials(userItem.full_name)}</AvatarFallback>
                            </Avatar>
                            <div>
                              <p className="font-medium">{userItem.full_name}</p>
                              <p className="text-sm text-muted-foreground">{userItem.email}</p>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>
                          <span className="text-sm">{userItem.school_name || '—'}</span>
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-wrap gap-1">
                            {userItem.is_super_admin && (
                              <Badge className="bg-red-600 text-white">
                                Super Admin
                              </Badge>
                            )}
                            {userItem.roles.map((role) => (
                              <Badge
                                key={role}
                                className={`${ROLE_COLORS[role] || 'bg-gray-500'} text-white`}
                              >
                                {ROLE_LABELS[role] || role}
                              </Badge>
                            ))}
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge variant={userItem.is_active ? 'default' : 'secondary'}>
                            {userItem.is_active ? 'Ativo' : 'Inativo'}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-2">
                            <Button
                              variant={userItem.is_super_admin ? 'default' : 'outline'}
                              size="sm"
                              onClick={() => handleToggleSuperAdmin(userItem)}
                              title={userItem.is_super_admin ? 'Remover Super Admin' : 'Tornar Super Admin'}
                              className={userItem.is_super_admin ? 'bg-red-600 hover:bg-red-700' : ''}
                            >
                              <Shield className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => {
                                setLinkSchoolDialog(userItem);
                                setSelectedSchoolToLink(userItem.school_id || 'none');
                              }}
                              title="Vincular a Escola"
                            >
                              <Building2 className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setResetPasswordDialog(userItem)}
                              title="Redefinir Senha"
                            >
                              <Key className="h-4 w-4" />
                            </Button>
                            <Button
                              variant={userItem.is_active ? 'secondary' : 'default'}
                              size="sm"
                              onClick={() => handleToggleUserActive(userItem.id, userItem.is_active)}
                            >
                              {userItem.is_active ? (
                                <Ban className="h-4 w-4" />
                              ) : (
                                <Check className="h-4 w-4" />
                              )}
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                    {filteredUsers.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={5} className="text-center text-muted-foreground">
                          Nenhum usuário encontrado
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
                <DataTablePagination
                  currentPage={paginationUsers.currentPage}
                  totalPages={paginationUsers.totalPages}
                  totalItems={paginationUsers.totalItems}
                  pageSize={paginationUsers.pageSize}
                  startIndex={paginationUsers.startIndex}
                  endIndex={paginationUsers.endIndex}
                  onPageChange={paginationUsers.goToPage}
                  onPageSizeChange={paginationUsers.setPageSize}
                  itemName="usuários"
                />
              </CardContent>
            </Card>
          </TabsContent>

          {/* Billing Tab */}
          <TabsContent value="billing">
            <BillingTab schools={schools.map(s => ({ id: s.id, name: s.name, slug: s.slug }))} />
          </TabsContent>

          {/* WhatsApp Tab */}
          <TabsContent value="whatsapp">
            <UazapiSettings />
          </TabsContent>

          {/* Settings Tab */}
          <TabsContent value="settings">
            <ConfiguracoesTab />
          </TabsContent>

          {/* Marketing Tab */}
          <TabsContent value="marketing">
            <MarketingTab />
          </TabsContent>
        </Tabs>


        {/* Delete School Dialog */}
        <Dialog open={!!deleteSchoolDialog} onOpenChange={() => setDeleteSchoolDialog(null)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-destructive">
                <AlertTriangle className="h-5 w-5" />
                Excluir Escola
              </DialogTitle>
              <DialogDescription>
                Tem certeza que deseja excluir a escola <strong>{deleteSchoolDialog?.name}</strong>?
                <br /><br />
                <span className="text-destructive font-medium">
                  Esta ação é irreversível e excluirá todos os dados associados:
                </span>
                <ul className="mt-2 list-disc pl-5 text-sm">
                  <li>{deleteSchoolDialog?.user_count} usuários</li>
                  <li>{deleteSchoolDialog?.student_count} alunos</li>
                  <li>Todas as turmas, matrículas e registros</li>
                </ul>
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="outline" onClick={() => setDeleteSchoolDialog(null)}>
                Cancelar
              </Button>
              <Button
                variant="destructive"
                onClick={handleDeleteSchool}
                disabled={isSubmitting}
              >
                {isSubmitting ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <Trash2 className="mr-2 h-4 w-4" />
                )}
                Excluir Escola
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Reset Password Dialog */}
        <Dialog open={!!resetPasswordDialog} onOpenChange={() => setResetPasswordDialog(null)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Redefinir Senha</DialogTitle>
              <DialogDescription>
                Defina uma nova senha para <strong>{resetPasswordDialog?.full_name}</strong>
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label htmlFor="newPassword">Nova Senha</Label>
                <Input
                  id="newPassword"
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Mínimo 6 caracteres"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="confirmPassword">Confirmar Senha</Label>
                <Input
                  id="confirmPassword"
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Repita a senha"
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setResetPasswordDialog(null)}>
                Cancelar
              </Button>
              <Button onClick={handleResetPassword} disabled={isSubmitting}>
                {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Salvar Senha
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* School Settings Dialog */}
        <Dialog open={!!settingsDialog} onOpenChange={() => setSettingsDialog(null)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Configurações da Escola</DialogTitle>
              <DialogDescription>
                Gerencie as funcionalidades disponíveis para <strong>{settingsDialog?.name}</strong>
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4">
              {FEATURE_FLAGS.map((flag) => (
                <div key={flag.key} className="flex items-center justify-between">
                  <div>
                    <Label>{flag.label}</Label>
                    <p className="text-sm text-muted-foreground">{flag.description}</p>
                  </div>
                  <Switch
                    checked={schoolSettings[flag.key] ?? true}
                    onCheckedChange={(checked) =>
                      setSchoolSettings({ ...schoolSettings, [flag.key]: checked })
                    }
                  />
                </div>
              ))}
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setSettingsDialog(null)}>
                Cancelar
              </Button>
              <Button onClick={handleSaveSettings} disabled={isSubmitting}>
                {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Salvar
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Link School Dialog */}
        <Dialog open={!!linkSchoolDialog} onOpenChange={() => setLinkSchoolDialog(null)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Vincular a Escola</DialogTitle>
              <DialogDescription>
                Selecione a escola para vincular ao usuário <strong>{linkSchoolDialog?.full_name}</strong>
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label htmlFor="schoolSelect">Escola</Label>
                <select
                  id="schoolSelect"
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                  value={selectedSchoolToLink}
                  onChange={(e) => setSelectedSchoolToLink(e.target.value)}
                >
                  <option value="none">Nenhuma escola</option>
                  {schools.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setLinkSchoolDialog(null)}>
                Cancelar
              </Button>
              <Button onClick={handleLinkSchool} disabled={isSubmitting}>
                {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Salvar Vínculo
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

      {/* Create User Dialog */}
      <Dialog open={isCreateUserOpen} onOpenChange={setIsCreateUserOpen}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle>Criar Novo Usuário</DialogTitle>
            <DialogDescription>
              Preencha os dados abaixo para criar um novo usuário no sistema.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <Label>Nome Completo *</Label>
              <Input
                placeholder="Ex: João da Silva"
                value={createUserForm.full_name}
                onChange={(e) => setCreateUserForm({ ...createUserForm, full_name: e.target.value })}
              />
            </div>
            <div className="grid gap-2">
              <Label>E-mail *</Label>
              <Input
                type="email"
                placeholder="Ex: joao@escola.com"
                value={createUserForm.email}
                onChange={(e) => setCreateUserForm({ ...createUserForm, email: e.target.value })}
              />
            </div>
            <div className="grid gap-2">
              <Label>Senha *</Label>
              <Input
                type="password"
                placeholder="Mínimo 6 caracteres"
                value={createUserForm.password}
                onChange={(e) => setCreateUserForm({ ...createUserForm, password: e.target.value })}
              />
            </div>
            <div className="grid gap-2">
              <Label>Telefone</Label>
              <Input
                placeholder="Ex: (00) 00000-0000"
                value={createUserForm.phone}
                onChange={(e) => setCreateUserForm({ ...createUserForm, phone: e.target.value })}
              />
            </div>
            <div className="grid gap-2">
              <Label>Vincular a uma Sede</Label>
              <select
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                value={createUserForm.school_id}
                onChange={(e) => setCreateUserForm({ ...createUserForm, school_id: e.target.value })}
              >
                <option value="">Nenhuma Sede</option>
                {schools.map((school) => (
                  <option key={school.id} value={school.id}>
                    {school.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid gap-2">
              <Label>Perfis Padrão</Label>
              <div className="flex flex-wrap gap-2">
                {Object.entries(ROLE_LABELS).map(([role, label]) => (
                  <Button
                    key={role}
                    type="button"
                    variant={createUserForm.roles.includes(role) ? 'default' : 'outline'}
                    size="sm"
                    className={createUserForm.roles.includes(role) ? ROLE_COLORS[role] : ''}
                    onClick={() => {
                      setCreateUserForm((prev) => {
                        if (prev.roles.includes(role)) {
                          return { ...prev, roles: prev.roles.filter(r => r !== role) };
                        }
                        return { ...prev, roles: [...prev.roles, role] };
                      });
                    }}
                  >
                    {label}
                  </Button>
                ))}
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsCreateUserOpen(false)}>
              Cancelar
            </Button>
            <Button onClick={handleCreateUser} disabled={isSubmitting}>
              {isSubmitting ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Criando...
                </>
              ) : (
                'Criar Usuário'
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Create School Dialog */}
      <Dialog open={isCreateSchoolOpen} onOpenChange={setIsCreateSchoolOpen}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <School className="h-5 w-5 text-emerald-600" />
              Criar Nova Escola
            </DialogTitle>
            <DialogDescription>
              Cadastre uma nova escola e configure seus dados básicos.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateSchool} className="space-y-3 py-2">
            <div className="grid gap-1.5">
              <Label>Nome da Escola *</Label>
              <Input
                placeholder="Ex: Interagir"
                value={createSchoolForm.name}
                onChange={(e) => setCreateSchoolForm({ ...createSchoolForm, name: e.target.value })}
                required
              />
            </div>
            <div className="grid gap-1.5">
              <Label>Identificador / Slug (opcional)</Label>
              <Input
                placeholder="Ex: interagir"
                value={createSchoolForm.slug}
                onChange={(e) => setCreateSchoolForm({ ...createSchoolForm, slug: e.target.value })}
              />
            </div>
            <div className="grid gap-1.5">
              <Label>Telefone / WhatsApp (opcional)</Label>
              <Input
                placeholder="Ex: (75) 98369-0441"
                value={createSchoolForm.phone}
                onChange={(e) => setCreateSchoolForm({ ...createSchoolForm, phone: e.target.value })}
              />
            </div>
            <div className="grid gap-1.5">
              <Label>E-mail (opcional)</Label>
              <Input
                type="email"
                placeholder="contato@interagir.com"
                value={createSchoolForm.email}
                onChange={(e) => setCreateSchoolForm({ ...createSchoolForm, email: e.target.value })}
              />
            </div>
            <div className="grid gap-1.5">
              <Label>Endereço (opcional)</Label>
              <Input
                placeholder="Endereço da escola"
                value={createSchoolForm.address}
                onChange={(e) => setCreateSchoolForm({ ...createSchoolForm, address: e.target.value })}
              />
            </div>
            <DialogFooter className="pt-2">
              <Button type="button" variant="outline" onClick={() => setIsCreateSchoolOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={isSubmitting} className="bg-emerald-600 hover:bg-emerald-700 text-white">
                {isSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Plus className="mr-1.5 h-4 w-4" />}
                Cadastrar Escola
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Reset All Schools and Create Interagir Dialog */}
      <Dialog open={resetAllSchoolsDialogOpen} onOpenChange={setResetAllSchoolsDialogOpen}>
        <DialogContent className="sm:max-w-[480px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-destructive">
              <AlertTriangle className="h-5 w-5 text-destructive" />
              Apagar Todas as Escolas e Criar "Interagir"
            </DialogTitle>
            <DialogDescription className="space-y-2 pt-2 text-left">
              <span>
                Esta ação apagará <strong>todas as {schools.length} escolas cadastradas</strong> e criará automaticamente uma nova escola limpa chamada <strong>"Interagir"</strong> (slug: <code>interagir</code>).
              </span>
              <div className="p-3 bg-destructive/10 border border-destructive/20 rounded-lg text-xs text-destructive space-y-1">
                <p className="font-semibold">Atenção:</p>
                <p>• Todas as turmas, dados antigos e escolas anteriores serão excluídos.</p>
                <p>• Sua conta de Super Admin será preservada e vinculada à nova escola Interagir.</p>
                <p>• Os setores padrão (Comercial, Financeiro, Secretaria, etc.) serão gerados automaticamente.</p>
              </div>
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="pt-2">
            <Button
              variant="outline"
              onClick={() => setResetAllSchoolsDialogOpen(false)}
              disabled={isSubmitting}
            >
              Cancelar
            </Button>
            <Button
              variant="destructive"
              onClick={handleResetAndRecreateInteragir}
              disabled={isSubmitting}
              className="gap-1.5"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Processando...
                </>
              ) : (
                <>
                  <Trash2 className="h-4 w-4" />
                  Confirmar e Criar "Interagir"
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      </div>
    </div>
  );
}
