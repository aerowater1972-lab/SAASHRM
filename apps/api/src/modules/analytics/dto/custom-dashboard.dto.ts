import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export const DASHBOARD_WIDGET_TYPES = [
  'HEADCOUNT',
  'ATTENDANCE',
  'LEAVE',
  'PAYROLL',
  'TURNOVER',
  'RECRUITMENT',
  'PERFORMANCE',
  'BRADFORD',
  'FLIGHT_RISK',
  'GENDER_PAY_GAP',
  'WORKFORCE_COST',
] as const;

export class CreateWidgetDto {
  @ApiProperty({ enum: DASHBOARD_WIDGET_TYPES, example: 'HEADCOUNT' })
  @IsIn(DASHBOARD_WIDGET_TYPES as unknown as string[])
  type!: string;

  @ApiProperty({ example: 'Headcount per Departemen' })
  @IsString()
  @MaxLength(120)
  title!: string;

  @ApiPropertyOptional({ description: 'Posisi grid X (kolom, mulai 0)', default: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(48)
  positionX?: number;

  @ApiPropertyOptional({ description: 'Posisi grid Y (baris, mulai 0)', default: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(48)
  positionY?: number;

  @ApiPropertyOptional({ description: 'Lebar widget dalam unit grid', default: 4 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(48)
  width?: number;

  @ApiPropertyOptional({ description: 'Tinggi widget dalam unit grid', default: 3 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(48)
  height?: number;

  @ApiPropertyOptional({
    description: 'Konfigurasi widget (filter bawaan: startDate, endDate, departmentId, period, limit)',
    type: Object,
  })
  @IsOptional()
  @IsObject()
  config?: Record<string, unknown>;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isVisible?: boolean;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(999)
  sortOrder?: number;
}

export class UpdateWidgetDto extends PartialType(CreateWidgetDto) {}

export class CreateDashboardDto {
  @ApiProperty({ example: 'Dashboard HR Director' })
  @IsString()
  @MaxLength(120)
  name!: string;

  @ApiPropertyOptional({ example: 'KPI bulanan untuk rapat HR' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @ApiPropertyOptional({ default: false, description: 'Tandai sebagai dashboard default tenant' })
  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;

  @ApiPropertyOptional({
    type: Object,
    description: 'Konfigurasi layout grid (opsional, bebas JSON)',
  })
  @IsOptional()
  @IsObject()
  layout?: Record<string, unknown>;

  @ApiPropertyOptional({
    type: [CreateWidgetDto],
    description: 'Widget awal saat membuat dashboard',
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateWidgetDto)
  widgets?: CreateWidgetDto[];
}

export class UpdateDashboardDto extends PartialType(CreateDashboardDto) {}
