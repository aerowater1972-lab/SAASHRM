import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsEnum, IsNotEmpty, IsOptional, IsString, IsDateString, IsNumber, IsInt, Min, Max } from 'class-validator';
import { AssetCategory, RequestStatus } from '@prisma/client';

export class CreateAssetRequestDto {
  @ApiProperty({ enum: AssetCategory, description: 'Kategori aset yang diminta' })
  @IsEnum(AssetCategory)
  assetCategory!: AssetCategory;

  @ApiProperty({ description: 'Ringkasan kebutuhan aset' })
  @IsString()
  @IsNotEmpty()
  title!: string;

  @ApiPropertyOptional({ description: 'Deskripsi detail' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ description: 'Alasan pengajuan' })
  @IsOptional()
  @IsString()
  reason?: string;

  @ApiPropertyOptional({ description: 'Jumlah aset', default: 1 })
  @IsOptional()
  @IsNumber()
  @Min(1)
  quantity?: number;

  @ApiPropertyOptional({ description: 'Catatan tambahan' })
  @IsOptional()
  @IsString()
  notes?: string;
}

export class FulfillAssetRequestDto {
  @ApiProperty({ description: 'ID aset yang dialokasikan untuk memenuhi permintaan' })
  @IsString()
  @IsNotEmpty()
  assetId!: string;

  @ApiPropertyOptional({ description: 'Catatan alokasi' })
  @IsOptional()
  @IsString()
  notes?: string;
}

export class AssetRequestQueryDto {
  @ApiPropertyOptional({ enum: RequestStatus })
  @IsOptional()
  @IsEnum(RequestStatus)
  status?: RequestStatus;

  @ApiPropertyOptional({ enum: AssetCategory })
  @IsOptional()
  @IsEnum(AssetCategory)
  assetCategory?: AssetCategory;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ description: 'Halaman (dimulai dari 1)' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ description: 'Jumlah baris per halaman (maks. 200)' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  limit?: number;
}

export class CreateAssetTransferDto {
  @ApiProperty({ description: 'ID aset yang dipindahkan' })
  @IsString()
  @IsNotEmpty()
  assetId!: string;

  @ApiPropertyOptional({ description: 'Pemegang baru (kosongkan jika kembali ke stok)' })
  @IsOptional()
  @IsString()
  toEmployeeId?: string;

  @ApiPropertyOptional({ description: 'Alasan mutasi' })
  @IsOptional()
  @IsString()
  reason?: string;

  @ApiPropertyOptional({ description: 'Catatan tambahan' })
  @IsOptional()
  @IsString()
  notes?: string;
}

export class AssetTransferQueryDto {
  @ApiPropertyOptional({ enum: RequestStatus })
  @IsOptional()
  @IsEnum(RequestStatus)
  status?: RequestStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  assetId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ description: 'Halaman (dimulai dari 1)' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ description: 'Jumlah baris per halaman (maks. 200)' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  limit?: number;
}

export class CreateAssetDisposalDto {
  @ApiProperty({ description: 'ID aset yang diputuskan' })
  @IsString()
  @IsNotEmpty()
  assetId!: string;

  @ApiProperty({ description: 'Tanggal pemutusan' })
  @IsDateString()
  disposalDate!: string;

  @ApiProperty({ description: 'Alasan pemutusan / penghapusan' })
  @IsString()
  @IsNotEmpty()
  reason!: string;

  @ApiPropertyOptional({ description: 'Nilai penjualan (jika dijual)' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  saleAmount?: number;

  @ApiPropertyOptional({ description: 'Catatan tambahan' })
  @IsOptional()
  @IsString()
  notes?: string;
}

export class AssetDisposalQueryDto {
  @ApiPropertyOptional({ enum: RequestStatus })
  @IsOptional()
  @IsEnum(RequestStatus)
  status?: RequestStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  assetId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ description: 'Halaman (dimulai dari 1)' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ description: 'Jumlah baris per halaman (maks. 200)' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  limit?: number;
}