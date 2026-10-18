import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsArray, IsEnum, IsOptional, IsString, IsUUID, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { CreateExpenseItemDto } from './create-expense-item.dto';
export enum ExpenseClaimStatus {
  DRAFT = 'DRAFT',
  PENDING = 'PENDING',
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED',
  PAID = 'PAID',
  CANCELLED = 'CANCELLED',
}

export enum ExpensePaymentMethod {
  BANK_TRANSFER = 'BANK_TRANSFER',
  CASH = 'CASH',
}

export enum ExpensePaymentChannel {
  PAYROLL = 'PAYROLL',
  MANUAL = 'MANUAL',
}
export class CreateExpenseClaimDto {
  @ApiProperty()
  @IsString()
  title!: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;
  @ApiPropertyOptional({ type: [CreateExpenseItemDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateExpenseItemDto)
  items?: CreateExpenseItemDto[];
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;

  @ApiPropertyOptional({ description: 'Departemen pengeluar' })
  @IsOptional()
  @IsUUID()
  departmentId?: string;

  @ApiPropertyOptional({ description: 'Cabang/entity pengeluar' })
  @IsOptional()
  @IsUUID()
  entityId?: string;

  @ApiPropertyOptional({ enum: ExpensePaymentMethod })
  @IsOptional()
  @IsString()
  paymentMethod?: ExpensePaymentMethod;

  @ApiPropertyOptional({ description: 'Referensi pembayaran (contoh: nomor rekening, VA)' })
  @IsOptional()
  @IsString()
  paymentReference?: string;

  @ApiPropertyOptional({ description: 'Bank tujuan' })
  @IsOptional()
  @IsString()
  transferToBank?: string;

  @ApiPropertyOptional({ description: 'Nama penerima / depositor' })
  @IsOptional()
  @IsString()
  depositorName?: string;

  @ApiPropertyOptional({ description: 'Tanggal transfer' })
  @IsOptional()
  @IsString()
  transferDate?: string;

  @ApiPropertyOptional({
    enum: ExpensePaymentChannel,
    description: 'PAYROLL = cair lewat take-home pay; MANUAL = disbursement terpisah di luar payroll',
    default: 'PAYROLL',
  })
  @IsOptional()
  @IsEnum(ExpensePaymentChannel)
  paymentChannel?: ExpensePaymentChannel;

  @ApiPropertyOptional({ description: 'Kebijakan plafon yang dipilih saat mengajukan' })
  @IsOptional()
  @IsString()
  policyId?: string;
}
