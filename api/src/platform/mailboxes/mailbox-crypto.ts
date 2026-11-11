import { createCipheriv, createDecipheriv, randomBytes } from 'crypto';
export function encryptionKey(value?: string): Buffer {
  if (!value || !/^[a-f0-9]{64}$/i.test(value)) throw new Error('MAILBOX_ENCRYPTION_KEY must be 64 hexadecimal characters');
  return Buffer.from(value, 'hex');
}
export function encryptPassword(password: string, key: Buffer, email: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(Buffer.from(email));
  const encrypted = Buffer.concat([cipher.update(password, 'utf8'), cipher.final()]);
  return [iv, cipher.getAuthTag(), encrypted].map(b => b.toString('base64')).join('.');
}
export function decryptPassword(value: string, key: Buffer, email: string): string {
  const [iv, tag, content] = value.split('.').map(v => Buffer.from(v, 'base64'));
  const cipher = createDecipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(Buffer.from(email));
  cipher.setAuthTag(tag);
  return Buffer.concat([cipher.update(content), cipher.final()]).toString('utf8');
}
