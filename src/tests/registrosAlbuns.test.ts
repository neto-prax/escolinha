import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  ArquivoRegistro,
  RegistroAlbum,
  definirCapaDoAlbum,
  getCapaDoAlbum,
  getDriveDownloadUrl,
  getDrivePreviewUrl,
  getDriveThumbnailUrl,
  mesclarArquivosNoAlbum,
  removerArquivoDoAlbum,
  resumirContagemAlbuns,
} from '../utils/registrosAlbuns';

const arq1: ArquivoRegistro = {
  drive_file_id: 'file-1',
  nome: 'foto1.jpg',
  mime_type: 'image/jpeg',
  tamanho_bytes: 500000,
};

const arq2: ArquivoRegistro = {
  drive_file_id: 'file-2',
  nome: 'foto2.png',
  mime_type: 'image/png',
  tamanho_bytes: 600000,
};

const arq3: ArquivoRegistro = {
  drive_file_id: 'file-3',
  nome: 'video1.mp4',
  mime_type: 'video/mp4',
  tamanho_bytes: 2500000,
};

describe('Gestão de Álbuns de Registros (Capa, Galeria, Download e Edição)', () => {
  it('deve gerar URLs seguras de miniatura, preview e download sob demanda no Google Drive', () => {
    assert.equal(
      getDriveThumbnailUrl('abc/123', 600),
      'https://drive.google.com/thumbnail?id=abc%2F123&sz=w600'
    );
    assert.equal(
      getDrivePreviewUrl('abc/123'),
      'https://drive.google.com/file/d/abc%2F123/preview'
    );
    assert.equal(
      getDriveDownloadUrl('abc/123'),
      'https://drive.google.com/uc?export=download&id=abc%2F123'
    );
  });

  it('deve definir qualquer foto como capa movendo-a para o índice 0 sem perder as demais', () => {
    assert.equal(getCapaDoAlbum([arq1, arq2, arq3])?.drive_file_id, 'file-1');
    const reordenado = definirCapaDoAlbum([arq1, arq2, arq3], 'file-2');
    assert.deepEqual(
      reordenado.map((a) => a.drive_file_id),
      ['file-2', 'file-1', 'file-3']
    );
    assert.equal(getCapaDoAlbum(reordenado)?.drive_file_id, 'file-2');
  });

  it('deve remover fotos e mesclar novas fotos no álbum sem duplicatas', () => {
    const aposRemover = removerArquivoDoAlbum([arq1, arq2, arq3], 'file-2');
    assert.deepEqual(
      aposRemover.map((a) => a.drive_file_id),
      ['file-1', 'file-3']
    );

    const aposMesclar = mesclarArquivosNoAlbum(aposRemover, [arq1, arq2]);
    assert.deepEqual(
      aposMesclar.map((a) => a.drive_file_id),
      ['file-1', 'file-3', 'file-2']
    );
  });

  it('deve resumir corretamente a quantidade de álbuns e de mídias', () => {
    const albuns: RegistroAlbum[] = [
      {
        id: 'reg-1',
        turma_id: 't1',
        turma_nome: '1º Ano A',
        titulo: 'Feira de Ciências',
        descricao: null,
        tags: ['ciencias'],
        data_registro: '2026-12-01',
        professor_id: 'u1',
        professor_nome: 'Maria',
        arquivos: [arq1, arq2],
      },
      {
        id: 'reg-2',
        turma_id: 't2',
        turma_nome: '2º Ano A',
        titulo: 'Aula de Artes',
        descricao: null,
        tags: [],
        data_registro: '2026-12-02',
        professor_id: 'u1',
        professor_nome: 'Maria',
        arquivos: [arq3],
      },
    ];

    assert.deepEqual(resumirContagemAlbuns(albuns), {
      totalAlbuns: 2,
      totalMidias: 3,
    });
  });
});
