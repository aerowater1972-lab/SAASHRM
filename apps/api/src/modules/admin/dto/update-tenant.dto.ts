import { IsString, IsOptional, IsEnum, IsObject, MaxLength, IsUUID, IsArray } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class UpdateTenantDto {
  @ApiPropertyOptional({ example: 'Acme Corp' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  name?: string;

  @ApiPropertyOptional({ example: 'acme.example.com' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  domain?: string;

  @ApiPropertyOptional({ enum: ['ACTIVE', 'SUSPENDED', 'TRIAL', 'EXPIRED'] })
  @IsOptional()
  @IsEnum(['ACTIVE', 'SUSPENDED', 'TRIAL', 'EXPIRED'] as const)
  status?: 'ACTIVE' | 'SUSPENDED' | 'TRIAL' | 'EXPIRED';

  @ApiPropertyOptional({ enum: ['STANDARD', 'PROFESSIONAL', 'ENTERPRISE'] })
  @IsOptional()
  @IsEnum(['STANDARD', 'PROFESSIONAL', 'ENTERPRISE'] as const)
  package?: 'STANDARD' | 'PROFESSIONAL' | 'ENTERPRISE';

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  settings?: Record<string, any>;

  @ApiPropertyOptional({ description: 'Parent tenant ID (null untuk melepas dari parent)' })
  @IsOptional()
  @IsUUID()
  parentTenantId?: string | null;
}

export class BulkUpdateTenantDto {
  @ApiProperty({ description: 'Array ID tenant' })
  @IsArray()
  @IsUUID('4', { each: true })
  tenantIds!: string[];

  @ApiPropertyOptional({ enum: ['ACTIVE', 'SUSPENDED', 'TRIAL', 'EXPIRED'] })
  @IsOptional()
  @IsEnum(['ACTIVE', 'SUSPENDED', 'TRIAL', 'EXPIRED'] as const)
  status?: 'ACTIVE' | 'SUSPENDED' | 'TRIAL' | 'EXPIRED';

  @ApiPropertyOptional({ enum: ['STANDARD', 'PROFESSIONAL', 'ENTERPRISE'] })
  @IsOptional()
  @IsEnum(['STANDARD', 'PROFESSIONAL', 'ENTERPRISE'] as const)
  package?: 'STANDARD' | 'PROFESSIONAL' | 'ENTERPRISE';

  @ApiPropertyOptional({ description: 'Parent tenant ID (null untuk melepas dari parent)' })
  @IsOptional()
  @IsUUID('4')
  parentTenantId?: string;
}
