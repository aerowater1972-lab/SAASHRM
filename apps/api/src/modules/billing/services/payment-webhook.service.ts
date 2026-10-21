import { Injectable, Logger, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '@common/prisma/prisma.service';
import { createHmac, timingSafeEqual } from 'crypto';
import { ConfigService } from '@nestjs/config';
import {
  PaymentWebhookDto,
  PaymentWebhookResult,
  PaymentProvider,
  PaymentEvent,
} from '../dto/payment-webhook.dto';

/**
 * Handler webhook pembayaran dari gateway (Midtrans, Xendit, Stripe, dll.).
 *
 * Tujuan: memverifikasi tanda tangan webhook, mencocokkan event dengan invoice
 * yang ada, dan memperbarui status invoice + langganan tenant.
 *
 * Kredensial gateway (secret key, webhook key) diatur melalui environment
 * variabel dan belum diisi — siap diisi saat integrasi gateway aktif.
 */
@Injectable()
export class PaymentWebhookService {
  private readonly logger = new Logger(PaymentWebhookService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  /**
   * Verifikasi HMAC signature webhook per provider.
   * Implementasi saat ini menggunakan secret dari env; gantilah dengan
   * logika provider-specifik saat gateway aktif.
   */
  private verifySignature(
    provider: PaymentProvider,
    payload: string,
    signature?: string,
  ): boolean {
    if (!signature) return false;

    const secret = this.getWebhookSecret(provider);
    if (!secret) {
      this.logger.warn(
        `Webhook secret untuk ${provider} belum dikonfigurasi. Melewati verifikasi signature.`,
      );
      return true; // dev mode: terima tanpa verifikasi
    }

    const expected = createHmac('sha256', secret).update(payload).digest('hex');
    return timingSafeEqual(Buffer.from(expected), Buffer.from(signature));
  }

  private getWebhookSecret(provider: PaymentProvider): string | undefined {
    switch (provider) {
      case PaymentProvider.MIDTRANS:
        return this.config.get<string>('MIDTRANS_WEBHOOK_SECRET');
      case PaymentProvider.XENDIT:
        return this.config.get<string>('XENDIT_WEBHOOK_SECRET');
      case PaymentProvider.STRIPE:
        return this.config.get<string>('STRIPE_WEBHOOK_SECRET');
      default:
        return undefined;
    }
  }

  async handle(dto: PaymentWebhookDto, rawPayload: string): Promise<PaymentWebhookResult> {
    // 1. Verifikasi signature
    if (!this.verifySignature(dto.provider, rawPayload, dto.signature)) {
      throw new BadRequestException('Invalid webhook signature');
    }

    // 2. Cari invoice berdasarkan externalId
    const invoice = await this.prisma.invoice.findFirst({
      where: { paymentRef: dto.externalId },
      include: { subscription: { include: { tenant: true, plan: true } } },
    });

    if (!invoice) {
      throw new NotFoundException(
        `Invoice dengan externalId ${dto.externalId} tidak ditemukan`,
      );
    }

    // 3. Proses event
    let newStatus: string;
    switch (dto.event) {
      case PaymentEvent.PAYMENT_SUCCESS:
        newStatus = 'PAID';
        break;
      case PaymentEvent.PAYMENT_FAILURE:
        newStatus = 'VOID';
        break;
      case PaymentEvent.PAYMENT_PENDING:
        newStatus = 'OPEN';
        break;
      case PaymentEvent.REFUND:
        newStatus = 'VOID';
        break;
      default:
        newStatus = invoice.status;
    }

    // 4. Update invoice
    const updated = await this.prisma.invoice.update({
      where: { id: invoice.id },
      data: {
        status: newStatus as any,
        paidAt: newStatus === 'PAID' ? new Date() : null,
        notes: invoice.notes
          ? `${invoice.notes}\n[${dto.event}] ${dto.provider} ${dto.transactionId ?? ''} @ ${new Date().toISOString()}`
          : `[${dto.event}] ${dto.provider} ${dto.transactionId ?? ''} @ ${new Date().toISOString()}`,
      },
    });

    // 5. Jika pembayaran berhasil, pastikan langganan aktif
    if (newStatus === 'PAID' && invoice.subscription) {
      await this.prisma.tenantSubscription.update({
        where: { id: invoice.subscription.id },
        data: {
          status: 'ACTIVE',
          suspendedReason: null,
        },
      });
    }

    return {
      success: true,
      message: `Invoice ${invoice.number} diperbarui ke ${newStatus}`,
      invoiceId: invoice.id,
      status: newStatus,
    };
  }
}
