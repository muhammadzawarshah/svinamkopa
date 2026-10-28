import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PlatformUserEntity } from '../entities';
import { NotificationsService, type NotificationInput } from '../notifications/notifications.service';
import { TeamTaskEntity } from './team-task.entity';
import { formatTaskDeadline } from './task-deadline';

/** Persistent deadlines are recovered after restarts. Row locks and the inbox
 * dedupe key prevent duplicate alerts across concurrent API processes. */
@Injectable()
export class TaskDeadlineService implements OnModuleDestroy {
  private readonly logger = new Logger(TaskDeadlineService.name);
  private timer: NodeJS.Timeout | null = null;
  private running = false;
  constructor(
    @InjectRepository(TeamTaskEntity) private readonly tasks: Repository<TeamTaskEntity>,
    private readonly notifications: NotificationsService,
  ) {}

  /** Called by AppModule only after its additive schema setup has finished. */
  start() {
    if (this.timer) return;
    void this.sweep();
    this.timer = setInterval(() => void this.sweep(), 30_000);
    this.timer.unref();
  }
  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  async sweep(now = new Date()) {
    if (this.running) return;
    this.running = true;
    try {
      // Bound each pass while still catching up after an extended outage.
      for (let batch = 0; batch < 10; batch++) {
        const result = await this.tasks.manager.transaction(async manager => {
          const tasks = await manager.getRepository(TeamTaskEntity).createQueryBuilder('task')
            .where('task.dueAt <= :now', { now })
            .andWhere('task.overdueNotifiedAt IS NULL')
            .andWhere('(task.completedAt IS NULL OR task.completedAt > task.dueAt)')
            .orderBy('task.dueAt', 'ASC').addOrderBy('task.id', 'ASC').take(100)
            .setLock('pessimistic_write').setOnLocked('skip_locked').getMany();
          const deliveries: Array<{ recipients: string[]; input: NotificationInput }> = [];
          for (const task of tasks) {
            const member = await manager.findOneBy(PlatformUserEntity, { id: task.assigneeId });
            const wedding = task.weddingName ? ` for ${task.weddingName}` : '';
            const deadline = formatTaskDeadline(task.dueAt!);
            const detail = `"${task.title}"${wedding}`;
            const late = !!task.completedAt;
            const messages: Array<[string, string]> = [
              [task.assigneeId, late ? `You completed ${detail} after its deadline (${deadline}).` : `You have not completed ${detail} by its deadline (${deadline}).`],
              [task.organizerId, late ? `${member?.fullName ?? 'Your team member'} completed ${detail} after its deadline (${deadline}).` : `${member?.fullName ?? 'Your team member'} has not completed ${detail} by its deadline (${deadline}).`],
            ];
            for (const [userId, body] of messages) {
              const input: NotificationInput = { type: 'task_overdue', title: 'Task deadline missed', body,
                tenantId: task.tenantId, dedupeKey: `team-task-overdue:${task.id}` };
              const recipients = await this.notifications.enqueueUsers(manager, [userId], input);
              deliveries.push({ recipients, input });
            }
            task.overdueNotifiedAt = now;
            await manager.save(task);
          }

          const groupTasks: Array<{
            id: string;
            groupId: string;
            organizationId: string;
            organizerId: string;
            tenantId: string | null;
            weddingName: string | null;
            title: string;
            dueAt: Date;
            completedAt: Date | null;
            completedByName: string | null;
          }> = await manager.query(
            `SELECT id, "groupId", "organizationId", "organizerId", "tenantId", "weddingName", title, "dueAt", "completedAt", "completedByName"
             FROM team_chat_group_tasks
             WHERE "dueAt" <= $1
               AND "overdueNotifiedAt" IS NULL
               AND ("completedAt" IS NULL OR "completedAt" > "dueAt")
             ORDER BY "dueAt" ASC, id ASC
             LIMIT 100
             FOR UPDATE SKIP LOCKED`,
            [now],
          );
          for (const gTask of groupTasks) {
            const groups: Array<{ name: string }> = await manager.query(
              'SELECT name FROM team_chat_groups WHERE id = $1 LIMIT 1',
              [gTask.groupId],
            );
            const groupName = groups[0]?.name ?? 'Group';
            const memberRows: Array<{ id: string }> = await manager.query(
              `SELECT DISTINCT u.id
               FROM platform_users u
               LEFT JOIN team_chat_group_members gm ON gm."userId" = u.id AND gm."groupId" = $1
               WHERE u."organizationId" = $2
                 AND u.active = true
                 AND (gm."userId" IS NOT NULL OR u.id = $3)`,
              [gTask.groupId, gTask.organizationId, gTask.organizerId],
            );
            const userIds = memberRows.map(row => row.id);
            const wedding = gTask.weddingName ? ` for ${gTask.weddingName}` : '';
            const deadline = formatTaskDeadline(new Date(gTask.dueAt));
            const detail = `"${gTask.title}"${wedding} in "${groupName}"`;
            const late = !!gTask.completedAt;
            const body = late
              ? `${gTask.completedByName ?? 'A group member'} completed group task ${detail} after its deadline (${deadline}).`
              : `Group task ${detail} was not completed by its deadline (${deadline}).`;
            const input: NotificationInput = {
              type: 'task_overdue',
              title: `Group task deadline missed · ${groupName}`,
              body,
              tenantId: gTask.tenantId,
              dedupeKey: `group-task-overdue:${gTask.id}`,
            };
            const recipients = await this.notifications.enqueueUsers(manager, userIds, input);
            deliveries.push({ recipients, input });
            await manager.query(
              'UPDATE team_chat_group_tasks SET "overdueNotifiedAt" = $1 WHERE id = $2',
              [now, gTask.id],
            );
          }

          return { count: tasks.length + groupTasks.length, deliveries };
        });
        for (const { recipients, input } of result.deliveries) {
          await this.notifications.pushToUsers(recipients, input)
            .catch(error => this.logger.warn(`Deadline push could not be delivered: ${String(error)}`));
        }
        if (result.count < 100) break;
      }
    } catch (error) {
      this.logger.warn(`Task deadline check failed; it will retry: ${String(error)}`);
    } finally {
      this.running = false;
    }
  }
}
