import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '@common/prisma/prisma.service';
import { MailService } from '@modules/integrations/services/mail.service';
import { Job } from '../job-handler.interface';

export interface TrialLifecyclePayload {
  tenantId: string;
  subscriptionId: string;
  trialEndsAt: string; // ISO date string
  reminderType: 'H-7' | 'H-3' | 'H-1' | 'EXPIRED' | 'CONVERTED';
}

@Injectable()
export class TrialLifecycleHandler {
  private readonly logger = new Logger(TrialLifecycleHandler.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mailService: MailService,
  ) {}

  async handle(job: Job): Promise<void> {
    const payload = job.payload as TrialLifecyclePayload;
    const { tenantId, subscriptionId, trialEndsAt, reminderType } = payload;

    this.logger.log(`Processing trial lifecycle job: ${reminderType} for tenant ${tenantId}`);

    const tenant = await this.prisma.tenant.findFirst({
      where: { id: tenantId },
    });

    if (!tenant) {
      this.logger.warn(`Tenant ${tenantId} not found, skipping trial lifecycle job`);
      return;
    }

    const subscription = await this.prisma.tenantSubscription.findFirst({
      where: { id: subscriptionId },
    });

    if (!subscription) {
      this.logger.warn(`Subscription ${subscriptionId} not found, skipping trial lifecycle job`);
      return;
    }

    const trialEnd = new Date(trialEndsAt);
    const now = new Date();
    const daysRemaining = Math.ceil((trialEnd.getTime() - now.getTime()) / 86400000);

    // Get admin users for this tenant
    const admins = await this.prisma.user.findMany({
      where: { tenantId, status: 'ACTIVE', deletedAt: null },
      select: { id: true, email: true, fullName: true },
      take: 10,
    });

    switch (reminderType) {
      case 'H-7':
      case 'H-3':
      case 'H-1':
        await this.sendReminderEmail(tenant, subscription, admins, reminderType, daysRemaining);
        break;

      case 'EXPIRED':
        await this.handleTrialExpired(tenant, subscription, admins);
        break;

      case 'CONVERTED':
        await this.handleTrialConverted(tenant, subscription, admins);
        break;

      default:
        this.logger.warn(`Unknown reminder type: ${reminderType}`);
    }
  }

  private async sendReminderEmail(
    tenant: any,
    subscription: any,
    admins: any[],
    reminderType: string,
    daysRemaining: number,
  ): Promise<void> {
    const subject = `Pengingat: Trial Flexy HRMS berakhir dalam ${daysRemaining} hari`;
    const body = `Halo Tim ${tenant.name},\n\n`
      + `Trial Anda akan berakhir dalam ${daysRemaining} hari (${new Date(subscription.trialEndsAt).toLocaleDateString('id-ID')}).\n`
      + `Setelah trial berakhir, sistem akan beralih ke mode baca-only.\n\n`
      + `Upgrade ke paket berbayar untuk melanjutkan:\n`
      + `- Basic: [ISI DATA NYATA] per karyawan/bulan\n`
      + `- Pro: [ISI DATA NYATA] per karyawan/bulan\n`
      + `- Premium: [ISI DATA NYATA] per karyawan/bulan\n\n`
      + '— Tim Flexy HRMS';

    await Promise.all(
      admins.map((admin) =>
        this.mailService.sendMail({
          to: admin.email,
          subject,
          text: body,
          html: undefined,
        }).catch((error: Error) => {
          this.logger.warn(`Email reminder gagal untuk ${admin.email}: ${error.message}`);
        }),
      ),
    );

    this.logger.log(`Reminder ${reminderType} sent to ${admins.length} admin(s) for tenant ${tenant.id}`);
  }

  private async handleTrialExpired(tenant: any, subscription: any, admins: any[]): Promise<void> {
    // Update subscription status to PAST_DUE
    await this.prisma.tenantSubscription.update({
      where: { id: subscription.id },
      data: { status: 'PAST_DUE' },
    });

    // Update tenant status to EXPIRED (read-only mode)
    await this.prisma.tenant.update({
      where: { id: tenant.id },
      data: { status: 'EXPIRED' },
    });

    // Notify admins
    await Promise.all(
      admins.map((admin) =>
        this.mailService.sendMail({
          to: admin.email,
          subject: 'Trial Flexy HRMS Telah Berakhir',
          text: `Halo Tim ${tenant.name},\n\n`
            + `Trial Anda telah berakhir. Sistem telah beralih ke mode baca-only.\n`
            + `Data Anda tetap aman dan tidak dihapus.\n\n`
            + `Upgrade ke paket berbayar untuk melanjutkan:\n`
            + `- Basic: [ISI DATA NYATA] per karyawan/bulan\n`
            + `- Pro: [ISI DATA NYATA] per karyawan/bulan\n`
            + `- Premium: [ISI DATA NYATA] per karyawan/bulan\n\n`
            + `Hubungi sales: https://wa.me/628xxxxx\n\n`
            + '— Tim Flexy HRMS',
          html: undefined,
        }).catch((error: Error) => {
          this.logger.warn(`Email expired gagal untuk ${admin.email}: ${error.message}`);
        }),
      ),
    );

    this.logger.log(`Trial expired for tenant ${tenant.id}, switched to read-only mode`);
  }

  private async handleTrialConverted(tenant: any, subscription: any, admins: any[]): Promise<void> {
    // Update subscription status to ACTIVE
    await this.prisma.tenantSubscription.update({
      where: { id: subscription.id },
      data: { status: 'ACTIVE', trialEndsAt: null },
    });

    // Update tenant status to ACTIVE
    await this.prisma.tenant.update({
      where: { id: tenant.id },
      data: { status: 'ACTIVE' },
    });

    this.logger.log(`Trial converted to paid for tenant ${tenant.id}`);
  }
}