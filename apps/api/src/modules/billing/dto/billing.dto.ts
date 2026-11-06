import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsString,
  IsOptional,
  IsEnum,
  IsNumber,
  IsBoolean,
  IsObject,
  IsUUID,
  IsDateString,
  IsArray,
  ValidateNested,
  ArrayMinSize,
  Min,
  MaxLength,
} from 'class-validator';
import { Type } from 'class-transformer';

export class CreatePlanDto {
  @ApiProperty({ example: 'PROFESSIONAL' })
  @IsString()
  @MaxLength(50)
  code!: string;

  @ApiProperty({ example: 'Professional' })
  @IsString()
  @MaxLength(100)
  name!: string;

  @ApiProperty({ example: 149000 })
  @IsNumber()
  @Min(0)
  @Type(() => Number)
  priceMonthly!: number;

  @ApiProperty({ example: 1490000 })
  @IsNumber()
  @Min(0)
  @Type(() => Number)
  priceAnnual!: number;

  @ApiProperty({ example: 100, description: '0 = unlimited' })
  @IsNumber()
  @Min(0)
  @Type(() => Number)
  maxEmployees!: number;

  @ApiProperty({ example: 10240, description: 'MB, 0 = unlimited' })
  @IsNumber()
  @Min(0)
  @Type(() => Number)
  maxStorageMb!: number;

  @ApiPropertyOptional({ description: 'Entitlement fitur paket' })
  @IsOptional()
  @IsObject()
  features?: Record<string, any>;
}

export class UpdatePlanDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Type(() => Number)
  priceMonthly?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Type(() => Number)
  priceAnnual?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Type(() => Number)
  maxEmployees?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Type(() => Number)
  maxStorageMb?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  features?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class AssignSubscriptionDto {
  @ApiProperty({ description: 'ID paket langganan' })
  @IsUUID()
  planId!: string;

  @ApiPropertyOptional({ enum: ['MONTHLY', 'ANNUAL'], default: 'MONTHLY' })
  @IsOptional()
  @IsEnum(['MONTHLY', 'ANNUAL'] as const)
  billingCycle?: 'MONTHLY' | 'ANNUAL';

  @ApiPropertyOptional({ description: 'Durasi trial dalam hari (0 = tanpa trial)' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Type(() => Number)
  trialDays?: number;

  @ApiPropertyOptional({ description: 'Terbitkan invoice langsung saat aktivasi' })
  @IsOptional()
  @IsBoolean()
  issueInvoice?: boolean;
}

export class ChangeSubscriptionStatusDto {
  @ApiProperty({ enum: ['TRIAL', 'ACTIVE', 'PAST_DUE', 'SUSPENDED', 'CANCELLED'] })
  @IsEnum(['TRIAL', 'ACTIVE', 'PAST_DUE', 'SUSPENDED', 'CANCELLED'] as const)
  status!: 'TRIAL' | 'ACTIVE' | 'PAST_DUE' | 'SUSPENDED' | 'CANCELLED';

  @ApiPropertyOptional({ description: 'Alasan perubahan status (wajib untuk SUSPENDED/CANCELLED)' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}

export class BulkUpdateSubscriptionStatusDto {
  @ApiProperty({ description: 'Array ID langganan tenant' })
  @IsArray()
  @IsString({ each: true })
  subscriptionIds!: string[];

  @ApiProperty({ enum: ['ACTIVE', 'SUSPENDED', 'CANCELLED', 'PAST_DUE'] })
  @IsEnum(['ACTIVE', 'SUSPENDED', 'CANCELLED', 'PAST_DUE'] as const)
  status!: 'ACTIVE' | 'SUSPENDED' | 'CANCELLED' | 'PAST_DUE';
}

export class InvoiceItemDto {
  @ApiProperty({ example: 'Langganan Professional - Oktober 2026' })
  @IsString()
  @MaxLength(255)
  description!: string;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @IsNumber()
  @Min(0.01)
  @Type(() => Number)
  quantity?: number;

  @ApiProperty({ example: 149000 })
  @IsNumber()
  @Min(0)
  @Type(() => Number)
  unitPrice!: number;
}

export class CreateInvoiceDto {
  @ApiProperty({ description: 'ID langganan' })
  @IsUUID()
  subscriptionId!: string;

  @ApiPropertyOptional({ example: 149000, description: 'Total manual; diabaikan bila items diisi' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Type(() => Number)
  amount?: number;

  @ApiPropertyOptional({ type: [InvoiceItemDto] })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => InvoiceItemDto)
  items?: InvoiceItemDto[];

  @ApiPropertyOptional({ example: 11, description: 'Persentase PPN' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Type(() => Number)
  taxRate?: number;

  @ApiPropertyOptional({ default: 'IDR' })
  @IsOptional()
  @IsString()
  @MaxLength(3)
  currency?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;

  @ApiPropertyOptional({ description: 'Awal periode layanan (ISO)' })
  @IsOptional()
  @IsDateString()
  periodStart?: string;

  @ApiPropertyOptional({ description: 'Akhir periode layanan (ISO)' })
  @IsOptional()
  @IsDateString()
  periodEnd?: string;

  @ApiProperty({ description: 'Tanggal jatuh tempo (ISO)' })
  @IsDateString()
  dueAt!: string;
}

export class UpdateInvoiceDto {
  @ApiProperty({ enum: ['DRAFT', 'OPEN', 'PAID', 'VOID', 'OVERDUE'] })
  @IsEnum(['DRAFT', 'OPEN', 'PAID', 'VOID', 'OVERDUE'] as const)
  status!: 'DRAFT' | 'OPEN' | 'PAID' | 'VOID' | 'OVERDUE';

  @ApiPropertyOptional({ description: 'Referensi pembayaran (wajib saat PAID)' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  paymentRef?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;
}

