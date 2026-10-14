import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { basename, extname, join, resolve } from 'path';
import { mkdir, open, readFile, readdir, rename, rm, stat, unlink, writeFile } from 'fs/promises';
import { computeImageMeta, type ImageMeta } from '../../common/image-meta';

export const CHUNK_UPLOAD_SIZE = 4 * 1024 * 1024;
const DEFAULT_MAX_FILE_SIZE = 2 * 1024 * 1024 * 1024;
const SESSION_LIFETIME_MS = 24 * 60 * 60 * 1000;
const SESSION_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const IMAGE_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.gif', '.webp', '.heic', '.heif', '.avif', '.bmp', '.tif', '.tiff']);
const VIDEO_EXTENSIONS = new Set(['.mp4', '.mov', '.m4v', '.3gp', '.3g2', '.webm', '.mkv', '.avi', '.wmv', '.flv', '.mts', '.m2ts', '.mpg', '.mpeg']);

export type ChunkUploadInit = {
  fileName?: unknown;
  fileSize?: unknown;
  mimeType?: unknown;
  lastModified?: unknown;
  uploadId?: unknown;
};

export type CompletedChunkUpload = {
  url: string;
  fileName: string;
  size: number;
  mimeType: string;
  width?: number;
  height?: number;
  blurhash?: string;
};

type UploadManifest = {
  id: string;
  fileName: string;
  fileSize: number;
  mimeType: string;
  lastModified: number;
  chunkSize: number;
  totalChunks: number;
  createdAt: string;
  updatedAt: string;
  finalFileName?: string;
  completed?: CompletedChunkUpload;
};

@Injectable()
export class ChunkedUploadService {
  private readonly uploadsRoot = resolve(process.cwd(), 'uploads');
  private readonly sessionsRoot = join(this.uploadsRoot, '.chunks');
  private readonly completing = new Map<string, Promise<CompletedChunkUpload>>();

  private maxFileSize(): number {
    const configured = Number(process.env.MAX_GUEST_UPLOAD_BYTES);
    return Number.isSafeInteger(configured) && configured >= CHUNK_UPLOAD_SIZE
      ? configured
      : DEFAULT_MAX_FILE_SIZE;
  }

  async initialise(input: ChunkUploadInit) {
    await mkdir(this.sessionsRoot, { recursive: true });
    void this.cleanupExpiredSessions();

    const fileName = this.validateFileName(input.fileName);
    const fileSize = Number(input.fileSize);
    const mimeType = typeof input.mimeType === 'string' ? input.mimeType.trim().toLowerCase().slice(0, 160) : '';
    const lastModified = Number(input.lastModified) || 0;
    this.validateMedia(fileName, mimeType, fileSize);

    if (typeof input.uploadId === 'string' && SESSION_ID.test(input.uploadId)) {
      const existing = await this.readManifest(input.uploadId);
      if (existing && this.matches(existing, { fileName, fileSize, mimeType, lastModified })) {
        return {
          uploadId: existing.id,
          chunkSize: existing.chunkSize,
          uploadedChunks: existing.completed ? [] : await this.uploadedChunks(existing),
          completed: existing.completed,
        };
      }
    }

    const id = randomUUID();
    const now = new Date().toISOString();
    const manifest: UploadManifest = {
      id,
      fileName,
      fileSize,
      mimeType,
      lastModified,
      chunkSize: CHUNK_UPLOAD_SIZE,
      totalChunks: Math.ceil(fileSize / CHUNK_UPLOAD_SIZE),
      createdAt: now,
      updatedAt: now,
    };
    await mkdir(this.sessionPath(id), { recursive: true });
    await this.writeManifest(manifest);
    return { uploadId: id, chunkSize: manifest.chunkSize, uploadedChunks: [] as number[] };
  }

  async saveChunk(id: string, rawIndex: string, buffer: Buffer) {
    const manifest = await this.requireManifest(id);
    if (manifest.completed) return { received: true, index: Number(rawIndex) };

    const index = Number(rawIndex);
    if (!Number.isSafeInteger(index) || index < 0 || index >= manifest.totalChunks) {
      throw new BadRequestException('Invalid upload chunk number');
    }
    const expectedSize = index === manifest.totalChunks - 1
      ? manifest.fileSize - index * manifest.chunkSize
      : manifest.chunkSize;
    if (buffer.length !== expectedSize) {
      throw new BadRequestException('Upload chunk ' + (index + 1) + ' has an invalid size');
    }

    await writeFile(this.chunkPath(id, index), buffer);
    manifest.updatedAt = new Date().toISOString();
    await this.writeManifest(manifest);
    return { received: true, index };
  }

  complete(id: string): Promise<CompletedChunkUpload> {
    const active = this.completing.get(id);
    if (active) return active;
    const task = this.completeInternal(id).finally(() => this.completing.delete(id));
    this.completing.set(id, task);
    return task;
  }

  private async completeInternal(id: string): Promise<CompletedChunkUpload> {
    const manifest = await this.requireManifest(id);
    if (manifest.completed) return manifest.completed;

    const uploaded = await this.uploadedChunks(manifest);
    if (uploaded.length !== manifest.totalChunks) {
      throw new BadRequestException('Upload is incomplete (' + uploaded.length + '/' + manifest.totalChunks + ' chunks received)');
    }

    const finalFileName = manifest.finalFileName ?? this.createFinalFileName(manifest.fileName);
    manifest.finalFileName = finalFileName;
    manifest.updatedAt = new Date().toISOString();
    await this.writeManifest(manifest);

    const finalPath = join(this.uploadsRoot, finalFileName);
    const finalExists = await this.pathExists(finalPath);
    if (!finalExists) {
      const temporaryPath = join(this.sessionPath(id), 'complete.tmp');
      await rm(temporaryPath, { force: true }).catch(() => undefined);
      const output = await open(temporaryPath, 'wx');
      try {
        let written = 0;
        for (let index = 0; index < manifest.totalChunks; index += 1) {
          const chunk = await readFile(this.chunkPath(id, index));
          await output.write(chunk, 0, chunk.length, written);
          written += chunk.length;
        }
        if (written !== manifest.fileSize) throw new BadRequestException('Completed upload size does not match the selected file');
      } catch (error) {
        await output.close().catch(() => undefined);
        await rm(temporaryPath, { force: true }).catch(() => undefined);
        throw error;
      }
      await output.close();
      await rename(temporaryPath, finalPath);
    }

    let meta: ImageMeta = {};
    if (this.isImage(manifest.fileName, manifest.mimeType)) meta = await computeImageMeta(finalPath);

    const completed: CompletedChunkUpload = {
      url: '/uploads/' + finalFileName,
      fileName: manifest.fileName,
      size: manifest.fileSize,
      mimeType: manifest.mimeType,
      ...meta,
    };
    manifest.completed = completed;
    manifest.updatedAt = new Date().toISOString();
    await this.writeManifest(manifest);

    await Promise.all(
      Array.from({ length: manifest.totalChunks }, (_, index) =>
        unlink(this.chunkPath(id, index)).catch(() => undefined),
      ),
    );
    return completed;
  }

  private validateFileName(value: unknown): string {
    if (typeof value !== 'string') throw new BadRequestException('A file name is required');
    const clean = basename(value.trim()).slice(0, 240);
    if (!clean) throw new BadRequestException('A file name is required');
    return clean;
  }

  private validateMedia(fileName: string, mimeType: string, fileSize: number) {
    if (!Number.isSafeInteger(fileSize) || fileSize <= 0) throw new BadRequestException('The selected file is empty or invalid');
    if (fileSize > this.maxFileSize()) {
      throw new BadRequestException('The selected file is larger than the ' + Math.floor(this.maxFileSize() / 1024 / 1024) + ' MB upload limit');
    }
    const extension = extname(fileName).toLowerCase();
    const supportedMime = mimeType.startsWith('image/') || mimeType.startsWith('video/');
    if (!supportedMime && !IMAGE_EXTENSIONS.has(extension) && !VIDEO_EXTENSIONS.has(extension)) {
      throw new BadRequestException('Please choose a supported image or video file');
    }
  }

  private isImage(fileName: string, mimeType: string) {
    return mimeType.startsWith('image/') || IMAGE_EXTENSIONS.has(extname(fileName).toLowerCase());
  }

  private matches(manifest: UploadManifest, file: Pick<UploadManifest, 'fileName' | 'fileSize' | 'mimeType' | 'lastModified'>) {
    return manifest.fileName === file.fileName
      && manifest.fileSize === file.fileSize
      && manifest.mimeType === file.mimeType
      && manifest.lastModified === file.lastModified;
  }

  private createFinalFileName(originalName: string) {
    const extension = extname(originalName).toLowerCase().replace(/[^.a-z0-9]/g, '');
    return Date.now() + '-' + Math.round(Math.random() * 1e9) + extension;
  }

  private sessionPath(id: string) {
    if (!SESSION_ID.test(id)) throw new BadRequestException('Invalid upload session');
    return join(this.sessionsRoot, id);
  }

  private chunkPath(id: string, index: number) {
    return join(this.sessionPath(id), index + '.part');
  }

  private manifestPath(id: string) {
    return join(this.sessionPath(id), 'manifest.json');
  }

  private async writeManifest(manifest: UploadManifest) {
    await writeFile(this.manifestPath(manifest.id), JSON.stringify(manifest), 'utf8');
  }

  private async readManifest(id: string): Promise<UploadManifest | null> {
    try {
      const parsed = JSON.parse(await readFile(this.manifestPath(id), 'utf8')) as UploadManifest;
      return parsed.id === id ? parsed : null;
    } catch {
      return null;
    }
  }

  private async requireManifest(id: string) {
    const manifest = await this.readManifest(id);
    if (!manifest) throw new NotFoundException('Upload session expired. Please try the file again');
    return manifest;
  }

  private async uploadedChunks(manifest: UploadManifest) {
    const entries = await readdir(this.sessionPath(manifest.id)).catch(() => [] as string[]);
    return entries
      .map((entry) => (/^(\d+)\.part$/.exec(entry)?.[1]))
      .filter((index): index is string => index !== undefined)
      .map(Number)
      .filter((index) => index >= 0 && index < manifest.totalChunks)
      .sort((a, b) => a - b);
  }

  private async pathExists(path: string) {
    return stat(path).then(() => true).catch(() => false);
  }

  private async cleanupExpiredSessions() {
    const entries = await readdir(this.sessionsRoot, { withFileTypes: true }).catch(() => []);
    const cutoff = Date.now() - SESSION_LIFETIME_MS;
    await Promise.all(entries.filter((entry) => entry.isDirectory() && SESSION_ID.test(entry.name)).map(async (entry) => {
      const manifest = await this.readManifest(entry.name);
      const directory = await stat(this.sessionPath(entry.name)).catch(() => null);
      const updated = manifest ? Date.parse(manifest.updatedAt) : directory?.mtimeMs;
      // A just-created session may briefly exist before manifest.json is
      // written. Its directory timestamp prevents another simultaneous init
      // from mistaking it for stale data and deleting an active upload.
      if (updated !== undefined && updated < cutoff) {
        await rm(this.sessionPath(entry.name), { recursive: true, force: true });
      }
    }));
  }
}
