import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException, type OnModuleDestroy } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { isEmail, isUUID } from 'class-validator';
import { DataSource } from 'typeorm';
import type { PlatformPrincipal } from '../auth/platform-user.decorator';
import { MailService, type MailMessage } from '../mail/mail.service';
import { meetingEmailHtml } from '../mail/mail.templates';
import type { CreateMeetingDto } from './meetings.dto';

export type Meeting = { id: string; email: string; title: string; startsAt: string; timeZone: string; language: 'en'|'lv'; status: string; reminderSentAt: string|null; confirmationSentAt: string|null; confirmationRequired: boolean; confirmationAttempts: number; attempts: number; createdAt: string };
const columns = 'id,email,title,"startsAt","timeZone",language,status,"reminderSentAt",attempts,"confirmationRequired","confirmationSentAt","confirmationAttempts","createdAt"';
export function meetingReminder(row: Meeting & { organizerName: string }): MailMessage {
  const lv = row.language === 'lv';
  const when = new Intl.DateTimeFormat(lv ? 'lv-LV' : 'en-GB', { dateStyle: 'full', timeStyle: 'short', timeZone: row.timeZone }).format(new Date(row.startsAt));
  const text = lv ? `Atg\u0101din\u0101jums par tik\u0161anos ar ${row.organizerName}.
${row.title}
Laiks: ${when} (${row.timeZone}).` : `You have a meeting with ${row.organizerName}.
${row.title}
Time: ${when} (${row.timeZone}).`;
  return { to: row.email, sender: 'invites', subject: `${lv ? 'Tik\u0161an\u0101s atg\u0101din\u0101jums' : 'Meeting reminder'}: ${row.organizerName}`, text, html: meetingEmailHtml({ ...row, reminder: true }) };
}
export function meetingConfirmation(row: Meeting & { organizerName: string }): MailMessage {
  const lv = row.language === 'lv';
  const when = new Intl.DateTimeFormat(lv ? 'lv-LV' : 'en-GB', { dateStyle: 'full', timeStyle: 'short', timeZone: row.timeZone }).format(new Date(row.startsAt));
  const heading = lv ? 'Tikšanās apstiprinājums' : 'Meeting booking confirmation';
  const text = lv ? `Jūsu tikšanās ar ${row.organizerName} ir rezervēta.
${row.title}
Datums un laiks: ${when} (${row.timeZone}).` : `Your meeting with ${row.organizerName} has been booked.
${row.title}
Date and time: ${when} (${row.timeZone}).`;
  return { to: row.email, sender: 'invites', subject: `${heading}: ${row.title}`, text, html: meetingEmailHtml({ ...row, reminder: false }) };
}
@Injectable()
export class MeetingsService implements OnModuleDestroy {
  private timer: NodeJS.Timeout | null = null;
  private running = false;
  private readonly logger = new Logger(MeetingsService.name);
  constructor(private readonly db: DataSource, private readonly mail: MailService) {}
  private async organization(user: PlatformPrincipal) {
    if (user.role !== 'organizer_owner' || !user.organizationId) throw new ForbiddenException('Only organiser owners can manage meetings.');
    const [org] = await this.db.query('SELECT id FROM organizations WHERE id=$1 AND "ownerUserId"=$2 AND status=\'active\'', [user.organizationId,user.id]);
    if (!org) throw new ForbiddenException('Your organiser account is unavailable.');
    return org.id as string;
  }
  async list(user: PlatformPrincipal) {
    const id = await this.organization(user);
    const meetings = await this.db.query(`SELECT ${columns} FROM organizer_meetings WHERE "organizationId"=$1 ORDER BY "startsAt" DESC LIMIT 200`, [id]);
    return { meetings, emailConfigured: this.mail.configured };
  }
  async create(user: PlatformPrincipal, input: CreateMeetingDto, now = new Date()) {
    const orgId = await this.organization(user);
    const email = input.email?.trim().toLowerCase();
    const title = input.title?.trim() || 'Meeting';
    const startsAt = new Date(input.startsAt);
    if (!email || !isEmail(email) || email.length>160 || title.length>160 || !Number.isFinite(startsAt.getTime()) || !/(Z|[+-]\d{2}:\d{2})$/i.test(input.startsAt) || !['en','lv'].includes(input.language) || !isUUID(input.requestId) || !input.timeZone || input.timeZone.length>80) throw new BadRequestException('Enter a valid email, meeting time and language.');
    try { new Intl.DateTimeFormat('en', {timeZone: input.timeZone}).format(startsAt); } catch { throw new BadRequestException('Choose a valid time zone.'); }
    const meeting = await this.db.transaction(async manager => {
      await manager.query('SELECT id FROM organizations WHERE id=$1 FOR UPDATE',[orgId]);
      const [existing] = await manager.query('SELECT * FROM organizer_meetings WHERE "organizationId"=$1 AND "requestId"=$2',[orgId,input.requestId]);
      if (existing) {
        if (existing.createdBy!==user.id || existing.email!==email || existing.title!==title || new Date(existing.startsAt).getTime()!==startsAt.getTime() || existing.timeZone!==input.timeZone || existing.language!==input.language) throw new ConflictException('This save reference has already been used.');
        return existing as Meeting;
      }
      if (startsAt.getTime()<=now.getTime()) throw new BadRequestException('Choose a meeting time in the future.');
      const [row] = await manager.query(`INSERT INTO organizer_meetings(id,"organizationId","createdBy","requestId",email,title,"startsAt","timeZone",language,"confirmationRetryAt")
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING ${columns}`, [randomUUID(),orgId,user.id,input.requestId,email,title,startsAt,input.timeZone,input.language,now]);
      return row as Meeting;
    });
    // The booking must commit before sending. The row lock prevents concurrent
    // retries of the same save from sending duplicate confirmations.
    try { await this.confirm(meeting.id, now); }
    catch (error) { this.logger.warn(`Meeting confirmation: ${String(error)}`); }
    const [saved] = await this.db.query(`SELECT ${columns} FROM organizer_meetings WHERE id=$1`, [meeting.id]);
    return saved as Meeting;
  }
  private async confirm(id: string, now: Date) {
    if (!this.mail.configured) return 0;
    return this.db.transaction(async manager => {
      const [row] = await manager.query(`SELECT m.*,o.name AS "organizerName" FROM organizer_meetings m JOIN organizations o ON o.id=m."organizationId"
        WHERE m.id=$1 AND m.status='scheduled' AND m."confirmationRequired"=true AND m."confirmationSentAt" IS NULL AND m."confirmationRetryAt"<=$2 AND o.status='active'
        FOR UPDATE OF m`, [id,now]);
      if (!row) return 0;
      let sent = false;
      try { sent = (await this.mail.send(meetingConfirmation(row))).sent; } catch { /* Retry provider failures. */ }
      const retryAt = new Date(now.getTime()+Math.min(1800000,30000*2**Math.min(row.confirmationAttempts,6)));
      await manager.query(`UPDATE organizer_meetings SET "confirmationSentAt"=$2,"confirmationAttempts"="confirmationAttempts"+1,"confirmationRetryAt"=$3 WHERE id=$1`, [id,sent?now:null,retryAt]);
      return sent ? 1 : 0;
    });
  }
  async cancel(user: PlatformPrincipal, id: string, now=new Date()) {
    const orgId = await this.organization(user);
    return this.db.transaction(async manager => {
      const [row] = await manager.query('SELECT * FROM organizer_meetings WHERE id=$1 AND "organizationId"=$2 FOR UPDATE',[id,orgId]);
      if (!row) throw new NotFoundException('Meeting not found.');
      if (row.status==='cancelled') return {cancelled:true};
      if (row.reminderSentAt || new Date(row.startsAt).getTime()<=now.getTime()) throw new ConflictException('Only upcoming meetings can be cancelled.');
      await manager.query('UPDATE organizer_meetings SET status=\'cancelled\' WHERE id=$1',[id]);
      return {cancelled:true};
    });
  }
  start() { if (this.timer) return; void this.sweep(); this.timer=setInterval(()=>void this.sweep(),30000);this.timer.unref(); }
  onModuleDestroy() { if(this.timer)clearInterval(this.timer);this.timer=null; }
  async sweep(now=new Date()) {
    if (this.running || !this.mail.configured) return 0;
    this.running=true;
    try {
      const pending = await this.db.query(`SELECT id FROM organizer_meetings WHERE status='scheduled' AND "confirmationRequired"=true AND "confirmationSentAt" IS NULL AND "confirmationRetryAt"<=$1 ORDER BY "createdAt" LIMIT 20`, [now]);
      for (const row of pending) await this.confirm(row.id, now);
      return await this.db.transaction(async manager=>{
        const rows=await manager.query(`SELECT m.*,o.name AS "organizerName" FROM organizer_meetings m JOIN organizations o ON o.id=m."organizationId"
          WHERE m.status='scheduled' AND m."reminderSentAt" IS NULL AND m."startsAt"<=$1 AND m."retryAt"<=$1 AND o.status='active'
          ORDER BY m."startsAt" LIMIT 20 FOR UPDATE OF m SKIP LOCKED`,[now]);
        let sent=0;
        for(const row of rows) {
          let delivered=false;
          try { delivered=(await this.mail.send(meetingReminder(row))).sent; } catch { /* Persist retries even when a provider throws. */ }
          if(delivered) { await manager.query('UPDATE organizer_meetings SET "reminderSentAt"=$2,attempts=attempts+1 WHERE id=$1',[row.id,now]);sent++; }
          else { const retryAt=new Date(now.getTime()+Math.min(1800000,30000*2**Math.min(row.attempts,6)));await manager.query('UPDATE organizer_meetings SET attempts=attempts+1,"retryAt"=$2 WHERE id=$1',[row.id,retryAt]); }
        }
        return sent;
      });
    } catch(error) { this.logger.warn(`Meeting reminder worker: ${String(error)}`);return 0; } finally {this.running=false;}
  }
}
