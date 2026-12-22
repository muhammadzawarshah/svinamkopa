import { HttpException, BadGatewayException, BadRequestException, Injectable, NotFoundException, OnApplicationBootstrap, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';
import { ImapFlow } from 'imapflow';
import { simpleParser } from 'mailparser';
import { createTransport } from 'nodemailer';
import { lookup } from 'dns/promises';
import { isIP } from 'net';
import { decryptPassword, encryptionKey, encryptPassword } from './mailbox-crypto';
import { BulkMessageActionDto, MailboxDto, MessageActionDto, SendDto } from './mailboxes.dto';
import { extractDocxParagraphs, extractPptxSlides, extractXlsxRows } from './office-preview';
type Box = { id: string; email: string; name: string; imapHost: string; imapPort: number; smtpHost: string; smtpPort: number; username: string; secret: string | null; envPrefix: string | null };
@Injectable()
export class MailboxesService implements OnApplicationBootstrap {
  constructor(private readonly db: DataSource, private readonly config: ConfigService) {}
  async onApplicationBootstrap() {
    await this.db.query(`CREATE TABLE IF NOT EXISTS platform_mailboxes (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(), email varchar(320) UNIQUE NOT NULL, name varchar(100) NOT NULL,
      "imapHost" varchar(253) NOT NULL, "imapPort" integer NOT NULL DEFAULT 993,
      "smtpHost" varchar(253) NOT NULL, "smtpPort" integer NOT NULL DEFAULT 465,
      username varchar(320) NOT NULL, secret text, "envPrefix" varchar(100), "createdAt" timestamptz NOT NULL DEFAULT now())`);
    await this.db.query(`CREATE TABLE IF NOT EXISTS platform_mailbox_audit (id bigserial PRIMARY KEY, "mailboxId" uuid, "actorId" uuid NOT NULL, action varchar(60) NOT NULL, "createdAt" timestamptz NOT NULL DEFAULT now())`);
    await this.db.query(`CREATE TABLE IF NOT EXISTS platform_mailbox_seeds (email varchar(320) PRIMARY KEY)`);
    const domain = this.config.get('MAILBOX_DOMAIN', 'svinamkopa.lv');
    const seeds = new Map(['abhi', 'aija', 'zee', 'support', 'info'].map(local => [`${local}@${domain}`, { name: local[0].toUpperCase() + local.slice(1), prefix: `MAILBOX_${local.toUpperCase()}` }]));
    for (const prefix of ['SMTP', 'SMTP_SECURITY', 'SMTP_INVITES']) {
      const email = this.config.get<string>(`${prefix}_USER`)?.trim().toLowerCase();
      if (email && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) && !seeds.has(email)) seeds.set(email, { name: email.split('@')[0], prefix: '' });
    }
    for (const [email, seed] of seeds) {
      await this.db.query(`WITH seed AS (INSERT INTO platform_mailbox_seeds(email) VALUES ($1) ON CONFLICT DO NOTHING RETURNING email) INSERT INTO platform_mailboxes (email,name,"imapHost","smtpHost",username,"envPrefix") SELECT email,$2,$3,$4,email,$5 FROM seed ON CONFLICT(email) DO NOTHING`,
        [email, seed.name, this.config.get('IMAP_HOST', 'imap.mymangomail.com'), this.config.get('SMTP_HOST', 'smtp.mymangomail.com'), seed.prefix || null]);
    }
  }
  private key() {
    try { return encryptionKey(this.config.get('MAILBOX_ENCRYPTION_KEY')); }
    catch { throw new ServiceUnavailableException('Mailbox credential storage needs MAILBOX_ENCRYPTION_KEY configured on the server.'); }
  }
  private password(box: Box) {
    if (box.secret) return decryptPassword(box.secret, this.key(), box.email);
    const own = box.envPrefix && this.config.get<string>(`${box.envPrefix}_PASS`);
    if (own) return own;
    for (const prefix of ['SMTP', 'SMTP_SECURITY', 'SMTP_INVITES']) {
      if (this.config.get<string>(`${prefix}_USER`)?.toLowerCase() === box.email && this.config.get(`${prefix}_PASS`)) return this.config.get<string>(`${prefix}_PASS`)!;
    }
    throw new BadRequestException('Setup required: edit this mailbox and enter its existing email password.');
  }
  private async box(id: string): Promise<Box> {
    const [box] = await this.db.query('SELECT * FROM platform_mailboxes WHERE id=$1', [id]);
    if (!box) throw new NotFoundException('Mailbox not found');
    return box;
  }
  async list() {
    const rows: Box[] = await this.db.query('SELECT * FROM platform_mailboxes ORDER BY "createdAt",email');
    return rows.map(({ secret, envPrefix, ...box }) => {
      let configured = false;
      try { configured = !!this.password({ ...box, secret, envPrefix }); } catch { /* setup needed */ }
      return { ...box, configured };
    });
  }
  // Reject private and reserved destinations. Connections use the validated IP,
  // while TLS verifies the original hostname, preventing DNS rebinding.
  private async host(host: string) {
    if (!/^[a-z0-9][a-z0-9.-]+[a-z0-9]$/i.test(host) || isIP(host)) throw new BadRequestException('Use a public mail server hostname');
    const addresses = await lookup(host, { family: 4, all: true });
    if (!addresses.length || addresses.some(({ address }) => {
      const [a,b] = address.split('.').map(Number);
      return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && (b === 168 || b === 0)) || (a === 100 && b >= 64 && b <= 127) || (a === 198 && (b === 18 || b === 19));
    })) throw new BadRequestException('Mail servers must resolve to public IP addresses');
    return addresses[0].address;
  }
  private async audit(id: string, actor: string, action: string) {
    await this.db.query('INSERT INTO platform_mailbox_audit ("mailboxId","actorId",action) VALUES ($1,$2,$3)', [id, actor, action]);
  }
  async save(dto: MailboxDto, actor: string, id?: string) {
    const email = dto.email.toLowerCase().trim();
    const existing = id ? await this.box(id) : null;
    if (existing && existing.email !== email) throw new BadRequestException('Mailbox address cannot be changed; connect a new mailbox instead');
    await this.host(dto.imapHost); await this.host(dto.smtpHost);
    if (!existing && !dto.password) throw new BadRequestException('Enter the existing mailbox password');
    const secret = dto.password ? encryptPassword(dto.password, this.key(), email) : existing?.secret;
    try {
      const [row] = await this.db.query(`INSERT INTO platform_mailboxes (id,email,name,"imapHost","imapPort","smtpHost","smtpPort",username,secret) VALUES (COALESCE($1::uuid,gen_random_uuid()),$2,$3,$4,$5,$6,$7,$8,$9)
        ON CONFLICT(id) DO UPDATE SET name=EXCLUDED.name,"imapHost"=EXCLUDED."imapHost","imapPort"=EXCLUDED."imapPort","smtpHost"=EXCLUDED."smtpHost","smtpPort"=EXCLUDED."smtpPort",username=EXCLUDED.username,secret=EXCLUDED.secret RETURNING id`,
      [id ?? null,email,dto.name,dto.imapHost,dto.imapPort,dto.smtpHost,dto.smtpPort,dto.username || email,secret]);
      await this.audit(row.id, actor, 'settings-saved');
      return { id: row.id };
    } catch (error) {
      if ((error as { code?: string }).code === '23505') throw new BadRequestException('This mailbox is already connected');
      throw error;
    }
  }
  private async connect<T>(id: string, run: (client: ImapFlow, box: Box) => Promise<T>): Promise<T> {
    const box = await this.box(id);
    const pass = this.password(box);
    const address = await this.host(box.imapHost);
    const client = new ImapFlow({ host: address, port: box.imapPort, secure: true, tls: { servername: box.imapHost }, auth: { user: box.username, pass }, logger: false, connectionTimeout: 15000, greetingTimeout: 15000, socketTimeout: 30000 });
    client.on('error', () => { /* operation reports a sanitized error */ });
    try { await client.connect(); return await run(client, box); }
    catch (error) {
      if (error instanceof HttpException) throw error;
      throw new BadGatewayException('Email provider operation failed. Check mailbox credentials and server settings, then refresh before retrying.');
    } finally { await client.logout().catch(() => client.close()); }
  }
  private async smtp(box: Box) {
    return createTransport({ host: await this.host(box.smtpHost), port: box.smtpPort, secure: box.smtpPort === 465, requireTLS: true, tls: { servername: box.smtpHost }, auth: { user: box.username, pass: this.password(box) }, connectionTimeout: 15000, greetingTimeout: 15000, socketTimeout: 30000, disableFileAccess: true, disableUrlAccess: true });
  }
  async test(id: string, actor: string) {
    await this.connect(id, async () => true);
    const transport = await this.smtp(await this.box(id));
    try { await transport.verify(); } catch { throw new BadGatewayException('SMTP connection failed. Check sending credentials and settings.'); } finally { transport.close(); }
    await this.audit(id, actor, 'connection-tested'); return { ok: true };
  }
  async folders(id: string) {
    return this.connect(id, async client => (await client.list({ statusQuery: { unseen: true, messages: true } })).filter(f => !f.flags.has('\\Noselect')).map(f => ({ path: f.path, name: f.name, specialUse: f.specialUse, unread: f.status?.unseen ?? 0, total: f.status?.messages ?? 0 })));
  }
  private async trashFolder(client: ImapFlow, create = false) {
    const folders = await client.list();
    const trash = folders.find(f => f.specialUse === '\\Trash') || folders.find(f => /(^|[/.])(trash|deleted items|deleted messages|bin)$/i.test(f.path));
    if (trash) return trash.path;
    if (!create) throw new BadRequestException('This is not the Trash folder. Move the message to Trash first.');
    const inbox = folders.find(f => f.path.toUpperCase() === 'INBOX');
    const path = inbox?.delimiter === '.' ? 'INBOX.Trash' : 'Trash';
    await client.mailboxCreate(path);
    return path;
  }
  private async spamFolder(client: ImapFlow, create = false) {
    const folders = await client.list();
    const spam = folders.find(f => f.specialUse === '\\Junk') || folders.find(f => /(^|[/.])(spam|junk|junk email|bulk)$/i.test(f.path));
    if (spam) return spam.path;
    if (!create) throw new BadRequestException('No Spam folder was found on this mailbox.');
    const inbox = folders.find(f => f.path.toUpperCase() === 'INBOX');
    const path = inbox?.delimiter === '.' ? 'INBOX.Junk' : 'Junk';
    await client.mailboxCreate(path);
    return path;
  }
  private selectiveDeletion(client: ImapFlow) {
    return client.capabilities.has('UIDPLUS') || client.enabled.has('IMAP4REV2') || (client.capabilities.has('IMAP4rev2') && !client.capabilities.has('IMAP4rev1'));
  }
  private async open(client: ImapFlow, folder: string, validity?: string) {
    const box = await client.mailboxOpen(folder);
    if (validity && box.uidValidity.toString() !== validity) throw new BadRequestException('Folder changed on the mail server. Refresh the message list.');
    return box;
  }
  /** Mailboxes the server can log in to right now (credentials stored or in env). */
  async watchable(): Promise<Array<{ id: string; email: string }>> {
    return (await this.list()).filter(box => box.configured).map(box => ({ id: box.id, email: box.email }));
  }
  /**
   * INBOX messages that arrived after `afterUid`, for the new-mail watcher.
   * Read-only: nothing is marked seen. With no `afterUid` (or a changed UID
   * validity) it only reports where the inbox stands, so existing mail is
   * never announced as new.
   */
  async inboxSince(id: string, validity: string | null, afterUid: number | null, max = 20) {
    return this.connect(id, async (client, box) => {
      const inbox = await client.mailboxOpen('INBOX', { readOnly: true });
      const currentValidity = inbox.uidValidity.toString();
      const lastUid = Math.max(0, Number(inbox.uidNext ?? 1) - 1);
      if (afterUid === null || validity !== currentValidity) return { validity: currentValidity, lastUid, items: [] };
      if (lastUid <= afterUid) return { validity: currentValidity, lastUid: afterUid, items: [] };
      const fetched = await client.fetchAll(`${afterUid + 1}:*`, { envelope: true }, { uid: true });
      const items = fetched
        .filter(m => m.uid > afterUid)
        .sort((a, b) => a.uid - b.uid)
        .filter(m => !(m.envelope?.from || []).some(a => a.address?.toLowerCase() === box.email.toLowerCase()))
        .slice(-max)
        .map(m => {
          const from = m.envelope?.from?.[0];
          return {
            uid: m.uid,
            subject: m.envelope?.subject || '(No subject)',
            fromName: from?.name || from?.address || 'Unknown sender',
            fromAddress: from?.address || '',
            isReply: !!m.envelope?.inReplyTo || /^\s*(re|aw|sv|atb)\s*:/i.test(m.envelope?.subject || ''),
          };
        });
      const newest = fetched.reduce((n, m) => Math.max(n, m.uid), afterUid);
      return { validity: currentValidity, lastUid: Math.max(lastUid, newest), items };
    });
  }
  async messages(id: string, folder: string, page: number, search: string) {
    return this.connect(id, async client => {
      const box = await this.open(client, folder);
      const result = await client.search(search ? { text: search } : { all: true }, { uid: true });
      const uids = (result || []).sort((a,b) => b-a);
      const selected = uids.slice((page-1)*30, page*30);
      const items = selected.length ? await client.fetchAll(selected, { envelope: true, flags: true, size: true }, { uid: true }) : [];
      return { total: uids.length, page, validity: box.uidValidity.toString(), items: items.sort((a,b) => b.uid-a.uid).map(m => ({ uid: m.uid, subject: m.envelope?.subject || '(No subject)', from: m.envelope?.from?.map(a => a.name ? `${a.name} <${a.address}>` : a.address).join(', '), to: m.envelope?.to?.map(a => a.name ? `${a.name} <${a.address}>` : a.address).join(', ') || '', date: m.envelope?.date, read: m.flags?.has('\\Seen'), starred: m.flags?.has('\\Flagged'), size: m.size })) };
    });
  }
  private async parsed(client: ImapFlow, folder: string, uid: number, validity: string) {
    await this.open(client, folder, validity);
    const meta = await client.fetchOne(String(uid), { size: true }, { uid: true });
    if (!meta) throw new NotFoundException('Message not found');
    if ((meta.size || 0) > 20 * 1024 * 1024) throw new BadRequestException('Messages over 20 MB must be opened in your provider webmail');
    const message = await client.fetchOne(String(uid), { source: true }, { uid: true });
    if (!message || !message.source) throw new NotFoundException('Message not found');
    return simpleParser(message.source, { skipHtmlToText: false, skipTextToHtml: true });
  }
  async message(id: string, folder: string, uid: number, validity: string, actor: string) {
    return this.connect(id, async client => {
      const m = await this.parsed(client, folder, uid, validity);
      await client.messageFlagsAdd(uid, ['\\Seen'], { uid: true });
      await this.audit(id, actor, 'message-read');
      return { subject: m.subject, from: m.from?.text, replyTo: m.replyTo?.value?.[0]?.address || m.from?.value?.[0]?.address, to: Array.isArray(m.to) ? m.to.map(t => t.text).join(', ') : m.to?.text, date: m.date, text: m.text || '(No plain text content)', messageId: m.messageId, references: m.references, attachments: m.attachments.map((a,index) => ({ index, filename: a.filename || 'attachment', size: a.size, contentType: a.contentType || 'application/octet-stream' })) };
    });
  }
  async attachment(id: string, folder: string, uid: number, validity: string, index: number, actor: string) {
    return this.connect(id, async client => {
      const m = await this.parsed(client, folder, uid, validity);
      const a = m.attachments[index];
      if (!a) throw new NotFoundException('Attachment not found');
      await this.audit(id, actor, 'attachment-downloaded'); return a;
    });
  }
  async attachmentPreview(id: string, folder: string, uid: number, validity: string, index: number, actor: string) {
    return this.connect(id, async client => {
      const m = await this.parsed(client, folder, uid, validity);
      const a = m.attachments[index];
      if (!a) throw new NotFoundException('Attachment not found');
      await this.audit(id, actor, 'attachment-previewed');
      const filename = a.filename || 'attachment';
      const ext = filename.includes('.') ? filename.split('.').pop()!.toLowerCase() : '';
      const ct = (a.contentType || 'application/octet-stream').toLowerCase();
      const base = { filename, size: a.size, contentType: ct };

      if (ext === 'pdf' || ct === 'application/pdf') return { ...base, kind: 'pdf' as const };
      if (['png', 'jpg', 'jpeg', 'gif', 'webp'].includes(ext) || /^image\/(png|jpeg|gif|webp)$/.test(ct)) {
        return { ...base, kind: 'image' as const };
      }
      if (['mp4', 'webm', 'mov'].includes(ext) || /^video\/(mp4|webm)$/.test(ct)) return { ...base, kind: 'video' as const };
      if (['mp3', 'wav', 'm4a', 'ogg'].includes(ext) || /^audio\//.test(ct)) return { ...base, kind: 'audio' as const };
      if (ext === 'pptx' || ct.includes('presentationml')) {
        return { ...base, kind: 'slides' as const, slides: extractPptxSlides(a.content) };
      }
      if (ext === 'docx' || ct.includes('wordprocessingml')) {
        return { ...base, kind: 'document' as const, paragraphs: extractDocxParagraphs(a.content) };
      }
      if (ext === 'xlsx' || ct.includes('spreadsheetml')) {
        return { ...base, kind: 'sheet' as const, rows: extractXlsxRows(a.content) };
      }
      if (['txt', 'csv', 'json', 'md', 'log'].includes(ext) || ct === 'text/plain' || ct === 'text/csv' || ct === 'application/json') {
        return { ...base, kind: 'text' as const, text: a.content.toString('utf8').slice(0, 200_000) };
      }
      return { ...base, kind: 'unsupported' as const };
    });
  }
  async action(id: string, folder: string, uid: number, validity: string, dto: MessageActionDto, actor: string) {
    return this.connect(id, async client => {
      await this.open(client, folder, validity);
      const exists = await client.fetchOne(String(uid), { uid: true }, { uid: true });
      if (!exists) throw new NotFoundException('Message no longer exists. Refresh the inbox.');
      // Without MOVE or UIDPLUS, the provider can expunge unrelated messages
      // previously marked Deleted by another mail client. Never use that fallback.
      if (['trash', 'move', 'spam'].includes(dto.action) && !client.capabilities.has('MOVE') && !this.selectiveDeletion(client)) {
        throw new BadRequestException('This provider does not support moving individual messages safely. Use its webmail for this operation.');
      }
      if (dto.action === 'trash') {
        const trash = await this.trashFolder(client, true);
        if (folder === trash) throw new BadRequestException('This message is already in Trash.');
        if (!await client.messageMove(uid, trash, { uid: true })) throw new BadRequestException('Message could not be moved to Trash');
      } else if (dto.action === 'spam') {
        const spam = await this.spamFolder(client, true);
        if (folder === spam) throw new BadRequestException('This message is already in Spam.');
        if (!await client.messageMove(uid, spam, { uid: true })) throw new BadRequestException('Message could not be moved to Spam');
      } else if (dto.action === 'delete') {
        const trash = await this.trashFolder(client);
        if (folder !== trash) throw new BadRequestException('Permanent deletion is only allowed from Trash.');
        if (!this.selectiveDeletion(client)) throw new BadRequestException('This provider does not support deleting individual messages safely. Use its webmail for permanent deletion.');
        if (!await client.messageDelete(uid, { uid: true })) throw new BadRequestException('Message could not be deleted');
      } else if (dto.action === 'move') {
        if (!dto.destination) throw new BadRequestException('Choose a destination folder');
        if (!await client.messageMove(uid, dto.destination, { uid: true })) throw new BadRequestException('Message could not be moved');
      } else {
        const flag = ['read','unread'].includes(dto.action) ? '\\Seen' : '\\Flagged';
        const ok = ['read','star'].includes(dto.action) ? await client.messageFlagsAdd(uid,[flag],{uid:true}) : await client.messageFlagsRemove(uid,[flag],{uid:true});
        if (!ok) throw new BadRequestException('Message could not be updated');
      }
      await this.audit(id, actor, dto.action); return { ok: true };
    });
  }
  async bulkAction(id: string, folder: string, validity: string, dto: BulkMessageActionDto, actor: string) {
    const uids = [...new Set(dto.uids)];
    if (!uids.length) throw new BadRequestException('Select at least one email');
    return this.connect(id, async client => {
      await this.open(client, folder, validity);
      if (dto.action === 'trash') {
        if (!client.capabilities.has('MOVE') && !this.selectiveDeletion(client)) {
          throw new BadRequestException('This provider does not support moving messages safely. Use its webmail for this operation.');
        }
        const trash = await this.trashFolder(client, true);
        if (folder === trash) throw new BadRequestException('Selected emails are already in Trash.');
        if (!await client.messageMove(uids, trash, { uid: true })) throw new BadRequestException('Selected emails could not be moved to Trash');
      } else if (dto.action === 'spam') {
        if (!client.capabilities.has('MOVE') && !this.selectiveDeletion(client)) {
          throw new BadRequestException('This provider does not support moving messages safely. Use its webmail for this operation.');
        }
        const spam = await this.spamFolder(client, true);
        if (folder === spam) throw new BadRequestException('Selected emails are already in Spam.');
        if (!await client.messageMove(uids, spam, { uid: true })) throw new BadRequestException('Selected emails could not be moved to Spam');
      } else if (dto.action === 'read' || dto.action === 'unread') {
        const ok = dto.action === 'read'
          ? await client.messageFlagsAdd(uids, ['\\Seen'], { uid: true })
          : await client.messageFlagsRemove(uids, ['\\Seen'], { uid: true });
        if (!ok) throw new BadRequestException('Selected emails could not be updated');
      } else {
        const trash = await this.trashFolder(client);
        if (folder !== trash) throw new BadRequestException('Permanent deletion is only allowed from Trash.');
        if (!this.selectiveDeletion(client)) throw new BadRequestException('This provider does not support deleting messages safely. Use its webmail for permanent deletion.');
        if (!await client.messageDelete(uids, { uid: true })) throw new BadRequestException('Selected emails could not be deleted');
      }
      await this.audit(id, actor, `bulk-${dto.action}`);
      return { ok: true, count: uids.length };
    });
  }
  async send(id: string, dto: SendDto, actor: string, draft = false, attachments: Array<{ filename: string; content: Buffer }> = []) {
    return this.connect(id, async (client, box) => {
      let combinedAttachments = [...attachments];
      if (dto.forwardUid || dto.forwardFolder || dto.forwardValidity) {
        if (!dto.forwardUid || !dto.forwardFolder || !dto.forwardValidity || /[\r\n\0]/.test(dto.forwardFolder)) throw new BadRequestException('Choose the original message again to forward its attachments.');
        const original = await this.parsed(client, dto.forwardFolder, Number(dto.forwardUid), dto.forwardValidity);
        combinedAttachments = [...original.attachments.map(a => ({ filename: a.filename || 'attachment', content: a.content })), ...combinedAttachments];
      }
      if (combinedAttachments.length > 5 || combinedAttachments.some(a => a.content.length > 5*1024*1024) || combinedAttachments.reduce((n,a) => n+a.content.length,0) > 10*1024*1024) {
        throw new BadRequestException('Attachments must be at most 5 files, 5 MB each and 10 MB total. Remove original attachments from the forward or send fewer files.');
      }
      const folders = await client.list();
      const special = draft ? '\\Drafts' : '\\Sent';
      let target = folders.find(f => f.specialUse === special)?.path;
      if (!target) {
        target = draft ? 'Drafts' : 'Sent';
        if (!folders.some(f => f.path === target)) await client.mailboxCreate(target);
      }
      const message = { attachments: combinedAttachments, from: { name: box.name, address: box.email }, to: dto.to, cc: dto.cc, bcc: draft ? dto.bcc : undefined, subject: dto.subject || '', text: dto.text, inReplyTo: dto.inReplyTo, references: dto.references, disableFileAccess: true, disableUrlAccess: true };
      const composer = createTransport({ streamTransport: true, buffer: true });
      const raw = await composer.sendMail(message);
      if (draft) {
        await client.append(target, raw.message as Buffer, ['\\Draft']);
        await this.audit(id, actor, 'draft-saved'); return { sent: false, draft: true };
      }
      const transport = await this.smtp(box);
      try {
        const result = await transport.sendMail({ envelope: { from: box.email, to: [dto.to, dto.cc, dto.bcc].filter((v): v is string => !!v) }, raw: raw.message });
        if (result.rejected?.length) throw new BadGatewayException('Some recipients were rejected; check Sent before retrying.');
      } catch { throw new BadGatewayException('Sending failed or delivery is uncertain. Check provider webmail before retrying to avoid duplicates.'); }
      finally { transport.close(); }
      let warning: string | undefined;
      try { await client.append(target, raw.message as Buffer, ['\\Seen']); } catch { warning = 'Email sent, but the Sent copy could not be saved. Do not resend.'; }
      try { await this.audit(id, actor, 'message-sent'); } catch { warning = warning || 'Email sent, but its audit record could not be saved. Do not resend.'; }
      return { sent: true, messageId: raw.messageId, warning };
    });
  }
  async remove(id: string, actor: string) {
    await this.box(id); await this.audit(id, actor, 'mailbox-disconnected');
    await this.db.query('DELETE FROM platform_mailboxes WHERE id=$1', [id]);
    return { ok: true };
  }
}
