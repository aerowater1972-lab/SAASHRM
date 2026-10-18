import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsArray,
  IsDateString,
  IsEnum,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ExpenseCategory } from '@prisma/client';

export enum ExpensePolicyPeriodDto {
  NONE = 'NONE',
  MONTHLY = 'MONTHLY',
  YEARLY = 'YEARLY',
}

export class ExpensePolicyItemDto {
  @ApiProperty({ enum: ExpenseCategory })
  @IsEnum(ExpenseCategory)
  category!: ExpenseCategory;

  @ApiPropertyOptional({ description: 'Plafon per klaim (0 = tanpa batas)' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  maxPerClaim?: number;

  @ApiPropertyOptional({ description: 'Plafon kumulatif per karyawan per periode (0 = tanpa batas)' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  maxPerEmployee?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;
}

/** Create kebijakan plafon (scoped: divisi/cabang/jabatan/periode/karyawan berhak). */
export class CreateExpensePolicyDto {
  @ApiProperty()
  @IsString()
  name!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ type: [ExpensePolicyItemDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ExpensePolicyItemDto)
  items!: ExpensePolicyItemDto[];

  @ApiPropertyOptional({ description: 'Berlaku untuk divisi ini saja (kosong = semua)' })
  @IsOptional()
  @IsUUID()
  departmentId?: string;

  @ApiPropertyOptional({ description: 'Berlaku untuk cabang/entity ini saja (kosong = semua)' })
  @IsOptional()
  @IsUUID()
  entityId?: string;

  @ApiPropertyOptional({ description: 'Berlaku untuk jabatan ini saja (kosong = semua)' })
  @IsOptional()
  @IsUUID()
  positionId?: string;

  @ApiPropertyOptional({ enum: ExpensePolicyPeriodDto, default: 'NONE' })
  @IsOptional()
  @IsEnum(ExpensePolicyPeriodDto)
  periodType?: ExpensePolicyPeriodDto;

  @ApiPropertyOptional({ description: 'Karyawan yang berhak (kosong = semua karyawan)', type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  eligibleEmployeeIds?: string[];

  @ApiPropertyOptional({ description: 'Berlaku mulai tanggal (ISO date)' })
  @IsOptional()
  @IsDateString()
  effectiveFrom?: string;

  @ApiPropertyOptional({ description: 'Berlaku sampai tanggal (ISO date)' })
  @IsOptional()
  @IsDateString()
  effectiveTo?: string;
}

/** Update kebijakan — semua field opsional. */
export class UpdateExpensePolicyDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ type: [ExpensePolicyItemDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ExpensePolicyItemDto)
  items?: ExpensePolicyItemDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  departmentId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  entityId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  positionId?: string | null;

  @ApiPropertyOptional({ enum: ExpensePolicyPeriodDto })
  @IsOptional()
  @IsEnum(ExpensePolicyPeriodDto)
  periodType?: ExpensePolicyPeriodDto;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  eligibleEmployeeIds?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  effectiveFrom?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  effectiveTo?: string | null;
}

export class SimulatePolicyItemDto {
  @ApiProperty({ enum: ExpenseCategory })
  @IsEnum(ExpenseCategory)
  category!: ExpenseCategory;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  amount!: number;
}

/** Simulasi reimbursement: cek plafon & saldo sebelum klaim diajukan. */
export class SimulateExpensePolicyDto {
  @ApiPropertyOptional({ description: 'Karyawan yang disimulasikan (default: pemilik token)' })
  @IsOptional()
  @IsUUID()
  employeeId?: string;

  @ApiPropertyOptional({ description: 'Paksa kebijakan tertentu (default: resolusi otomatis)' })
  @IsOptional()
  @IsString()
  policyId?: string;

  @ApiPropertyOptional({ description: 'Divisi klaim (untuk resolusi kebijakan)' })
  @IsOptional()
  @IsUUID()
  departmentId?: string;

  @ApiPropertyOptional({ description: 'Cabang/entity klaim (untuk resolusi kebijakan)' })
  @IsOptional()
  @IsUUID()
  entityId?: string;

  @ApiProperty({ type: [SimulatePolicyItemDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SimulatePolicyItemDto)
  items!: SimulatePolicyItemDto[];
}
