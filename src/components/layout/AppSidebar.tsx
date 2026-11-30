import {
  LayoutDashboard,
  BookOpen,
  ClipboardList,
  Users,
  GraduationCap,
  Building2,
  MessageSquare,
  Layers,
  Briefcase,
  DollarSign,
  BarChart3,
  Settings,
  UserCog,
  ChevronDown,
  Contact,
  Megaphone,
  Brain,
  Shield,
  Target,
  Package,
} from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { NavLink } from '@/components/NavLink';
import { useAuth } from '@/contexts/AuthContext';
import { usePermissions } from '@/hooks/usePermissions';
import { Logo } from '@/components/common/Logo';
import { useSedes } from '@/hooks/useSedes';
import { isModuleAllowedInSchoolMode } from '@/utils/schoolMode';
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarHeader,
  SidebarFooter,
  useSidebar,
} from '@/components/ui/sidebar';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible';
import { cn } from '@/lib/utils';

interface NavItem {
  title: string;
  url: string;
  icon: React.ElementType;
  module: string;
}

interface NavGroup {
  label: string;
  items: NavItem[];
}

const navigationGroups: NavGroup[] = [
  {
    label: 'Principal',
    items: [
      { title: 'Dashboard', url: '/app/dashboard', icon: LayoutDashboard, module: 'dashboard' },
      { title: 'Conversas', url: '/app/mensagens', icon: MessageSquare, module: 'mensagens' },
      { title: 'Comercial', url: '/app/comercial', icon: Target, module: 'comercial' },
      { title: 'Alunos', url: '/app/alunos', icon: GraduationCap, module: 'alunos' },
      { title: 'Pedagógico', url: '/app/pedagogico', icon: BookOpen, module: 'pedagogico' },
    ],
  },
  {
    label: 'Financeiro',
    items: [
      { title: 'Estoque', url: '/app/estoque', icon: Package, module: 'estoque' },
      { title: 'Administrativo', url: '/app/administrativo', icon: Briefcase, module: 'administrativo' },
      { title: 'Financeiro', url: '/app/financeiro', icon: DollarSign, module: 'financeiro' },
    ],
  },
  {
    label: 'Gestão',
    items: [
      { title: 'Relatórios', url: '/app/relatorios', icon: BarChart3, module: 'relatorios' },
      { title: 'Usuários', url: '/app/usuarios', icon: UserCog, module: 'usuarios' },
      { title: 'Configurações', url: '/app/configuracoes', icon: Settings, module: 'configuracoes' },
    ],
  },
];

export const AppSidebar = () => {
  const { school, user, isSuperAdmin: authIsSuperAdmin } = useAuth();
  const { activeSede } = useSedes();
  const { state, isMobile, setOpenMobile } = useSidebar();
  const isCollapsed = state === 'collapsed';

  const { data: dbIsSuperAdmin } = useQuery({
    queryKey: ['is-super-admin', user?.id],
    queryFn: async () => {
      if (!user?.id) return false;
      const { data } = await supabase
        .from('super_admins')
        .select('id')
        .eq('user_id', user.id)
        .maybeSingle();
      return !!data;
    },
    enabled: !!user?.id && !authIsSuperAdmin,
  });

  const isSuperAdmin = authIsSuperAdmin ||
    !!dbIsSuperAdmin ||
    user?.email === 'super@purpple.com' ||
    user?.email === 'sport@gmail.com' ||
    (user?.user_metadata as any)?.is_super_admin === true ||
    (user?.user_metadata as any)?.role === 'superadmin';
  const { canAccessScreen } = usePermissions();

  // Filtra itens pelo modo da escola (Modo Pedagógico é o padrão) e pelas permissões do usuário
  const schoolSettings = (school?.settings as Record<string, unknown> | null) ?? null;
  const filteredGroups = navigationGroups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => {
        if (!isModuleAllowedInSchoolMode(item.module, schoolSettings)) return false;
        if (isSuperAdmin) return true;
        if (item.module === 'dashboard') return true;
        return canAccessScreen(item.module);
      }),
    }))
    .filter((group) => group.items.length > 0);

  if (isSuperAdmin) {
    filteredGroups.push({
      label: 'Sistema',
      items: [
        { title: 'Super Admin', url: '/super-admin', icon: Shield, module: 'superadmin' },
      ],
    });
  }

  return (
    <Sidebar collapsible="icon" className="border-r-0">
      <SidebarHeader className="border-b border-sidebar-border p-4">
        <div className={cn('flex items-center', isCollapsed ? 'justify-center' : 'gap-3')}>
          <Logo
            size="md"
            iconOnly={isCollapsed}
            showText={!isCollapsed}
            subtitle={activeSede ? activeSede.nome : (school?.name || 'Rede de Ensino')}
          />
        </div>
      </SidebarHeader>

      <SidebarContent className="py-2">
        {filteredGroups.map((group) => (
          <Collapsible key={group.label} defaultOpen className="group/collapsible">
            <SidebarGroup>
              <CollapsibleTrigger asChild>
                <SidebarGroupLabel className="cursor-pointer hover:bg-sidebar-accent/50 rounded-md transition-colors">
                  {!isCollapsed && (
                    <>
                      <span>{group.label}</span>
                      <ChevronDown className="ml-auto h-4 w-4 transition-transform group-data-[state=closed]/collapsible:rotate-[-90deg]" />
                    </>
                  )}
                </SidebarGroupLabel>
              </CollapsibleTrigger>
              <CollapsibleContent>
                <SidebarGroupContent>
                  <SidebarMenu>
                    {group.items.map((item) => (
                      <SidebarMenuItem key={item.url}>
                        <SidebarMenuButton asChild tooltip={item.title}>
                          <NavLink
                            to={item.url}
                            onClick={() => {
                              if (isMobile) setOpenMobile(false);
                            }}
                            className="flex items-center gap-3 text-sidebar-foreground/80 hover:text-sidebar-foreground hover:bg-sidebar-accent/50"
                            activeClassName="bg-sidebar-accent text-sidebar-accent-foreground font-medium"
                          >
                            <item.icon className="h-4 w-4 shrink-0" />
                            {!isCollapsed && <span>{item.title}</span>}
                          </NavLink>
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                    ))}
                  </SidebarMenu>
                </SidebarGroupContent>
              </CollapsibleContent>
            </SidebarGroup>
          </Collapsible>
        ))}
      </SidebarContent>

      <SidebarFooter className="border-t border-sidebar-border p-4">
        {!isCollapsed && (
          <div className="text-xs text-sidebar-muted text-center">
            © 2025 Purple Edu
          </div>
        )}
      </SidebarFooter>
    </Sidebar>
  );
};
