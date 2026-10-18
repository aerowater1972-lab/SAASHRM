import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsNotEmpty, IsOptional, IsString, IsDateString, IsNumber, Min } from 'class-validator';
import { AssetMaintenanceType, RequestStatus } from '@prisma/client';

export class CreateAssetMaintenanceDto {
  @ApiProperty({ description: 'ID aset yang akan dipelihara' })
  @IsString()
  @IsNotEmpty()
  assetId!: string;

  @ApiProperty({ enum: AssetMaintenanceType })
  @IsEnum(AssetMaintenanceType)
  type!: AssetMaintenanceType;

  @ApiProperty({ description: 'Deskripsi pemeliharaan' })
  @IsString()
  @IsNotEmpty()
  description!: string;

  @ApiPropertyOptional({ description: 'Tanggal terjadwal pemeliharaan' })
  @IsOptional()
  @IsDateString()
  scheduledDate?: string;

  @ApiPropertyOptional({ description: 'Biaya pemeliharaan' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  cost?: number;

  @ApiPropertyOptional({ description: 'Catatan tambahan' })
  @IsOptional()
  @IsString()
  notes?: string;
}

export class UpdateAssetMaintenanceDto {
  @ApiPropertyOptional({ enum: AssetMaintenanceType })
  @IsOptional()
  @IsEnum(AssetMaintenanceType)
  type?: AssetMaintenanceType;

  @ApiPropertyOptional({ description: 'Deskripsi pemeliharaan' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ description: 'Tanggal terjadwal pemeliharaan' })
  @IsOptional()
  @IsDateString()
  scheduledDate?: string;

  @ApiPropertyOptional({ description: 'Tanggal selesai pemeliharaan' })
  @IsOptional()
  @IsDateString()
  completedDate?: string;

  @ApiPropertyOptional({ enum: RequestStatus })
  @IsOptional()
  @IsEnum(RequestStatus)
  status?: RequestStatus;

  @ApiPropertyOptional({ description: 'Biaya pemeliharaan' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  cost?: number;

  @ApiPropertyOptional({ description: 'Catatan tambahan' })
  @IsOptional()
  @IsString()
  notes?: string;
}

export class AssetMaintenanceQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  assetId?: string;

  @ApiPropertyOptional({ enum: RequestStatus })
  @IsOptional()
  @IsEnum(RequestStatus)
  status?: RequestStatus;

  @ApiPropertyOptional({ enum: AssetMaintenanceType })
  @IsOptional()
  @IsEnum(AssetMaintenanceType)
  type?: AssetMaintenanceType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;
}