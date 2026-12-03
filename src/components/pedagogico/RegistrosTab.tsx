import { useMemo, useState, useRef, useEffect } from 'react';
import { runInBackground } from '@/lib/backgroundUploads';
import { getSchoolStorageKey } from '@/lib/cloudState';
import { driveAction } from '@/lib/googleDrive';
import { uploadToDrive } from '@/lib/driveUpload';
import type { Json } from '@/integrations/supabase/types';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { useLocalStorage } from '@/hooks/useLocalStorage';
import { DEFAULT_TURMAS_PEDAGOGICO, TurmaPedagogica } from '@/types/pedagogico';
import { useGoogleDriveStatus } from '@/components/settings/GoogleDriveSettings';
import {
  ArquivoRegistro,
  RegistroAlbum,
  definirCapaDoAlbum,
  getCapaDoAlbum,
  getDriveDownloadUrl,
  getDrivePreviewUrl,
  getDriveThumbnailUrl,
  isVideoArquivo,
  mesclarArquivosNoAlbum,
  removerArquivoDoAlbum,
  resumirContagemAlbuns,
} from '@/utils/registrosAlbuns';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Card, CardContent } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  Film,
  FolderOpen,
  Image as ImageIcon,
  Loader2,
  Pencil,
  Plus,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { toast } from 'sonner';

const formatSize = (b: number) =>
  b > 1e9 ? `${(b / 1e9).toFixed(1)} GB` : b > 1e6 ? `${(b / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`;

const iniciarDownloadArquivo = (arquivo: ArquivoRegistro) => {
  const url = getDriveDownloadUrl(arquivo.drive_file_id);
  const a = document.createElement('a');
  a.href = url;
  a.download = arquivo.nome || 'arquivo';
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  toast.info(`Download iniciado: ${arquivo.nome}`);
};

const DriveThumbnail: React.FC<{
  arquivo: ArquivoRegistro | null;
  alt: string;
  width?: number;
  className?: string;
}> = ({ arquivo, alt, width = 800, className = 'w-full h-full object-cover' }) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [arquivo?.drive_file_id]);

  if (!arquivo || failed) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center bg-slate-100 text-slate-400 gap-1.5">
        {isVideoArquivo(arquivo) ? <Film size={32} /> : <ImageIcon size={32} />}
        <span className="text-[11px] font-medium px-2 text-center truncate max-w-full">
          {arquivo ? (isVideoArquivo(arquivo) ? 'Vídeo do álbum' : arquivo.nome) : 'Sem capa'}
        </span>
      </div>
    );
  }

  return (
    <img
      src={getDriveThumbnailUrl(arquivo.drive_file_id, width)}
      alt={alt}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
};

export const RegistrosTab = () => {
  const { user, profile, school, roles } = useAuth();
  const schoolId = school?.id ?? profile?.school_id ?? null;
  const qc = useQueryClient();
  const [todasTurmas] = useLocalStorage<TurmaPedagogica[]>(
    'escolinha_turmas_pedagogico_v1',
    DEFAULT_TURMAS_PEDAGOGICO
  );
  const [employees] = useLocalStorage<any[]>('escolinha_employees_v2', []);

  const isManager =
    roles.some((r) => r === 'director' || r === 'admin') ||
    user?.email === 'super@purpple.com' ||
    user?.email === 'sport@gmail.com' ||
    (user?.user_metadata as any)?.is_super_admin === true ||
    (user?.user_metadata as any)?.role === 'superadmin';

  const isOnlyTeacher = roles.includes('teacher') && !isManager;

  const turmas = useMemo(() => {
    if (!isOnlyTeacher) return todasTurmas;
    const nome = (profile?.full_name || '').trim().toLowerCase();
    const email = (user?.email || '').trim().toLowerCase();
    const myEmployeeIds = employees
      .filter(
        (e) =>
          (user?.id && e.userId === user.id) ||
          (email && String(e.userEmail || e.email || '').toLowerCase() === email) ||
          (nome && String(e.name || e.nome || e.userName || '').trim().toLowerCase() === nome)
      )
      .map((e) => e.id);
    const ids = [user?.id, profile?.id, ...myEmployeeIds].filter(Boolean).map(String);
    const isMe = (id?: string, n?: string) =>
      (!!id && ids.includes(String(id))) || (!!nome && (n || '').trim().toLowerCase() === nome);
    return todasTurmas.filter(
      (t) =>
        isMe(t.professorRegenteId, t.professorRegenteNome) ||
        Object.values(t.gradeHoraria?.slots ?? {}).some(
          (s: any) =>
            isMe(s?.professorId, s?.professorNome) ||
            (s?.subSlots ?? s?.aulas ?? []).some?.((x: any) => isMe(x?.professorId, x?.professorNome))
        )
    );
  }, [todasTurmas, employees, isOnlyTeacher, user?.email, user?.id, profile?.id, profile?.full_name]);

  const { data: drive } = useGoogleDriveStatus();

  const [filtroTurma, setFiltroTurma] = useState('all');
  const [busca, setBusca] = useState('');
  const [openNovo, setOpenNovo] = useState(false);
  const [albumAbertoId, setAlbumAbertoId] = useState<string | null>(null);
  const [albumEditando, setAlbumEditando] = useState<RegistroAlbum | null>(null);

  const { data: registros = [], isLoading, error: recordsError } = useQuery({
    queryKey: ['pedagogico-registros', schoolId],
    enabled: !!schoolId,
    queryFn: async () => {
      if (!schoolId) return [];
      const { data, error } = await supabase
        .from('pedagogico_registros')
        .select('*')
        .eq('school_id', schoolId)
        .order('data_registro', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(200);
      if (error) throw error;
      return (data ?? []) as unknown as RegistroAlbum[];
    },
  });

  const filtrados = useMemo(() => {
    const q = busca.trim().toLowerCase();
    return registros.filter(
      (r) =>
        (filtroTurma === 'all' || r.turma_id === filtroTurma) &&
        (!q ||
          r.titulo.toLowerCase().includes(q) ||
          (r.tags || []).some((t) => t.toLowerCase().includes(q)) ||
          (r.descricao ?? '').toLowerCase().includes(q))
    );
  }, [registros, filtroTurma, busca]);

  const resumo = useMemo(() => resumirContagemAlbuns(filtrados), [filtrados]);
  const albumAberto = useMemo(
    () => registros.find((r) => r.id === albumAbertoId) || null,
    [registros, albumAbertoId]
  );

  const canEditAlbum = (r: RegistroAlbum) => isManager || r.professor_id === user?.id;

  const excluir = async (id: string, titulo: string) => {
    if (!confirm(`Excluir o álbum "${titulo}"? Os arquivos permanecem salvos no Google Drive.`)) return;
    const { error } = await supabase.from('pedagogico_registros').delete().eq('id', id);
    if (error) return toast.error('Sem permissão para excluir este álbum.');
    if (albumAbertoId === id) setAlbumAbertoId(null);
    toast.success('Álbum excluído.');
    qc.invalidateQueries({ queryKey: ['pedagogico-registros'] });
  };

  return (
    <div className="space-y-4">
      {drive && !drive.connected && (
        <div className="rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm">
          O Google Drive da escola ainda não foi conectado. A direção precisa conectá-lo em Configurações → Pedagógico → Google Drive.
        </div>
      )}

      {/* Barra Superior: Quantidade de Álbuns + Filtros + Novo Álbum */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-purple-50 border border-purple-100 flex items-center justify-center shrink-0">
              <FolderOpen className="h-5 w-5 text-purple-600" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base font-bold text-slate-800">Álbuns de Registros</h2>
                <Badge className="bg-purple-100 text-purple-800 border-purple-200 hover:bg-purple-100 font-semibold">
                  {resumo.totalAlbuns} {resumo.totalAlbuns === 1 ? 'álbum' : 'álbuns'}
                </Badge>
              </div>
              <p className="text-xs text-slate-500">
                Clique em um álbum para visualizar todas as fotos e baixar apenas as que desejar.
              </p>
            </div>
          </div>

          <Button
            onClick={() => setOpenNovo(true)}
            disabled={!drive?.connected}
            className="bg-purple-600 hover:bg-purple-700 text-white shrink-0"
          >
            <Plus size={16} className="mr-1.5" /> Novo álbum
          </Button>
        </div>

        <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-slate-100">
          <Select value={filtroTurma} onValueChange={setFiltroTurma}>
            <SelectTrigger className="w-full sm:w-52 h-9 text-xs">
              <SelectValue placeholder="Turma" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todas as turmas</SelectItem>
              {turmas.map((t) => (
                <SelectItem key={t.id} value={t.id}>
                  {t.nome}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Input
            placeholder="Buscar álbum por título ou etiqueta..."
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            className="h-9 text-xs sm:max-w-sm"
          />
        </div>
      </div>

      {/* Grade de Álbuns: Exibe APENAS Foto de Capa e Metadados */}
      {recordsError ? (
        <p className="text-destructive text-sm">Não foi possível carregar os álbuns de registros.</p>
      ) : isLoading ? (
        <div className="py-12 flex justify-center">
          <Loader2 className="animate-spin text-muted-foreground" />
        </div>
      ) : filtrados.length === 0 ? (
        <div className="text-center py-14 bg-white rounded-xl border border-dashed text-muted-foreground space-y-2">
          <Camera className="mx-auto h-9 w-9 text-slate-300" />
          <p className="font-semibold text-slate-700 text-sm">Nenhum álbum encontrado.</p>
          <p className="text-xs text-slate-400">
            Crie um novo álbum para organizar fotos e vídeos das atividades da escola.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtrados.map((r) => {
            const capa = getCapaDoAlbum(r.arquivos);
            const qtdArquivos = r.arquivos?.length || 0;
            const podeEditar = canEditAlbum(r);

            return (
              <Card
                key={r.id}
                onClick={() => setAlbumAbertoId(r.id)}
                className="group overflow-hidden border-slate-200 hover:border-purple-300 hover:shadow-md transition-all cursor-pointer flex flex-col bg-white"
              >
                {/* Apenas a Foto de Capa */}
                <div className="relative w-full aspect-[16/10] bg-slate-100 overflow-hidden border-b border-slate-100">
                  <DriveThumbnail
                    arquivo={capa}
                    alt={`Capa do álbum ${r.titulo}`}
                    width={800}
                    className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
                  />

                  <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                    <Badge className="bg-slate-900/75 text-white border-0 backdrop-blur-xs text-[11px] font-medium">
                      <ImageIcon size={11} className="mr-1" />
                      {qtdArquivos} {qtdArquivos === 1 ? 'item' : 'itens'}
                    </Badge>
                  </div>

                  {podeEditar && (
                    <div
                      className="absolute top-2 right-2 flex items-center gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <Button
                        type="button"
                        size="icon"
                        variant="secondary"
                        className="h-7 w-7 bg-white/95 hover:bg-white text-slate-700 shadow-xs"
                        title="Editar álbum (inserir ou remover fotos)"
                        onClick={() => setAlbumEditando(r)}
                      >
                        <Pencil size={13} />
                      </Button>
                      <Button
                        type="button"
                        size="icon"
                        variant="secondary"
                        className="h-7 w-7 bg-white/95 hover:bg-rose-50 text-rose-600 shadow-xs"
                        title="Excluir álbum"
                        onClick={() => excluir(r.id, r.titulo)}
                      >
                        <Trash2 size={13} />
                      </Button>
                    </div>
                  )}
                </div>

                <CardContent className="p-3.5 space-y-1.5 flex-1 flex flex-col justify-between">
                  <div>
                    <h3 className="font-semibold text-sm text-slate-800 group-hover:text-purple-700 transition-colors line-clamp-1">
                      {r.titulo}
                    </h3>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {r.turma_nome} · {new Date(r.data_registro + 'T12:00:00').toLocaleDateString('pt-BR')}
                    </p>
                  </div>

                  {r.tags && r.tags.length > 0 && (
                    <div className="flex flex-wrap gap-1 pt-1">
                      {r.tags.slice(0, 3).map((t) => (
                        <Badge key={t} variant="secondary" className="text-[10px] font-normal">
                          #{t}
                        </Badge>
                      ))}
                      {r.tags.length > 3 && (
                        <Badge variant="outline" className="text-[10px] text-slate-500">
                          +{r.tags.length - 3}
                        </Badge>
                      )}
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Modal: Criar Novo Álbum */}
      <NovoRegistroDialog
        open={openNovo}
        onOpenChange={setOpenNovo}
        schoolId={schoolId}
        turmas={turmas}
        onSaved={() => qc.invalidateQueries({ queryKey: ['pedagogico-registros'] })}
      />

      {/* Modal: Visualizador do Álbum (Ver Fotos + Download Sob Demanda) */}
      <AlbumViewerDialog
        album={albumAberto}
        onClose={() => setAlbumAbertoId(null)}
        canEdit={albumAberto ? canEditAlbum(albumAberto) : false}
        onEdit={(album) => setAlbumEditando(album)}
      />

      {/* Modal: Editar Álbum (Inserir, Remover Fotos e Definir Capa) */}
      <EditarAlbumDialog
        album={albumEditando}
        onClose={() => setAlbumEditando(null)}
        schoolId={schoolId}
        turmas={turmas}
        driveConnected={Boolean(drive?.connected)}
        onSaved={() => qc.invalidateQueries({ queryKey: ['pedagogico-registros'] })}
      />
    </div>
  );
};

/* ======================= VISUALIZADOR DO ÁLBUM (GALERIA + LIGHTBOX + DOWNLOAD) ======================= */
const AlbumViewerDialog = ({
  album,
  onClose,
  canEdit,
  onEdit,
}: {
  album: RegistroAlbum | null;
  onClose: () => void;
  canEdit: boolean;
  onEdit: (album: RegistroAlbum) => void;
}) => {
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  useEffect(() => {
    setLightboxIndex(null);
  }, [album?.id]);

  if (!album) return null;

  const arquivos = album.arquivos || [];
  const ativo = lightboxIndex !== null ? arquivos[lightboxIndex] ?? null : null;

  return (
    <Dialog open={Boolean(album)} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-5xl max-h-[92vh] flex flex-col p-0 overflow-hidden">
        <DialogHeader className="px-6 pt-5 pb-3 border-b bg-slate-50/70">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pr-6">
            <div>
              <DialogTitle className="text-lg font-bold text-slate-900">{album.titulo}</DialogTitle>
              <DialogDescription className="text-xs mt-0.5">
                {album.turma_nome} · {new Date(album.data_registro + 'T12:00:00').toLocaleDateString('pt-BR')}
                {album.professor_nome ? ` · ${album.professor_nome}` : ''} · {arquivos.length}{' '}
                {arquivos.length === 1 ? 'foto/vídeo' : 'fotos/vídeos'}
              </DialogDescription>
            </div>
            {canEdit && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-8 text-xs border-purple-200 text-purple-700 hover:bg-purple-50 shrink-0"
                onClick={() => onEdit(album)}
              >
                <Pencil size={13} className="mr-1.5" /> Editar álbum
              </Button>
            )}
          </div>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
          {album.descricao && (
            <p className="text-sm text-slate-700 whitespace-pre-line bg-slate-50 p-3 rounded-lg border border-slate-200/80">
              {album.descricao}
            </p>
          )}

          {album.tags && album.tags.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {album.tags.map((t) => (
                <Badge key={t} variant="secondary" className="text-xs">
                  #{t}
                </Badge>
              ))}
            </div>
          )}

          {/* Lightbox inline quando uma foto/vídeo é clicada */}
          {ativo && lightboxIndex !== null ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-100 px-3 py-2 rounded-lg border border-slate-200">
                <div className="flex items-center gap-2 min-w-0">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 text-xs bg-white"
                    onClick={() => setLightboxIndex(null)}
                  >
                    ← Voltar à galeria
                  </Button>
                  <span className="text-xs font-semibold text-slate-700 truncate">
                    {lightboxIndex + 1}/{arquivos.length} — {ativo.nome}
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    size="icon"
                    variant="outline"
                    className="h-7 w-7 bg-white"
                    disabled={lightboxIndex <= 0}
                    onClick={() => setLightboxIndex((i) => (i !== null && i > 0 ? i - 1 : i))}
                    title="Anterior"
                  >
                    <ChevronLeft size={15} />
                  </Button>
                  <Button
                    type="button"
                    size="icon"
                    variant="outline"
                    className="h-7 w-7 bg-white"
                    disabled={lightboxIndex >= arquivos.length - 1}
                    onClick={() =>
                      setLightboxIndex((i) => (i !== null && i < arquivos.length - 1 ? i + 1 : i))
                    }
                    title="Próxima"
                  >
                    <ChevronRight size={15} />
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    className="h-7 text-xs bg-purple-600 hover:bg-purple-700 text-white gap-1"
                    onClick={() => iniciarDownloadArquivo(ativo)}
                  >
                    <Download size={13} /> Baixar
                  </Button>
                </div>
              </div>

              <div className="w-full aspect-video max-h-[62vh] bg-slate-950 rounded-xl overflow-hidden border border-slate-200">
                <iframe
                  key={ativo.drive_file_id}
                  title={ativo.nome}
                  src={getDrivePreviewUrl(ativo.drive_file_id)}
                  className="w-full h-full border-0"
                  allow="fullscreen"
                />
              </div>
            </div>
          ) : arquivos.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-400 border border-dashed rounded-xl">
              Este álbum não possui fotos ou vídeos no momento.
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
              {arquivos.map((arq, idx) => (
                <div
                  key={arq.drive_file_id}
                  className="group rounded-xl border border-slate-200 overflow-hidden bg-white hover:border-purple-300 hover:shadow-sm transition-all flex flex-col"
                >
                  <button
                    type="button"
                    onClick={() => setLightboxIndex(idx)}
                    className="relative aspect-square w-full bg-slate-100 overflow-hidden text-left focus:outline-none"
                    title="Clique para ampliar a visualização"
                  >
                    <DriveThumbnail arquivo={arq} alt={arq.nome} width={480} />
                    {idx === 0 && (
                      <Badge className="absolute top-2 left-2 bg-purple-600/90 text-white border-0 text-[10px]">
                        Capa
                      </Badge>
                    )}
                    {isVideoArquivo(arq) && (
                      <Badge className="absolute top-2 right-2 bg-slate-900/80 text-white border-0 text-[10px] gap-1">
                        <Film size={10} /> Vídeo
                      </Badge>
                    )}
                    <div className="absolute inset-0 bg-slate-900/0 group-hover:bg-slate-900/20 transition-colors flex items-center justify-center">
                      <span className="opacity-0 group-hover:opacity-100 transition-opacity bg-white/95 text-slate-800 text-[11px] font-semibold px-2.5 py-1 rounded-full shadow-xs flex items-center gap-1">
                        <Eye size={12} /> Ver
                      </span>
                    </div>
                  </button>

                  <div className="p-2 flex items-center justify-between gap-1.5 border-t border-slate-100">
                    <span className="text-[11px] text-slate-600 truncate" title={arq.nome}>
                      {arq.nome}
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-6 px-2 text-[10px] text-purple-700 border-purple-200 hover:bg-purple-50 shrink-0 gap-1"
                      onClick={() => iniciarDownloadArquivo(arq)}
                      title={`Baixar ${arq.nome}`}
                    >
                      <Download size={11} /> Baixar
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <DialogFooter className="px-6 py-3 border-t bg-slate-50/70">
          <Button type="button" variant="outline" onClick={onClose}>
            Fechar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

/* ======================= EDITAR ÁLBUM (DADOS + INSERIR / REMOVER FOTOS + CAPA) ======================= */
const EditarAlbumDialog = ({
  album,
  onClose,
  schoolId,
  turmas,
  driveConnected,
  onSaved,
}: {
  album: RegistroAlbum | null;
  onClose: () => void;
  schoolId: string | null;
  turmas: TurmaPedagogica[];
  driveConnected: boolean;
  onSaved: () => void;
}) => {
  const [turmaId, setTurmaId] = useState('');
  const [titulo, setTitulo] = useState('');
  const [descricao, setDescricao] = useState('');
  const [data, setData] = useState('');
  const [tagInput, setTagInput] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [arquivosAtuais, setArquivosAtuais] = useState<ArquivoRegistro[]>([]);
  const [novosArquivos, setNovosArquivos] = useState<File[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!album) return;
    setTurmaId(album.turma_id === 'geral' ? '' : album.turma_id);
    setTitulo(album.titulo || '');
    setDescricao(album.descricao || '');
    setData(album.data_registro || new Date().toISOString().slice(0, 10));
    setTags(album.tags ? [...album.tags] : []);
    setTagInput('');
    setArquivosAtuais(album.arquivos ? [...album.arquivos] : []);
    setNovosArquivos([]);
  }, [album]);

  if (!album) return null;

  const addTag = () => {
    const t = tagInput.trim().replace(/^#/, '');
    if (t && !tags.includes(t)) setTags([...tags, t]);
    setTagInput('');
  };

  const handleSave = async () => {
    if (!schoolId) return toast.error('Escola não identificada.');
    if (!titulo.trim()) return toast.error('Informe o título do álbum.');
    if (!data) return toast.error('Informe a data do álbum.');
    if (arquivosAtuais.length === 0 && novosArquivos.length === 0) {
      return toast.error('Mantenha ou adicione pelo menos uma foto ou vídeo no álbum.');
    }
    if (novosArquivos.length > 0 && !driveConnected) {
      return toast.error('Conecte o Google Drive para enviar novas fotos.');
    }
    if (novosArquivos.some((f) => !/^(image|video)\//.test(f.type) || !f.size)) {
      return toast.error('Selecione apenas fotos e vídeos não vazios.');
    }

    const turma = turmas.find((t) => t.id === turmaId) ?? { id: 'geral', nome: 'Geral' };
    const finalTag = tagInput.trim().replace(/^#/, '');
    const finalTags = finalTag && !tags.includes(finalTag) ? [...tags, finalTag] : tags;
    const jobTitulo = titulo.trim();
    const jobDesc = descricao.trim() || null;

    // Caso não haja novos uploads, atualiza diretamente no Supabase
    if (novosArquivos.length === 0) {
      setSaving(true);
      try {
        const { error } = await supabase
          .from('pedagogico_registros')
          .update({
            turma_id: turma.id,
            turma_nome: turma.nome,
            titulo: jobTitulo,
            descricao: jobDesc,
            tags: finalTags,
            data_registro: data,
            arquivos: arquivosAtuais as unknown as Json,
          })
          .eq('id', album.id)
          .eq('school_id', schoolId);

        if (error) throw error;
        toast.success('Álbum atualizado com sucesso!');
        onSaved();
        onClose();
      } catch (e) {
        toast.error(`Não foi possível atualizar o álbum: ${e instanceof Error ? e.message : 'sem permissão'}`);
      } finally {
        setSaving(false);
      }
      return;
    }

    // Com novas fotos/vídeos: envia em segundo plano para o Google Drive da escola e atualiza o álbum
    const albumId = album.id;
    const existingFiles = [...arquivosAtuais];
    const filesToUpload = [...novosArquivos];
    const existingFolderId = arquivosAtuais.find((a) => a.folder_id)?.folder_id;

    const sedeId = (() => {
      try {
        return JSON.parse(
          localStorage.getItem(getSchoolStorageKey('escolinha_active_sede_id', schoolId)) || '"todas"'
        );
      } catch {
        return 'todas';
      }
    })();
    const sedeNome = (() => {
      try {
        return (
          JSON.parse(
            localStorage.getItem(getSchoolStorageKey('escolinha_sedes', schoolId)) || '[]'
          ) as { id: string; nome: string }[]
        ).find((s) => s.id === sedeId)?.nome;
      } catch {
        return undefined;
      }
    })();

    onClose();
    toast.info('Enviando novas fotos em segundo plano. Pode continuar usando o sistema.');

    runInBackground(`Atualizando "${jobTitulo}"`, async (setPct) => {
      try {
        const enviados: ArquivoRegistro[] = [];
        let registroFolderId: string | undefined = existingFolderId;

        for (let i = 0; i < filesToUpload.length; i++) {
          const f = filesToUpload[i];
          const sess = await driveAction<{ upload_url: string; folder_id?: string }>({
            action: 'upload-session',
            registro_titulo: jobTitulo,
            registro_folder_id: registroFolderId,
            turma_id: turma.id,
            turma_nome: turma.nome,
            sede_id: sedeNome ? sedeId : 'geral',
            sede_nome: sedeNome || 'Todas as Sedes',
            file_name: f.name,
            mime_type: f.type,
            size: f.size,
            origin: window.location.origin,
          });
          registroFolderId = sess.folder_id || registroFolderId;
          const result = await uploadToDrive(sess.upload_url, f, (p) =>
            setPct(((i + p / 100) / filesToUpload.length) * 100)
          );
          enviados.push({
            drive_file_id: result.id,
            nome: result.name || f.name,
            mime_type: result.mimeType || f.type,
            tamanho_bytes: f.size,
            web_view_link: result.webViewLink || `https://drive.google.com/file/d/${result.id}/view`,
            folder_id: registroFolderId,
          });
        }

        const arquivosFinais = mesclarArquivosNoAlbum(existingFiles, enviados);
        const { error } = await supabase
          .from('pedagogico_registros')
          .update({
            turma_id: turma.id,
            turma_nome: turma.nome,
            titulo: jobTitulo,
            descricao: jobDesc,
            tags: finalTags,
            data_registro: data,
            arquivos: arquivosFinais as unknown as Json,
          })
          .eq('id', albumId)
          .eq('school_id', schoolId);

        if (error) throw error;
        toast.success(`Álbum "${jobTitulo}" atualizado com ${enviados.length} nova(s) mídia(s)!`);
        onSaved();
      } catch (e) {
        toast.error(
          `Falha ao atualizar "${jobTitulo}": ${e instanceof Error ? e.message : 'erro'}`
        );
      }
    });
  };

  return (
    <Dialog open={Boolean(album)} onOpenChange={(o) => !saving && !o && onClose()}>
      <DialogContent className="max-w-2xl max-h-[90dvh] flex flex-col p-0 overflow-hidden">
        <DialogHeader className="px-6 pt-5 pb-3 border-b bg-slate-50/70 shrink-0">
          <DialogTitle className="flex items-center gap-2">
            <Pencil className="h-4 w-4 text-purple-600" />
            Editar Álbum
          </DialogTitle>
          <DialogDescription className="text-xs">
            Altere informações, adicione novas fotos, troque a foto de capa ou remova mídias do álbum.
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 min-h-0 overflow-y-auto px-6 py-4">
          <fieldset disabled={saving} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label className="text-xs font-semibold">Turma</Label>
              <Select
                value={turmaId || 'geral'}
                onValueChange={(id) => setTurmaId(id === 'geral' ? '' : id)}
              >
                <SelectTrigger className="h-8 text-xs">
                  <SelectValue placeholder="Geral" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="geral">Geral (sem turma)</SelectItem>
                  {turmas.map((t) => (
                    <SelectItem key={t.id} value={t.id}>
                      {t.nome}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-semibold">Data</Label>
              <Input
                type="date"
                value={data}
                onChange={(e) => setData(e.target.value)}
                className="h-8 text-xs"
              />
            </div>
          </div>

          <div className="space-y-1">
            <Label className="text-xs font-semibold">Título do Álbum *</Label>
            <Input
              value={titulo}
              onChange={(e) => setTitulo(e.target.value)}
              maxLength={200}
              className="h-8 text-xs"
            />
          </div>

          <div className="space-y-1">
            <Label className="text-xs font-semibold">Descrição</Label>
            <Textarea
              value={descricao}
              onChange={(e) => setDescricao(e.target.value)}
              rows={2}
              className="text-xs"
            />
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs font-semibold">Etiquetas</Label>
            <div className="flex gap-2">
              <Input
                value={tagInput}
                onChange={(e) => setTagInput(e.target.value)}
                placeholder="ex.: artes"
                className="h-8 text-xs"
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ',') {
                    e.preventDefault();
                    addTag();
                  }
                }}
              />
              <Button type="button" variant="outline" size="sm" className="h-8 text-xs" onClick={addTag}>
                Adicionar
              </Button>
            </div>
            {tags.length > 0 && (
              <div className="flex flex-wrap gap-1 pt-1">
                {tags.map((t) => (
                  <Badge key={t} variant="secondary" className="gap-1 text-xs">
                    #{t}
                    <X
                      size={12}
                      className="cursor-pointer"
                      onClick={() => setTags(tags.filter((x) => x !== t))}
                    />
                  </Badge>
                ))}
              </div>
            )}
          </div>

          {/* Inserir Novas Fotos e Vídeos (em destaque acima da galeria existente) */}
          <div className="space-y-2 pt-2 border-t border-slate-100">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                <Upload size={14} className="text-purple-600" />
                Adicionar novas fotos ou vídeos
              </Label>
              <label className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold cursor-pointer shadow-xs transition-colors">
                <Plus size={14} />
                Selecionar fotos / vídeos
                <input
                  type="file"
                  multiple
                  accept="image/*,video/*"
                  className="hidden"
                  onChange={(e) => {
                    setNovosArquivos((prev) => [...prev, ...Array.from(e.target.files ?? [])]);
                    e.target.value = '';
                  }}
                />
              </label>
            </div>

            {novosArquivos.length > 0 && (
              <div className="space-y-1.5 bg-purple-50/60 border border-purple-200 rounded-lg p-2.5">
                <span className="text-[11px] font-semibold text-purple-800 block">
                  {novosArquivos.length} novo(s) arquivo(s) pronto(s) para enviar ao clicar em "Salvar alterações":
                </span>
                {novosArquivos.map((f, i) => (
                  <div key={`${f.name}-${i}`} className="flex items-center gap-2 text-xs">
                    <span className="truncate flex-1 text-slate-700">{f.name}</span>
                    <span className="text-[11px] text-slate-400">{formatSize(f.size)}</span>
                    <button
                      type="button"
                      className="text-rose-500 hover:text-rose-700"
                      onClick={() =>
                        setNovosArquivos((prev) => prev.filter((_, idx) => idx !== i))
                      }
                    >
                      <X size={13} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Fotos e Vídeos Atuais do Álbum (Definir Capa / Remover) */}
          <div className="space-y-2 pt-2 border-t border-slate-100">
            <div className="flex items-center justify-between">
              <Label className="text-xs font-bold text-slate-700">
                Fotos e vídeos no álbum ({arquivosAtuais.length})
              </Label>
              <span className="text-[11px] text-slate-400">
                Remover aqui preserva a cópia de segurança no Google Drive
              </span>
            </div>

            {arquivosAtuais.length === 0 ? (
              <p className="text-xs text-slate-400 italic py-3 text-center border border-dashed rounded-lg">
                Todas as mídias antigas foram removidas. Adicione novas fotos acima antes de salvar.
              </p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {arquivosAtuais.map((arq, idx) => (
                  <div
                    key={arq.drive_file_id}
                    className={`rounded-lg border overflow-hidden bg-white ${
                      idx === 0 ? 'border-purple-400 ring-1 ring-purple-200' : 'border-slate-200'
                    }`}
                  >
                    <div className="relative aspect-[4/3] bg-slate-100 overflow-hidden">
                      <DriveThumbnail arquivo={arq} alt={arq.nome} width={360} />
                      {idx === 0 && (
                        <Badge className="absolute top-1.5 left-1.5 bg-purple-600 text-white border-0 text-[10px]">
                          Capa atual
                        </Badge>
                      )}
                    </div>
                    <div className="p-1.5 space-y-1">
                      <p className="text-[10px] text-slate-600 truncate" title={arq.nome}>
                        {arq.nome}
                      </p>
                      <div className="flex items-center justify-between gap-1">
                        {idx !== 0 ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-6 px-1.5 text-[10px] text-purple-700 border-purple-200 hover:bg-purple-50 gap-1"
                            onClick={() =>
                              setArquivosAtuais((prev) =>
                                definirCapaDoAlbum(prev, arq.drive_file_id)
                              )
                            }
                          >
                            <Star size={10} /> Capa
                          </Button>
                        ) : (
                          <span className="text-[10px] font-semibold text-purple-700 px-1">
                            ★ Principal
                          </span>
                        )}

                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="h-6 px-1.5 text-[10px] text-rose-600 hover:bg-rose-50 gap-1"
                          onClick={() =>
                            setArquivosAtuais((prev) =>
                              removerArquivoDoAlbum(prev, arq.drive_file_id)
                            )
                          }
                        >
                          <Trash2 size={10} /> Remover
                        </Button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
          </fieldset>
        </div>

        <DialogFooter className="px-6 py-3.5 border-t bg-slate-50/70 shrink-0">
          <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
            Cancelar
          </Button>
          <Button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="bg-purple-600 hover:bg-purple-700 text-white"
          >
            {saving && <Loader2 className="mr-2 animate-spin" size={15} />}
            Salvar alterações
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

/* ======================= CRIAR NOVO ÁLBUM ======================= */
const NovoRegistroDialog = ({
  open,
  onOpenChange,
  schoolId,
  turmas,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  schoolId: string | null;
  turmas: TurmaPedagogica[];
  onSaved: () => void;
}) => {
  const { user, profile } = useAuth();
  const [turmaId, setTurmaId] = useState('');
  const [titulo, setTitulo] = useState('');
  const [descricao, setDescricao] = useState('');
  const [data, setData] = useState(new Date().toISOString().slice(0, 10));
  const [tagInput, setTagInput] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [files, setFiles] = useState<File[]>([]);
  const [progress, setProgress] = useState<Record<number, number>>({});
  const [saving, setSaving] = useState(false);
  const completed = useRef(new Map<File, ArquivoRegistro>());

  const reset = () => {
    setTurmaId('');
    setTitulo('');
    setDescricao('');
    setTags([]);
    setTagInput('');
    setFiles([]);
    setProgress({});
    completed.current.clear();
  };

  const addTag = () => {
    const t = tagInput.trim().replace(/^#/, '');
    if (t && !tags.includes(t)) setTags([...tags, t]);
    setTagInput('');
  };

  const salvar = async () => {
    if (!user || !schoolId) return toast.error('Faça login novamente para salvar.');
    const turma = turmas.find((t) => t.id === turmaId) ?? { id: 'geral', nome: 'Geral' };
    if (!titulo.trim() || files.length === 0)
      return toast.error('Informe título e pelo menos uma foto ou vídeo.');
    if (!data) return toast.error('Informe a data do álbum.');
    if (files.some((f) => !/^(image|video)\//.test(f.type) || !f.size))
      return toast.error('Selecione apenas fotos e vídeos não vazios.');
    const userId = user.id,
      profNome = profile?.full_name ?? null;
    const jobFiles = [...files],
      jobTitulo = titulo.trim(),
      jobDesc = descricao.trim() || null;
    const finalTag = tagInput.trim().replace(/^#/, '');
    const jobTags = finalTag && !tags.includes(finalTag) ? [...tags, finalTag] : tags;
    const sedeId = (() => {
      try {
        return JSON.parse(
          localStorage.getItem(getSchoolStorageKey('escolinha_active_sede_id', schoolId)) || '"todas"'
        );
      } catch {
        return 'todas';
      }
    })();
    const sedeNome = (() => {
      try {
        return (
          JSON.parse(
            localStorage.getItem(getSchoolStorageKey('escolinha_sedes', schoolId)) || '[]'
          ) as {
            id: string;
            nome: string;
          }[]
        ).find((s) => s.id === sedeId)?.nome;
      } catch {
        return undefined;
      }
    })();
    reset();
    onOpenChange(false);
    toast.info('Envio iniciado em segundo plano. Pode continuar usando o sistema.');
    runInBackground(jobTitulo, async (setPct) => {
      try {
        const arquivos: ArquivoRegistro[] = [];
        let registroFolderId: string | undefined;
        for (let i = 0; i < jobFiles.length; i++) {
          const f = jobFiles[i];
          const sess = await driveAction<{ upload_url: string; folder_id?: string }>({
            action: 'upload-session',
            registro_titulo: jobTitulo,
            registro_folder_id: registroFolderId,
            turma_id: turma.id,
            turma_nome: turma.nome,
            sede_id: sedeNome ? sedeId : 'geral',
            sede_nome: sedeNome || 'Todas as Sedes',
            file_name: f.name,
            mime_type: f.type,
            size: f.size,
            origin: window.location.origin,
          });
          registroFolderId = sess.folder_id || registroFolderId;
          const result = await uploadToDrive(sess.upload_url, f, (p) =>
            setPct(((i + p / 100) / jobFiles.length) * 100)
          );
          arquivos.push({
            drive_file_id: result.id,
            nome: result.name || f.name,
            mime_type: result.mimeType || f.type,
            tamanho_bytes: f.size,
            web_view_link: result.webViewLink || `https://drive.google.com/file/d/${result.id}/view`,
            folder_id: registroFolderId,
          });
        }
        const { error } = await supabase.from('pedagogico_registros').insert({
          school_id: schoolId,
          turma_id: turma.id,
          turma_nome: turma.nome,
          titulo: jobTitulo,
          descricao: jobDesc,
          tags: jobTags,
          data_registro: data,
          professor_id: userId,
          professor_nome: profNome,
          arquivos: arquivos as unknown as Json,
        });
        if (error) throw error;
        toast.success(`Álbum "${jobTitulo}" salvo no Google Drive!`);
        onSaved();
      } catch (e) {
        toast.error(`Falha ao enviar "${jobTitulo}": ${e instanceof Error ? e.message : 'erro'}`);
      }
    });
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !saving && onOpenChange(o)}>
      <DialogContent className="max-w-lg max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Novo álbum de registro</DialogTitle>
        </DialogHeader>
        <fieldset disabled={saving} className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <div>
              <Label>Turma (opcional)</Label>
              <Select
                value={turmaId || 'geral'}
                onValueChange={(id) => {
                  if (completed.current.size) {
                    toast.error('Conclua este álbum antes de trocar a turma.');
                    return;
                  }
                  setTurmaId(id === 'geral' ? '' : id);
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Geral" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="geral">Geral (sem turma)</SelectItem>
                  {turmas.map((t) => (
                    <SelectItem key={t.id} value={t.id}>
                      {t.nome}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Data</Label>
              <Input type="date" value={data} onChange={(e) => setData(e.target.value)} />
            </div>
          </div>
          <div>
            <Label>Título</Label>
            <Input value={titulo} onChange={(e) => setTitulo(e.target.value)} maxLength={200} />
          </div>
          <div>
            <Label>Descrição</Label>
            <Textarea value={descricao} onChange={(e) => setDescricao(e.target.value)} rows={3} />
          </div>
          <div>
            <Label>Etiquetas</Label>
            <div className="flex gap-2">
              <Input
                value={tagInput}
                onChange={(e) => setTagInput(e.target.value)}
                placeholder="ex.: artes"
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ',') {
                    e.preventDefault();
                    addTag();
                  }
                }}
              />
              <Button type="button" variant="outline" onClick={addTag}>
                Adicionar
              </Button>
            </div>
            <div className="flex flex-wrap gap-1 mt-2">
              {tags.map((t) => (
                <Badge key={t} variant="secondary" className="gap-1">
                  #{t}
                  <X
                    size={12}
                    className="cursor-pointer"
                    onClick={() => setTags(tags.filter((x) => x !== t))}
                  />
                </Badge>
              ))}
            </div>
          </div>
          <div>
            <Label>Fotos e vídeos (a primeira será a capa)</Label>
            <Input
              type="file"
              multiple
              accept="image/*,video/*"
              onChange={(e) => setFiles([...files, ...Array.from(e.target.files ?? [])])}
            />
            <div className="space-y-2 mt-2">
              {files.map((f, i) => (
                <div key={i} className="text-sm">
                  <div className="flex items-center gap-2">
                    {i === 0 && (
                      <Badge className="bg-purple-100 text-purple-800 border-purple-200 text-[10px]">
                        Capa
                      </Badge>
                    )}
                    <span className="truncate flex-1">{f.name}</span>
                    <span className="text-xs text-muted-foreground">{formatSize(f.size)}</span>
                    {!saving && (
                      <X
                        size={14}
                        className="cursor-pointer"
                        onClick={() => setFiles(files.filter((_, j) => j !== i))}
                      />
                    )}
                  </div>
                  {saving && <Progress value={(progress[i] ?? 0) * 100} className="h-1.5 mt-1" />}
                </div>
              ))}
            </div>
          </div>
        </fieldset>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
            Cancelar
          </Button>
          <Button onClick={salvar} disabled={saving} className="bg-purple-600 hover:bg-purple-700 text-white">
            {saving && <Loader2 className="mr-2 animate-spin" size={16} />} Salvar álbum
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
