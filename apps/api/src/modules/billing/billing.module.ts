import { Global, Module } from '@nestjs/common';
import { IntegrationsModule } from '@modules/integrations/integrations.module';
import { BillingController } from './controllers/billing.controller';
import { PaymentWebhookController } from './controllers/payment-webhook.controller';
import { BillingService } from './services/billing.service';
import { PaymentWebhookService } from './services/payment-webhook.service';
import { PdfInvoiceService } from './services/pdf-invoice.service';
import { TrialExpirationCron } from './cron/trial-expiration.cron';

@Global()
@Module({
  imports: [IntegrationsModule],
  controllers: [BillingController, PaymentWebhookController],
  providers: [BillingService, PaymentWebhookService, PdfInvoiceService, TrialExpirationCron],
  exports: [BillingService, PaymentWebhookService, PdfInvoiceService],
})
export class BillingModule {}
