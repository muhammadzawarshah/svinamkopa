import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { spawn } from 'child_process';
import { mkdir, rename, stat, unlink } from 'fs/promises';
import { basename, dirname, extname, join, relative, resolve } from 'path';
import { Repository } from 'typeorm';
import { derivativeFileName } from '../../common/image-meta';
import { GuestUploadEntity } from '../../database/entities';
import { WatermarkedDownloadService } from './watermarked-download.service';

type VideoJob = {
  id: string;
  /** Carried through the queue so a prewarmed download is scoped to the
   *  workspace that owns the video, exactly like a guest's own request. */
  tenantId: string;
  fileUrl: string;
};

type VideoProbe = {
  codec: string;
  width: number;
  height: number;
  pixelFormat: string;
  duration: number;
  bitRate: number;
};

const DELIVERY_SUFFIX = '-delivery-v2.mp4';
const MAX_DELIVERY_BIT_RATE = 2_200_000;

/**
 * Promotes the already-generated WebP image derivative and transcodes videos
 * in a one-at-a-time background queue. Originals are never overwritten or
 * removed: a failed, invalid, or larger output simply leaves the stored URL
 * unchanged.
 */
@Injectable()
export class MediaOptimizationService {
  private readonly uploadsRoot = resolve(process.cwd(), 'uploads');
  private readonly videoQueue: VideoJob[] = [];
  private readonly queuedVideoIds = new Set<string>();
  /** Upload id -> workspace, for videos waiting on a watermark prewarm. */
  private readonly pendingDownloadPrewarms = new Map<string, string>();
  private draining = false;
  private prewarmingDownloads = false;

  constructor(
    @InjectRepository(GuestUploadEntity) private readonly uploads: Repository<GuestUploadEntity>,
    private readonly watermarkedDownloads: WatermarkedDownloadService,
  ) {}

  async afterUpload(upload: GuestUploadEntity): Promise<GuestUploadEntity> {
    if (!upload.fileUrl?.startsWith('/uploads/')) return upload;

    try {
      if (upload.mediaType === 'video') {
        this.queueVideo(upload);
        return upload;
      }

      return await this.promoteImageDerivative(upload);
    } catch {
      // Media has already been stored and its database row created. Optional
      // optimization must never turn that successful upload into an error.
      return upload;
    }
  }

  /** Explicit, sequential maintenance entrypoint used by the controlled
   * backfill script. It is never called automatically on application start. */
  async optimiseExisting(upload: GuestUploadEntity, prewarmDownload = true): Promise<void> {
    if (upload.mediaType !== 'video' || !upload.fileUrl?.startsWith('/uploads/')) return;
    const deliveryReady = await this.optimiseVideo({
      id: upload.id,
      tenantId: upload.tenantId ?? '',
      fileUrl: upload.fileUrl,
    });
    if (prewarmDownload && deliveryReady) {
      await this.watermarkedDownloads.prepare(upload.tenantId ?? '', upload.id);
    }
  }

  private async promoteImageDerivative(upload: GuestUploadEntity): Promise<GuestUploadEntity> {
    if (!upload.fileUrl) return upload;
    const sourcePath = this.localUploadPath(upload.fileUrl);
    if (!sourcePath) return upload;

    const candidateName = derivativeFileName(basename(sourcePath), '1600');
    const candidatePath = join(dirname(sourcePath), candidateName);
    const [sourceInfo, candidateInfo] = await Promise.all([
      stat(sourcePath).catch(() => null),
      stat(candidatePath).catch(() => null),
    ]);
    if (!sourceInfo?.isFile() || !candidateInfo?.isFile() || candidateInfo.size <= 0 || candidateInfo.size >= sourceInfo.size) {
      return upload;
    }

    const candidateUrl = this.uploadUrl(candidatePath);
    if (!candidateUrl) return upload;
    const result = await this.uploads.update(
      { id: upload.id, fileUrl: upload.fileUrl },
      { fileUrl: candidateUrl, fileSizeBytes: candidateInfo.size },
    );
    if (!result.affected) return upload;

    upload.fileUrl = candidateUrl;
    upload.fileSizeBytes = candidateInfo.size;
    return upload;
  }

  private queueVideo(upload: GuestUploadEntity) {
    if (!upload.fileUrl || this.queuedVideoIds.has(upload.id)) return;
    this.queuedVideoIds.add(upload.id);
    this.videoQueue.push({ id: upload.id, tenantId: upload.tenantId ?? '', fileUrl: upload.fileUrl });
    void this.drainVideoQueue();
  }

  private async drainVideoQueue() {
    if (this.draining || this.prewarmingDownloads) return;
    this.draining = true;
    try {
      let job: VideoJob | undefined;
      while ((job = this.videoQueue.shift())) {
        try {
          const deliveryReady = await this.optimiseVideo(job);
          if (deliveryReady) this.pendingDownloadPrewarms.set(job.id, job.tenantId);
        } catch {
          // Optimization is an optional delivery enhancement. The original
          // URL remains valid, so a codec/tool/file failure must not break an
          // otherwise successful guest upload.
        } finally {
          this.queuedVideoIds.delete(job.id);
        }
      }
    } finally {
      this.draining = false;
      // A job can be appended between the final shift and clearing `draining`.
      if (this.videoQueue.length > 0) void this.drainVideoQueue();
      else void this.drainDownloadPrewarms();
    }
  }

  /** Watermarked downloads are useful but must never delay the delivery MP4s
   * for a bulk upload. They run sequentially only while the video queue is
   * empty; a newly uploaded video gets priority after the current process. */
  private async drainDownloadPrewarms() {
    if (this.prewarmingDownloads || this.draining || this.videoQueue.length > 0) return;
    this.prewarmingDownloads = true;
    try {
      while (this.pendingDownloadPrewarms.size > 0 && this.videoQueue.length === 0) {
        const next = this.pendingDownloadPrewarms.entries().next().value as [string, string] | undefined;
        if (!next) break;
        const [uploadId, tenantId] = next;
        this.pendingDownloadPrewarms.delete(uploadId);
        await this.watermarkedDownloads.prepare(tenantId, uploadId).catch(() => undefined);
      }
    } finally {
      this.prewarmingDownloads = false;
      if (this.videoQueue.length > 0) void this.drainVideoQueue();
      else if (this.pendingDownloadPrewarms.size > 0) void this.drainDownloadPrewarms();
    }
  }

  private async optimiseVideo(job: VideoJob): Promise<boolean> {
    const sourcePath = this.localUploadPath(job.fileUrl);
    if (!sourcePath) return false;
    const sourceInfo = await stat(sourcePath).catch(() => null);
    if (!sourceInfo?.isFile() || sourceInfo.size <= 0) return false;

    const sourceProbe = await this.probeVideo(sourcePath, sourceInfo.size);
    if (sourceProbe && this.isCompatibleDelivery(sourcePath, sourceProbe)) {
      const sourceStem = basename(sourcePath, extname(sourcePath)).replace(/-(?:optimized|delivery-v\d+)$/i, '');
      await this.ensureVideoPoster(sourcePath, join(dirname(sourcePath), sourceStem + '-poster.webp')).catch(() => undefined);
      return true;
    }

    const sourceStem = basename(sourcePath, extname(sourcePath));
    const deliveryStem = sourceStem.replace(/-(?:optimized|delivery-v\d+)$/i, '');
    const outputPath = join(dirname(sourcePath), deliveryStem + DELIVERY_SUFFIX);
    const posterPath = join(dirname(sourcePath), deliveryStem + '-poster.webp');
    const temporaryPath = join(dirname(sourcePath), '.' + deliveryStem + '-' + process.pid + '-' + Date.now() + '.tmp.mp4');
    await mkdir(dirname(outputPath), { recursive: true });
    await this.ensureVideoPoster(sourcePath, posterPath).catch(() => undefined);

    // Delivery URLs are immutable in browser/proxy caches. Never overwrite an
    // existing delivery file in place; a later policy must use a new suffix.
    if (resolve(sourcePath) === resolve(outputPath)) return false;

    const existingOutput = await stat(outputPath).catch(() => null);
    if (existingOutput?.isFile() && existingOutput.size > 0) {
      const existingProbe = await this.probeVideo(outputPath, existingOutput.size);
      if (existingProbe && this.isCompatibleDelivery(outputPath, existingProbe)) {
        return await this.promoteVideoDelivery(job, outputPath, existingOutput.size);
      }
    }

    try {
      await this.runProcess('ffmpeg', [
        '-hide_banner',
        '-loglevel', 'error',
        '-nostdin',
        '-i', sourcePath,
        '-map', '0:v:0',
        '-map', '0:a:0?',
        '-vf', "scale=w='if(gte(iw,ih),min(1280,iw),min(720,iw))':h='if(gte(iw,ih),min(720,ih),min(1280,ih))':force_original_aspect_ratio=decrease:force_divisible_by=2",
        '-c:v', 'libx264',
        '-preset', 'veryfast',
        '-crf', '24',
        '-maxrate', '1800k',
        '-bufsize', '3600k',
        '-pix_fmt', 'yuv420p',
        '-tag:v', 'avc1',
        '-g', '60',
        '-threads', '1',
        '-c:a', 'aac',
        '-b:a', '96k',
        '-ac', '2',
        '-ar', '48000',
        '-movflags', '+faststart',
        '-map_metadata', '-1',
        '-max_muxing_queue_size', '1024',
        '-y', temporaryPath,
      ]);

      const candidateInfo = await stat(temporaryPath).catch(() => null);
      if (!candidateInfo?.isFile() || candidateInfo.size <= 0) return false;
      const candidateProbe = await this.probeVideo(temporaryPath, candidateInfo.size);
      if (!candidateProbe || !this.isCompatibleDelivery(temporaryPath, candidateProbe)) return false;

      await unlink(outputPath).catch(() => undefined);
      await rename(temporaryPath, outputPath);
      return await this.promoteVideoDelivery(job, outputPath, candidateInfo.size);
    } finally {
      await unlink(temporaryPath).catch(() => undefined);
    }
  }

  private async ensureVideoPoster(sourcePath: string, posterPath: string): Promise<void> {
    const existing = await stat(posterPath).catch(() => null);
    if (existing?.isFile() && existing.size > 0) return;

    const temporaryPoster = posterPath.replace(/\.webp$/i, `-${process.pid}-${Date.now()}.tmp.webp`);
    try {
      await this.runProcess('ffmpeg', [
        '-hide_banner',
        '-loglevel', 'error',
        '-nostdin',
        '-ss', '0.1',
        '-i', sourcePath,
        '-frames:v', '1',
        '-vf', "scale=w='min(640,iw)':h=-2:force_original_aspect_ratio=decrease:force_divisible_by=2",
        '-c:v', 'libwebp',
        '-quality', '78',
        '-compression_level', '4',
        '-threads', '1',
        '-y', temporaryPoster,
      ]);
      const generated = await stat(temporaryPoster).catch(() => null);
      if (!generated?.isFile() || generated.size <= 0) return;
      await unlink(posterPath).catch(() => undefined);
      await rename(temporaryPoster, posterPath);
    } finally {
      await unlink(temporaryPoster).catch(() => undefined);
    }
  }

  private async promoteVideoDelivery(job: VideoJob, outputPath: string, size: number): Promise<boolean> {
    const outputUrl = this.uploadUrl(outputPath);
    if (!outputUrl) return false;
    const result = await this.uploads.update(
      { id: job.id, fileUrl: job.fileUrl },
      { fileUrl: outputUrl, fileSizeBytes: size },
    );
    return Boolean(result.affected);
  }

  private async probeVideo(filePath: string, fileSize: number): Promise<VideoProbe | null> {
    try {
      const output = await this.runProcess('ffprobe', [
        '-v', 'error',
        '-select_streams', 'v:0',
        '-show_entries', 'stream=codec_name,width,height,pix_fmt',
        '-show_entries', 'format=duration,bit_rate',
        '-of', 'json',
        filePath,
      ]);
      const parsed = JSON.parse(output) as {
        streams?: Array<{ codec_name?: string; width?: number; height?: number; pix_fmt?: string }>;
        format?: { duration?: string; bit_rate?: string };
      };
      const stream = parsed.streams?.[0];
      const duration = Number(parsed.format?.duration);
      const reportedBitRate = Number(parsed.format?.bit_rate);
      if (!stream || !Number(stream.width) || !Number(stream.height) || !duration) return null;
      return {
        codec: stream.codec_name ?? '',
        width: Number(stream.width),
        height: Number(stream.height),
        pixelFormat: stream.pix_fmt ?? '',
        duration,
        bitRate: reportedBitRate > 0 ? reportedBitRate : Math.round((fileSize * 8) / duration),
      };
    } catch {
      return null;
    }
  }

  private isCompatibleDelivery(filePath: string, probe: VideoProbe): boolean {
    const landscape = probe.width >= probe.height;
    const dimensionsFit = landscape
      ? probe.width <= 1280 && probe.height <= 720
      : probe.width <= 720 && probe.height <= 1280;
    return extname(filePath).toLowerCase() === '.mp4'
      && probe.codec === 'h264'
      && probe.pixelFormat === 'yuv420p'
      && dimensionsFit
      && probe.bitRate > 0
      && probe.bitRate <= MAX_DELIVERY_BIT_RATE;
  }

  private localUploadPath(fileUrl: string): string | null {
    const relativeUrl = fileUrl.slice('/uploads/'.length).replace(/^[/\\]+/, '');
    const filePath = resolve(this.uploadsRoot, relativeUrl);
    const safeRelative = relative(this.uploadsRoot, filePath);
    if (!safeRelative || safeRelative.startsWith('..') || resolve(this.uploadsRoot, safeRelative) !== filePath) return null;
    return filePath;
  }

  private uploadUrl(filePath: string): string | null {
    const safeRelative = relative(this.uploadsRoot, filePath);
    if (!safeRelative || safeRelative.startsWith('..')) return null;
    return '/uploads/' + safeRelative.replace(/\\/g, '/');
  }

  private runProcess(command: string, args: string[]): Promise<string> {
    return new Promise((resolveProcess, reject) => {
      const processHandle = spawn(command, args, { windowsHide: true });
      let stdout = '';
      let stderr = '';
      processHandle.stdout.on('data', (chunk: Buffer) => { stdout += chunk.toString(); });
      processHandle.stderr.on('data', (chunk: Buffer) => { stderr = (stderr + chunk.toString()).slice(-6000); });
      processHandle.on('error', reject);
      processHandle.on('close', (code) => {
        if (code === 0) resolveProcess(stdout);
        else reject(new Error(stderr.trim() || command + ' failed'));
      });
    });
  }
}
