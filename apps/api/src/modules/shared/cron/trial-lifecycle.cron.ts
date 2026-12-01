import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from '@common/prisma/prisma.service';
import { PgJobQueueService } from '../events/pg-job-queue.service';

@Injectable()
export class TrialLifecycleCron implements OnModuleInit {
  private readonly logger = new Logger(TrialLifecycleCron.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jobQueue: PgJobQueueService,
  ) {}

  async onModuleInit(): Promise<void> {
    this.logger.log('Trial lifecycle cron initialized');
  }

  /**
   * Daily cron to check trial status and enqueue lifecycle jobs
   * Runs at 8:00 AM every day
   */
  @Cron('0 8 * * *', { name: 'trial-lifecycle-check' })
  async checkTrialStatus(): Promise<void> {
    this.logger.log('Running trial lifecycle check...');

    const now = new Date();
    const sevenDaysFromNow = new Date(now.getTime() + 7 * 86400000);
    const threeDaysFromNow = new Date(now.getTime() + 3 * 86400000);
    const oneDayFromNow = new Date(now.getTime() + 1 * 86400000);

    // Find all active trials
    const trials = await this.prisma.tenantSubscription.findMany({
      where: {
        status: 'TRIAL',
        trialEndsAt: { not: null },
      },
      include: { tenant: true },
    });

    let jobsEnqueued = 0;

    for (const trial of trials) {
      if (!trial.trialEndsAt) continue;

      const trialEnd = new Date(trial.trialEndsAt);
      const daysRemaining = Math.ceil((trialEnd.getTime() - now.getTime()) / 86400000);

      // Determine reminder type
      let reminderType: string | null = null;

      if (daysRemaining <= 1 && daysRemaining > 0) {
        reminderType = 'H-1';
      } else if (daysRemaining <= 3 && daysRemaining > 1) {
        reminderType = 'H-3';
      } else if (daysRemaining <= 7 && daysRemaining > 3) {
        reminderType = 'H-7';
      } else if (daysRemaining <= 0) {
        reminderType = 'EXPIRED';
      }

      if (reminderType) {
        // Check if job already exists (idempotency) - use simple equality check
        const existingJob = await this.prisma.jobQueue.findFirst({
          where: {
            queue: 'events',
            name: 'trial-lifecycle',
            status: { in: ['PENDING', 'PROCESSING'] },
          },
        });

        // Additional check: verify payload matches this tenant
        const isDuplicate = existingJob && (existingJob.payload as any)?.tenantId === trial.tenantId;

        if (!isDuplicate) {
          await this.jobQueue.add('events', 'trial-lifecycle', {
            tenantId: trial.tenantId,
            subscriptionId: trial.id,
            trialEndsAt: trial.trialEndsAt.toISOString(),
            reminderType,
          });
          jobsEnqueued++;
        }
      }
    }

    this.logger.log(`Trial lifecycle check complete: ${jobsEnqueued} jobs enqueued for ${trials.length} trials`);
  }
}