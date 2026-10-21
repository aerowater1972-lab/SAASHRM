import { IsString, IsOptional, IsEnum, IsObject, IsNotEmpty } from 'class-validator';

export enum PaymentProvider {
  MIDTRANS = 'midtrans',
  XENDIT = 'xendit',
  STRIPE = 'stripe',
}

export enum PaymentEvent {
  PAYMENT_SUCCESS = 'payment.success',
  PAYMENT_FAILURE = 'payment.failure',
  PAYMENT_PENDING = 'payment.pending',
  CHARGEBACK = 'chargeback',
  REFUND = 'refund',
}

export class PaymentWebhookDto {
  @IsString()
  @IsNotEmpty()
  provider!: PaymentProvider;

  @IsString()
  @IsNotEmpty()
  event!: PaymentEvent;

  @IsString()
  @IsNotEmpty()
  externalId!: string; // invoice ID atau transaction ID dari gateway

  @IsString()
  @IsOptional()
  transactionId?: string;

  @IsObject()
  @IsOptional()
  rawPayload?: Record<string, unknown>;

  @IsString()
  @IsOptional()
  signature?: string; // header signature dari gateway (untuk verifikasi)
}

export class PaymentWebhookResult {
  success!: boolean;
  message!: string;
  invoiceId?: string;
  status?: string;
}
