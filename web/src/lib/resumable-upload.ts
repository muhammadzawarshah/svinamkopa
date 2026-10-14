import { API_URL, tenantHeaders } from '@/lib/config';

const CHUNK_THRESHOLD = 8 * 1024 * 1024;
const REQUEST_ATTEMPTS = 5;
const STORAGE_PREFIX = 'wedding:resumable-upload:';

export type UploadedGuestMedia = {
  url: string;
  fileName: string;
  size: number;
  mimeType?: string;
  width?: number;
  height?: number;
  blurhash?: string;
};

type InitialiseResponse = {
  uploadId: string;
  chunkSize: number;
  uploadedChunks: number[];
  completed?: UploadedGuestMedia;
};

class UploadHttpError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = 'UploadHttpError';
  }
}

function storageKey(file: File) {
  const value = [file.name, file.size, file.lastModified, file.type].join('|');
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return STORAGE_PREFIX + (hash >>> 0).toString(16);
}

function readUploadId(file: File) {
  try {
    return localStorage.getItem(storageKey(file)) ?? undefined;
  } catch {
    return undefined;
  }
}

function rememberUploadId(file: File, uploadId: string) {
  try {
    localStorage.setItem(storageKey(file), uploadId);
  } catch {
    // Private browsing or full browser storage must never block an upload.
  }
}

function forgetUploadId(file: File) {
  try {
    localStorage.removeItem(storageKey(file));
  } catch {
    // Nothing else is required when storage is unavailable.
  }
}

async function responseError(response: Response) {
  const payload = await response.json().catch(() => null) as { message?: string | string[] } | null;
  const detail = Array.isArray(payload?.message) ? payload.message.join(', ') : payload?.message;
  return new UploadHttpError(detail || 'Upload request failed (' + response.status + ')', response.status);
}

function isTransient(error: unknown) {
  if (error instanceof UploadHttpError) {
    return error.status === 408 || error.status === 425 || error.status === 429 || error.status >= 500;
  }
  return error instanceof TypeError;
}

function delay(milliseconds: number) {
  return new Promise((resolve) => window.setTimeout(resolve, milliseconds));
}

async function waitForConnection() {
  if (typeof navigator === 'undefined' || navigator.onLine) return;
  await Promise.race([
    new Promise<void>((resolve) => window.addEventListener('online', () => resolve(), { once: true })),
    delay(15_000),
  ]);
}

async function retryRequest<T>(request: () => Promise<T>, attempts = REQUEST_ATTEMPTS): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      return await request();
    } catch (error) {
      lastError = error;
      if (!isTransient(error) || attempt === attempts - 1) throw error;
      await waitForConnection();
      const backoff = Math.min(12_000, 700 * 2 ** attempt);
      await delay(backoff + Math.round(Math.random() * 350));
    }
  }
  throw lastError;
}

async function jsonRequest<T>(path: string, init: RequestInit): Promise<T> {
  const response = await fetch(API_URL + path, {
    ...init,
    headers: { ...tenantHeaders(), ...init.headers },
  });
  if (!response.ok) throw await responseError(response);
  return response.json() as Promise<T>;
}

async function legacyUpload(file: File, onProgress?: (uploadedBytes: number) => void) {
  const result = await retryRequest(async () => {
    const form = new FormData();
    form.append('file', file);
    return jsonRequest<UploadedGuestMedia>('/uploads/file', { method: 'POST', body: form });
  });
  onProgress?.(file.size);
  return result;
}

function uploadedByteCount(fileSize: number, chunkSize: number, chunks: Set<number>) {
  let total = 0;
  chunks.forEach((index) => {
    const start = index * chunkSize;
    if (start < fileSize) total += Math.min(chunkSize, fileSize - start);
  });
  return Math.min(fileSize, total);
}

async function chunkedUpload(
  file: File,
  onProgress?: (uploadedBytes: number) => void,
  allowSessionRestart = true,
): Promise<UploadedGuestMedia> {
  const savedUploadId = readUploadId(file);
  let activeUploadId = savedUploadId;
  try {
    const initialised = await retryRequest(() => jsonRequest<InitialiseResponse>('/uploads/file/init', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fileName: file.name,
        fileSize: file.size,
        mimeType: file.type,
        lastModified: file.lastModified,
        uploadId: savedUploadId,
      }),
    }));

    if (initialised.completed) {
      onProgress?.(file.size);
      return initialised.completed;
    }

    activeUploadId = initialised.uploadId;
    rememberUploadId(file, initialised.uploadId);
    const uploaded = new Set(initialised.uploadedChunks);
    let uploadedBytes = uploadedByteCount(file.size, initialised.chunkSize, uploaded);
    onProgress?.(uploadedBytes);
    const totalChunks = Math.ceil(file.size / initialised.chunkSize);

    for (let index = 0; index < totalChunks; index += 1) {
      if (uploaded.has(index)) continue;
      const start = index * initialised.chunkSize;
      const end = Math.min(file.size, start + initialised.chunkSize);
      const part = file.slice(start, end, file.type || 'application/octet-stream');
      await retryRequest(async () => {
        const form = new FormData();
        form.append('chunk', part, 'chunk-' + index);
        await jsonRequest<{ received: boolean }>('/uploads/file/chunk/' + encodeURIComponent(initialised.uploadId) + '/' + index, {
          method: 'POST',
          body: form,
        });
      });
      uploaded.add(index);
      uploadedBytes += part.size;
      onProgress?.(Math.min(file.size, uploadedBytes));
    }

    const completed = await retryRequest(() => jsonRequest<UploadedGuestMedia>(
      '/uploads/file/complete/' + encodeURIComponent(initialised.uploadId),
      { method: 'POST' },
    ));
    onProgress?.(file.size);
    return completed;
  } catch (error) {
    // An expired/corrupt saved session is discarded once, then the same file
    // starts a fresh session. Other failures keep the id for a later resume.
    if (
      allowSessionRestart
      && activeUploadId
      && error instanceof UploadHttpError
      && (error.status === 404 || error.status === 409)
    ) {
      forgetUploadId(file);
      return chunkedUpload(file, onProgress, false);
    }
    throw error;
  }
}

/**
 * Small files keep the fast single-request path. Larger files use a resumable
 * protocol so a brief mobile-network failure retries only a 4 MB piece.
 */
export async function uploadGuestMedia(file: File, onProgress?: (uploadedBytes: number) => void) {
  if (file.size <= CHUNK_THRESHOLD) return legacyUpload(file, onProgress);
  try {
    return await chunkedUpload(file, onProgress);
  } catch (error) {
    // Safe rolling-deploy fallback while an older API version is still live.
    if (error instanceof UploadHttpError && (error.status === 404 || error.status === 405)) {
      return legacyUpload(file, onProgress);
    }
    throw error;
  }
}

/** Clear the resumable session only after the upload's database record exists. */
export function clearGuestMediaUpload(file: File) {
  forgetUploadId(file);
}
