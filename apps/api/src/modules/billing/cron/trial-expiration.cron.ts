/**
 * Cron job trial expiration (BR-05).
 * Setiap hari menjalankan pemadanan trial yang kedaluwarsa menjadi ACTIVE.
 * Migrasi sebelumnya: trial yang trialEndsAt sudah lewat akan di-set status ACTIVE.
 */
import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from '@common/prisma/prisma.service';

@Injectable()
export class TrialExpirationCron {
  private readonly logger = new Logger(TrialExpirationCron.name);

  constructor(private readonly prisma: PrismaService) {}

  @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT, { name: 'trial-expiration' })
  async handleTrialExpiration() {
    this.logger.log('Menjalankan cron trial expiration...');

    const now = new Date();

    // Dapatkan semua trial subscriptions yang trialEndsAt sudah lewat
    const expiredTrials = await this.prisma.tenantSubscription.findMany({
      where: {
        status: 'TRIAL',
        trialEndsAt: {
          lte: now,
        },
      },
      include: {
        plan: true,
        tenant: true,
      },
    });

    this.logger.log(`Menemui ${expiredTrials.length} trial yang kedaluwarsa`);

    for (const sub of expiredTrials) {
      try {
        // Update status menjadi ACTIVE
        await this.prisma.tenantSubscription.update({
          where: { id: sub.id },
          data: {
            status: 'ACTIVE',
            suspendedReason: null,
          },
        });

        this.logger.log(
          `Trial subscription ${sub.id} untuk tenant ${sub.tenant?.id} telah dikonversi menjadi ACTIVE`,
        );
      } catch (error) {
        this.logger.error(
          `Gagal mengonversi trial ${sub.id}: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    }

    this.logger.log('Selesai menjalankan cron trial expiration');
  }
}