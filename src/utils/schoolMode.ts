/**
 * Módulos visíveis quando a escola está configurada no "Modo Apenas Pedagógico" (padrão).
 * Neste modo, a gestão de Equipe (do Administrativo) é exibida como aba dentro de Usuários.
 */
export const PEDAGOGICAL_ONLY_MODULES = [
  'dashboard',
  'alunos',
  'pedagogico',
  'usuarios',
  'relatorios',
  'configuracoes',
] as const;

const PEDAGOGICAL_ONLY_SET = new Set<string>(PEDAGOGICAL_ONLY_MODULES);

/**
 * Retorna true se a escola está no "Modo Apenas Pedagógico".
 * Por padrão (quando não configurado explicitamente como false), toda escola inicia em Modo Pedagógico.
 */
export function isPedagogicalOnlyMode(
  schoolSettings?: Record<string, unknown> | null
): boolean {
  if (schoolSettings && typeof schoolSettings.pedagogical_only === 'boolean') {
    return schoolSettings.pedagogical_only;
  }
  return true;
}

/**
 * Verifica se um módulo da barra lateral é permitido no modo atual da escola.
 */
export function isModuleAllowedInSchoolMode(
  moduleId: string,
  schoolSettings?: Record<string, unknown> | null
): boolean {
  if (!isPedagogicalOnlyMode(schoolSettings)) return true;
  return PEDAGOGICAL_ONLY_SET.has(moduleId);
}

/**
 * Resolve a visão do Dashboard respeitando o Modo Apenas Pedagógico.
 * No modo pedagógico, sempre força a visão 'teacher' (Painel Pedagógico),
 * ocultando indicadores financeiros e executivos.
 */
export function resolveDashboardViewForSchoolMode<T extends 'general' | 'teacher' | 'secretary'>(
  requestedView: T,
  schoolSettings?: Record<string, unknown> | null
): 'general' | 'teacher' | 'secretary' {
  if (isPedagogicalOnlyMode(schoolSettings)) {
    return 'teacher';
  }
  return requestedView;
}
