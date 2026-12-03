export interface ArquivoRegistro {
  drive_file_id: string;
  nome: string;
  mime_type: string;
  tamanho_bytes: number;
  web_view_link?: string;
  folder_id?: string;
}

export interface RegistroAlbum {
  id: string;
  turma_id: string;
  turma_nome: string;
  titulo: string;
  descricao: string | null;
  tags: string[];
  data_registro: string;
  professor_id: string;
  professor_nome: string | null;
  arquivos: ArquivoRegistro[];
}

export function isVideoArquivo(arquivo?: Pick<ArquivoRegistro, 'mime_type'> | null): boolean {
  return Boolean(arquivo?.mime_type?.toLowerCase().startsWith('video/'));
}

export function getDriveThumbnailUrl(driveFileId: string, width = 800): string {
  const safeWidth = Math.max(160, Math.min(2000, Math.round(width)));
  return `https://drive.google.com/thumbnail?id=${encodeURIComponent(driveFileId)}&sz=w${safeWidth}`;
}

export function getDrivePreviewUrl(driveFileId: string): string {
  return `https://drive.google.com/file/d/${encodeURIComponent(driveFileId)}/preview`;
}

export function getDriveViewUrl(driveFileId: string, webViewLink?: string): string {
  return webViewLink || `https://drive.google.com/file/d/${encodeURIComponent(driveFileId)}/view`;
}

/**
 * URL explícita de download direto no Google Drive, acionada apenas ao clicar em "Baixar".
 */
export function getDriveDownloadUrl(driveFileId: string): string {
  return `https://drive.google.com/uc?export=download&id=${encodeURIComponent(driveFileId)}`;
}

/**
 * Retorna o arquivo de capa do álbum:
 * utiliza sempre `arquivos[0]` (ou a primeira imagem caso deseje fallback).
 */
export function getCapaDoAlbum(arquivos?: ArquivoRegistro[] | null): ArquivoRegistro | null {
  if (!arquivos || arquivos.length === 0) return null;
  return arquivos[0];
}

/**
 * Define o arquivo selecionado como capa do álbum movendo-o para o índice 0,
 * preservando a ordem relativa dos demais arquivos.
 */
export function definirCapaDoAlbum(
  arquivos: ArquivoRegistro[],
  driveFileId: string
): ArquivoRegistro[] {
  const idx = arquivos.findIndex((a) => a.drive_file_id === driveFileId);
  if (idx <= 0) return [...arquivos];
  const selecionado = arquivos[idx];
  return [selecionado, ...arquivos.filter((_, i) => i !== idx)];
}

/**
 * Remove um arquivo específico da lista de mídias do álbum.
 */
export function removerArquivoDoAlbum(
  arquivos: ArquivoRegistro[],
  driveFileId: string
): ArquivoRegistro[] {
  return arquivos.filter((a) => a.drive_file_id !== driveFileId);
}

/**
 * Mescla novos arquivos enviados ao álbum evitando duplicatas pelo `drive_file_id`.
 */
export function mesclarArquivosNoAlbum(
  atuais: ArquivoRegistro[],
  novos: ArquivoRegistro[]
): ArquivoRegistro[] {
  const seen = new Set(atuais.map((a) => a.drive_file_id));
  const result = [...atuais];
  for (const item of novos) {
    if (!seen.has(item.drive_file_id)) {
      seen.add(item.drive_file_id);
      result.push(item);
    }
  }
  return result;
}

/**
 * Retorna resumo da quantidade de álbuns e total de fotos/vídeos exibidos.
 */
export function resumirContagemAlbuns(registros: RegistroAlbum[]): {
  totalAlbuns: number;
  totalMidias: number;
} {
  const totalAlbuns = registros.length;
  const totalMidias = registros.reduce((acc, r) => acc + (r.arquivos?.length || 0), 0);
  return { totalAlbuns, totalMidias };
}
