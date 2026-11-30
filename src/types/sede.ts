export interface Sede {
  id: string;
  nome: string;
  codigo?: string;
  tipo: 'Matriz' | 'Filial';
  endereco?: string;
  cidade?: string;
  estado?: string;
  telefone?: string;
  email?: string;
  responsavel?: string; // Nome do diretor ou coordenador responsável da sede
  is_ativa: boolean;
  capacidadeAlunos?: number;
  dataCriacao?: string;
}

export const DEFAULT_SEDES: Sede[] = [
  {
    id: 'sede-1',
    nome: 'Sede 1',
    codigo: 'S1',
    tipo: 'Matriz',
    endereco: '',
    cidade: '',
    estado: '',
    telefone: '',
    responsavel: '',
    is_ativa: true,
    capacidadeAlunos: 500,
    dataCriacao: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'sede-2',
    nome: 'Sede 2',
    codigo: 'S2',
    tipo: 'Filial',
    endereco: '',
    cidade: '',
    estado: '',
    telefone: '',
    responsavel: '',
    is_ativa: true,
    capacidadeAlunos: 300,
    dataCriacao: '2026-01-01T00:00:00.000Z',
  },
];
