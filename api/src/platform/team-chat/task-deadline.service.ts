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
          return { count: tasks.length, deliveries };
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
