import { BadRequestException } from '@nestjs/common';
import { realpath, stat } from 'fs/promises';
import { resolve, sep } from 'path';
import type { EntityManager } from 'typeorm';

export const DATA_TABLES = ['wedding_config', 'events', 'family_members', 'gallery_items', 'guest_uploads', 'carousel_slides', 'payment_methods', 'faq_entries', 'support_questions', 'comments', 'guests', 'ai_notes'] as const;
export async function readWeddingData(manager: EntityManager, tenantId: string) {
  const data: Record<string, Record<string, unknown>[]> = {};
  for (const table of DATA_TABLES) data[table] = await manager.query(`SELECT * FROM "${table}" WHERE "tenantId" = $1`, [tenantId]);
  return data;
}
const MEDIA_KEYS = new Set(['fileUrl','originalFileUrl','voiceNoteUrl','voice_note_url','imageUrl','images','photoUrl','heroBackgroundUrl','heroPhotoUrl','memoriesCoverUrl','recordingUrl','videoUrl','qrImageUrl','qrCodeUrl','backgroundUrl','mediaUrl','qrUrl','logoUrl','avatarUrl','audioUrl']);
export function mediaUrls(value: unknown): Set<string> {
  const urls = new Set<string>();
  const visit = (item: unknown, media = false) => {
    if (typeof item === 'string' && media) {
      if (item.startsWith('/uploads/')) item.split(',').filter(url=>url.startsWith('/uploads/')).forEach(url=>urls.add(url));
      else if (item.startsWith('[')) { try { visit(JSON.parse(item), true); } catch {} }
    } else if (Array.isArray(item)) item.forEach(v => visit(v, media));
    else if (item && typeof item === 'object') Object.entries(item).forEach(([k,v]) => visit(v, MEDIA_KEYS.has(k) || (media && /^i_[a-f0-9]{8}$/.test(k))));
  };
  visit(value); return urls;
}
/** Only flat, real files in the upload directory. No traversal, hidden files or symlinks outside it. */
export async function localMedia(url: string) {
  if (!/^\/uploads\/[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(url)) throw new BadRequestException('Invalid media file');
  const root = await realpath(resolve(process.cwd(), 'uploads'));
  const file = await realpath(resolve(root, url.slice('/uploads/'.length)));
  if (!file.startsWith(root + sep)) throw new BadRequestException('Invalid media file');
  const info = await stat(file);
  if (!info.isFile()) throw new BadRequestException('Invalid media file');
  return { path: file, size: info.size };
}
export function redactData(value: unknown): unknown {
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map(redactData);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).filter(([key]) => !/password|token|secret|reactorId|ipAddress|^ip$|userAgent|moderatedBy/i.test(key)).map(([key,item]) => [key,redactData(item)]));
}
