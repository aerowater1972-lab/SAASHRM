import {
  IsEmail,
  IsEnum,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

const PASSWORD_POLICY = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).+$/;

export class TenantAdminDto {
  @ApiProperty({ example: 'admin@acme.com' })
  @IsEmail()
  email!: string;

  @ApiProperty({ example: 'Admin Acme' })
  @IsString()
  @MinLength(2)
  @MaxLength(255)
  fullName!: string;

  @ApiPropertyOptional({
    minLength: 8,
    description: 'Kosongkan untuk password sementara yang dibuat sistem',
  })
  @IsOptional()
  @IsString()
  @MinLength(8)
  @Matches(PASSWORD_POLICY, {
    message: 'password must contain uppercase, lowercase and number',
  })
  password?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(32)
  phone?: string;
}

export class CreateTenantDto {
  @ApiProperty({ example: 'Acme Corp' })
  @IsString()
  @MinLength(2)
  @MaxLength(255)
  name!: string;

  @ApiPropertyOptional({ example: 'acme.example.com' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  domain?: string;

  @ApiPropertyOptional({ enum: ['STANDARD', 'PROFESSIONAL', 'ENTERPRISE'], default: 'STANDARD' })
  @IsOptional()
  @IsEnum(['STANDARD', 'PROFESSIONAL', 'ENTERPRISE'] as const)
  package?: 'STANDARD' | 'PROFESSIONAL' | 'ENTERPRISE';

  @ApiPropertyOptional({ default: {} })
  @IsOptional()
  @IsObject()
  settings?: Record<string, any>;

  @ApiPropertyOptional({ description: 'Parent tenant ID untuk multi-company hierarchy' })
  @IsOptional()
  @IsUUID()
  parentTenantId?: string;

  @ApiPropertyOptional({ example: 'Head Office' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  entityName?: string;

  @ApiPropertyOptional({ example: 'Jakarta' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  city?: string;

  @ApiPropertyOptional({ example: 'DKI Jakarta' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  province?: string;

  @ApiPropertyOptional({ description: 'Plan ID untuk langganan awal' })
  @IsOptional()
  @IsUUID()
  planId?: string;

  @ApiPropertyOptional({ enum: ['MONTHLY', 'ANNUAL'], default: 'MONTHLY' })
  @IsOptional()
  @IsEnum(['MONTHLY', 'ANNUAL'] as const)
  billingCycle?: 'MONTHLY' | 'ANNUAL';

  @ApiPropertyOptional({ description: 'Durasi trial (hari); 0 = langsung aktif' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Type(() => Number)
  trialDays?: number;

  @ApiPropertyOptional({ type: TenantAdminDto, description: 'Admin pertama tenant (onboarding)' })
  @IsOptional()
  @ValidateNested()
  @Type(() => TenantAdminDto)
  admin?: TenantAdminDto;
}
