import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_SEDES } from '../types/sede';
import { getSchoolStorageKey } from '../lib/cloudState';
import {
  OPERATIONAL_DATA_KEYS,
  OPERATIONAL_OBJECT_KEYS,
  PRESERVED_CONFIG_KEYS,
  sanitizeDefaultSedes,
} from '../utils/schoolReset';
import {
  PEDAGOGICAL_ONLY_MODULES,
  isPedagogicalOnlyMode,
  isModuleAllowedInSchoolMode,
  resolveDashboardViewForSchoolMode,
} from '../utils/schoolMode';

describe('Isolamento Multi-Escola, Sedes Padrão (Sede 1 / Sede 2), Limpeza Operacional e Modo Pedagógico', () => {
  describe('Sedes Padrão (Sede 1 e Sede 2)', () => {
    it('deve gerar por padrão apenas Sede 1 e Sede 2 sem nomes da escola teste', () => {
      assert.equal(DEFAULT_SEDES.length, 2);
      assert.equal(DEFAULT_SEDES[0].nome, 'Sede 1');
      assert.equal(DEFAULT_SEDES[0].tipo, 'Matriz');
      assert.equal(DEFAULT_SEDES[1].nome, 'Sede 2');
      assert.equal(DEFAULT_SEDES[1].tipo, 'Filial');

      const serialized = JSON.stringify(DEFAULT_SEDES).toLowerCase();
      assert.equal(serialized.includes('papagaio'), false);
      assert.equal(serialized.includes('senador'), false);
    });

    it('deve higienizar sedes legadas da escola teste para Sede 1 / Sede 2 preservando nomes editados pelo usuário', () => {
      const higienizadas = sanitizeDefaultSedes([
        { id: 'sede-matriz', nome: 'Sede Principal (Papagaio)', tipo: 'Matriz', is_ativa: true },
        { id: 'sede-senador', nome: 'Sede Senador', tipo: 'Filial', is_ativa: true },
      ]);
      assert.equal(higienizadas[0].nome, 'Sede 1');
      assert.equal(higienizadas[1].nome, 'Sede 2');

      const customizadas = sanitizeDefaultSedes([
        { id: 'sede-1', nome: 'Unidade Centro', tipo: 'Matriz', is_ativa: true },
        { id: 'sede-2', nome: 'Unidade Zona Sul', tipo: 'Filial', is_ativa: true },
      ]);
      assert.equal(customizadas[0].nome, 'Unidade Centro');
      assert.equal(customizadas[1].nome, 'Unidade Zona Sul');
    });
  });

  describe('Isolamento Multi-Escola & Limpeza Operacional', () => {
    it('deve isolar todas as chaves operacionais por schoolId sem colisões entre escolas', () => {
      const kA = getSchoolStorageKey('escolinha_alunos', 'escola-A');
      const kB = getSchoolStorageKey('escolinha_alunos', 'escola-B');
      assert.notEqual(kA, kB);
    });

    it('deve apagar alunos, turmas, planejamentos, presenças e valores recebidos preservando estritamente todas as configurações do sistema', () => {
      const opSet = new Set<string>(OPERATIONAL_DATA_KEYS);
      const opObjSet = new Set<string>(OPERATIONAL_OBJECT_KEYS);
      assert.ok(opSet.has('escolinha_alunos'));
      assert.ok(opSet.has('escolinha_turmas_v3'));
      assert.ok(opSet.has('escolinha_turmas_pedagogico_v1'));
      assert.ok(opSet.has('escolinha_mensalidades'));
      assert.ok(opSet.has('escolinha_lancamentos'));
      assert.ok(opSet.has('escolinha_lancamentos_v2'));
      assert.ok(opSet.has('escolinha_planos_aula_v1'));
      assert.ok(opSet.has('escolinha_professor_atividades_v1'));
      assert.ok(opSet.has('escolinha_ocorrencias_pedagogicas_v2'));
      assert.ok(opObjSet.has('escolinha_diario_presencas_v2'));

      for (const configKey of PRESERVED_CONFIG_KEYS) {
        assert.equal(
          opSet.has(configKey) || opObjSet.has(configKey),
          false,
          `A chave de configuração "${configKey}" não pode estar na lista de exclusão operacional`
        );
      }
    });
  });

  describe('Modo Apenas Pedagógico (SuperAdmin)', () => {
    it('deve adotar Modo Apenas Pedagógico como padrão quando não configurado', () => {
      assert.equal(isPedagogicalOnlyMode(undefined), true);
      assert.equal(isPedagogicalOnlyMode(null), true);
      assert.equal(isPedagogicalOnlyMode({}), true);
      assert.equal(isPedagogicalOnlyMode({ pedagogical_only: true }), true);
      assert.equal(isPedagogicalOnlyMode({ pedagogical_only: false }), false);
    });

    it('deve permitir apenas Dashboard, Alunos, Pedagógico, Usuários, Relatórios e Configurações no Modo Pedagógico', () => {
      for (const mod of PEDAGOGICAL_ONLY_MODULES) {
        assert.equal(isModuleAllowedInSchoolMode(mod, { pedagogical_only: true }), true);
      }

      const bloqueados = ['mensagens', 'comercial', 'estoque', 'administrativo', 'financeiro'];
      for (const mod of bloqueados) {
        assert.equal(isModuleAllowedInSchoolMode(mod, { pedagogical_only: true }), false);
        assert.equal(isModuleAllowedInSchoolMode(mod, { pedagogical_only: false }), true);
      }
    });

    it('deve forçar o Dashboard Pedagógico (teacher) no Modo Pedagógico e liberar demais visões no Modo Completo', () => {
      assert.equal(resolveDashboardViewForSchoolMode('general', undefined), 'teacher');
      assert.equal(resolveDashboardViewForSchoolMode('general', { pedagogical_only: true }), 'teacher');
      assert.equal(resolveDashboardViewForSchoolMode('secretary', { pedagogical_only: true }), 'teacher');
      assert.equal(resolveDashboardViewForSchoolMode('general', { pedagogical_only: false }), 'general');
      assert.equal(resolveDashboardViewForSchoolMode('secretary', { pedagogical_only: false }), 'secretary');
    });
  });
});
