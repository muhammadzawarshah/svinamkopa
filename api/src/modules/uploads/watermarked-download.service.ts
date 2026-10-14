import { Injectable, InternalServerErrorException, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { spawn } from 'child_process';
import { mkdir, rename, stat, unlink, writeFile } from 'fs/promises';
import { basename, dirname, extname, relative, resolve } from 'path';
import sharp from 'sharp';
import { Not, Repository } from 'typeorm';
import { ModerationStatus } from '../../common/enums';
import { GuestUploadEntity } from '../../database/entities';

export type WatermarkedDownload = {
  path: string;
  fileName: string;
  mimeType: string;
  size: number;
};

@Injectable()
export class WatermarkedDownloadService {
  private readonly pending = new Map<string, Promise<WatermarkedDownload>>();

  constructor(
    @InjectRepository(GuestUploadEntity) private readonly uploads: Repository<GuestUploadEntity>,
  ) {}

  prepare(tenantId: string, uploadId: string): Promise<WatermarkedDownload> {
    // The workspace is part of the in-flight key as well as the query: the
    // rendered file is cached by upload id, and an id only ever belongs to one
    // workspace, so two callers from different sites can never share a result.
    const key = `${tenantId}:${uploadId}`;
    const current = this.pending.get(key);
    if (current) return current;

    const task = this.createDownload(tenantId, uploadId).finally(() => this.pending.delete(key));
    this.pending.set(key, task);
    return task;
  }

  private async createDownload(tenantId: string, uploadId: string): Promise<WatermarkedDownload> {
    const upload = await this.uploads.findOne({
      where: { id: uploadId, tenantId, status: Not(ModerationStatus.Rejected) },
    });
    if (!upload?.fileUrl || !upload.fileUrl.startsWith('/uploads/')) {
      throw new NotFoundException('Approved media not found');
    }

    const uploadsRoot = resolve(process.cwd(), 'uploads');
    const deliveryPath = resolve(uploadsRoot, upload.fileUrl.slice('/uploads/'.length));
    const sourceRelative = relative(uploadsRoot, deliveryPath);
    if (!sourceRelative || sourceRelative.startsWith('..') || resolve(uploadsRoot, sourceRelative) !== deliveryPath) {
      throw new NotFoundException('Approved media not found');
    }

    // Photos keep their full-quality original. Videos use the compatible,
    // bounded delivery MP4 so a download never starts a multi-gigabyte MOV
    // transcode inside a guest's HTTP request.
    const isVideo = upload.mediaType === 'video';
    const sourcePath = isVideo ? deliveryPath : await this.originalSourcePath(upload, deliveryPath);
    const sourceStat = await stat(sourcePath).catch(() => null);
    if (!sourceStat?.isFile()) throw new NotFoundException('Media file not found');

    const extension = isVideo ? 'mp4' : 'jpg';
    const mimeType = isVideo ? 'video/mp4' : 'image/jpeg';
    const cacheRoot = resolve(uploadsRoot, '.watermarked');
    await mkdir(cacheRoot, { recursive: true });

    const version = Math.floor(sourceStat.mtimeMs);
    const outputPath = resolve(cacheRoot, upload.id + '-' + version + '.' + extension);
    const cached = await stat(outputPath).catch(() => null);
    if (!cached?.isFile()) {
      if (isVideo) await this.watermarkVideo(sourcePath, outputPath, cacheRoot, upload.id);
      else await this.watermarkImage(sourcePath, outputPath);
    }

    const outputStat = await stat(outputPath).catch(() => null);
    if (!outputStat?.isFile()) throw new InternalServerErrorException('Watermarked download could not be created');

    const fallbackName = 'wedding-memory-' + upload.id;
    const originalName = upload.fileName || fallbackName;
    const originalStem = basename(originalName, extname(originalName))
      .replace(/[^a-z0-9_-]+/gi, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 80) || 'wedding-memory';

    return {
      path: outputPath,
      fileName: originalStem + '-A-A-wedding.' + extension,
      mimeType,
      size: outputStat.size,
    };
  }

  private async watermarkImage(sourcePath: string, outputPath: string) {
    const metadata = await sharp(sourcePath).metadata();
    const watermarkWidth = this.watermarkWidth(metadata.width || 1200);
    const watermark = Buffer.from(this.watermarkSvg(watermarkWidth));

    await sharp(sourcePath)
      .rotate()
      .flatten({ background: '#ffffff' })
      .composite([{ input: watermark, gravity: 'southeast' }])
      .jpeg({ quality: 92 })
      .toFile(outputPath);
  }

  private async originalSourcePath(upload: GuestUploadEntity, deliveryPath: string): Promise<string> {
    const deliveryName = basename(deliveryPath);
    const exactExtension = extname(upload.fileName).replace(/[^.a-z0-9]/gi, '');
    if (!exactExtension) return deliveryPath;

    let originalStem = '';
    if (/-1600\.webp$/i.test(deliveryName)) {
      originalStem = deliveryName.replace(/-1600\.webp$/i, '');
    } else if (/-optimized\.mp4$/i.test(deliveryName)) {
      originalStem = deliveryName.replace(/-optimized\.mp4$/i, '');
    }
    if (!originalStem) return deliveryPath;

    const extensions = Array.from(new Set([exactExtension, exactExtension.toLowerCase()]));
    for (const extension of extensions) {
      const candidate = resolve(dirname(deliveryPath), originalStem + extension);
      const candidateInfo = await stat(candidate).catch(() => null);
      if (candidateInfo?.isFile()) return candidate;
    }
    return deliveryPath;
  }

  private async watermarkVideo(sourcePath: string, outputPath: string, cacheRoot: string, uploadId: string) {
    const probe = await this.videoProbe(sourcePath);
    const watermarkWidth = this.watermarkWidth(probe.width || 1280);
    const margin = Math.max(14, Math.round((probe.width || 1280) * 0.02));
    const nonce = process.pid + '-' + Date.now() + '-' + Math.round(Math.random() * 1e9);
    const watermarkPath = resolve(cacheRoot, uploadId + '-' + nonce + '-watermark.png');
    const temporaryOutput = resolve(cacheRoot, uploadId + '-' + nonce + '.mp4');

    // Phone recordings routinely carry a second audio track ffmpeg cannot
    // decode (Apple's spatial-audio `apac`) beside the real AAC one. Mapping
    // every audio stream makes the whole render fail, so only the first
    // decodable track is taken and a clip without one is rendered silent.
    const audioArguments = probe.audioTrack === null
      ? ['-an']
      : ['-map', '0:a:' + probe.audioTrack + '?', '-c:a', 'aac', '-b:a', '160k'];

    try {
      await writeFile(watermarkPath, await sharp(Buffer.from(this.watermarkSvg(watermarkWidth))).png().toBuffer());
      await this.runProcess('ffmpeg', [
        '-hide_banner',
        '-loglevel', 'error',
        '-nostdin',
        '-i', sourcePath,
        '-i', watermarkPath,
        '-filter_complex', '[0:v:0][1:v:0]overlay=W-w-' + margin + ':H-h-' + margin + ':format=auto[watermarked];[watermarked]pad=ceil(iw/2)*2:ceil(ih/2)*2[v]',
        '-map', '[v]',
        ...audioArguments,
        '-c:v', 'libx264',
        '-pix_fmt', 'yuv420p',
        '-preset', 'veryfast',
        '-crf', '21',
        '-maxrate', '3200k',
        '-bufsize', '6400k',
        '-threads', '1',
        '-movflags', '+faststart',
        '-map_metadata', '0',
        '-y', temporaryOutput,
      ]);
      await rename(temporaryOutput, outputPath);
    } finally {
      await unlink(watermarkPath).catch(() => undefined);
      await unlink(temporaryOutput).catch(() => undefined);
    }
  }

  /** First video stream's size, plus the audio-relative index of the first
   *  track ffmpeg has a decoder for (`null` when the clip has none). */
  private async videoProbe(sourcePath: string): Promise<{ width: number; height: number; audioTrack: number | null }> {
    const output = await this.runProcess('ffprobe', [
      '-v', 'error',
      '-show_entries', 'stream=codec_type,codec_name,width,height',
      '-of', 'json',
      sourcePath,
    ]);
    try {
      const parsed = JSON.parse(output) as {
        streams?: Array<{ codec_type?: string; codec_name?: string; width?: number; height?: number }>;
      };
      const streams = parsed.streams ?? [];
      const video = streams.find((stream) => stream.codec_type === 'video');
      const audioTrack = streams
        .filter((stream) => stream.codec_type === 'audio')
        .findIndex((stream) => Boolean(stream.codec_name) && stream.codec_name !== 'unknown' && stream.codec_name !== 'none');
      return {
        width: Number(video?.width) || 0,
        height: Number(video?.height) || 0,
        audioTrack: audioTrack < 0 ? null : audioTrack,
      };
    } catch {
      // An unreadable probe still renders: `0:a:0?` keeps any sound the clip
      // has without ever making the mapping itself fatal.
      return { width: 0, height: 0, audioTrack: 0 };
    }
  }

  private runProcess(command: string, args: string[]): Promise<string> {
    return new Promise((resolveProcess, reject) => {
      const processHandle = spawn(command, args, { windowsHide: true });
      let stdout = '';
      let stderr = '';
      processHandle.stdout.on('data', (chunk: Buffer) => { stdout += chunk.toString(); });
      processHandle.stderr.on('data', (chunk: Buffer) => {
        stderr = (stderr + chunk.toString()).slice(-6000);
      });
      processHandle.on('error', () => reject(new InternalServerErrorException('Video watermark service is unavailable')));
      processHandle.on('close', (code) => {
        if (code === 0) resolveProcess(stdout);
        else reject(new InternalServerErrorException(stderr.trim() || 'Video watermark could not be created'));
      });
    });
  }

  private watermarkWidth(mediaWidth: number): number {
    return Math.max(120, Math.min(520, Math.round(mediaWidth * 0.3)));
  }

  private watermarkSvg(width: number): string {
    const height = Math.max(38, Math.round(width * 0.22));
    const fontSize = Math.max(18, Math.round(height * 0.42));
    const radius = Math.round(height * 0.22);
    const quote = String.fromCharCode(34);
    let svg = '<svg width=' + quote + width + quote + ' height=' + quote + height + quote + ' viewBox=' + quote + '0 0 ' + width + ' ' + height + quote + ' xmlns=' + quote + 'http://www.w3.org/2000/svg' + quote + '>';
    svg += '<rect width=' + quote + width + quote + ' height=' + quote + height + quote + ' rx=' + quote + radius + quote + ' fill=' + quote + '#15130f' + quote + ' fill-opacity=' + quote + '0.62' + quote + '/>';
    svg += '<text x=' + quote + '50%' + quote + ' y=' + quote + '52%' + quote + ' dominant-baseline=' + quote + 'middle' + quote + ' text-anchor=' + quote + 'middle' + quote + ' fill=' + quote + '#ffffff' + quote + ' ';
    svg += 'font-family=' + quote + 'Georgia, Times New Roman, serif' + quote + ' font-size=' + quote + fontSize + quote + ' font-weight=' + quote + '700' + quote + ' letter-spacing=' + quote + '0.5' + quote + '>';
    svg += 'A ' + String.fromCharCode(38) + 'amp; A wedding</text></svg>';
    return svg;
  }
}
