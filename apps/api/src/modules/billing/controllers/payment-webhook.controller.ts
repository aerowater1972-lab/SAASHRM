import {
  Body,
  Controller,
  Post,
  Param,
  Req,
  UseGuards,
  HttpCode,
} from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { PaymentWebhookService } from '../services/payment-webhook.service';
import { PaymentWebhookDto, PaymentProvider } from '../dto/payment-webhook.dto';
import { Public } from '@common/decorators/public.decorator';
import { SkipCsrf } from '@common/decorators/skip-csrf.decorator';

@ApiTags('Payment Webhook')
@Public()
@SkipCsrf()
@Controller('admin/platform/billing/webhook/:provider')
export class PaymentWebhookController {
  constructor(private readonly webhook: PaymentWebhookService) {}

  @Post()
  @HttpCode(200)
  @ApiOperation({ summary: 'Terima webhook pembayaran dari gateway (Midtrans/Xendit/Stripe)' })
  async handle(
    @Param('provider') provider: PaymentProvider,
    @Body() dto: PaymentWebhookDto,
    @Req() req: any,
  ) {
    const rawPayload = JSON.stringify(req.body ?? {});
    return this.webhook.handle({ ...dto, provider: provider as PaymentProvider }, rawPayload);
  }
}
