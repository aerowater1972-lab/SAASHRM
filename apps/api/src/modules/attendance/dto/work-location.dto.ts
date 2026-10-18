import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsArray,
  IsBoolean,
  IsLatitude,
  IsLongitude,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateWorkLocationDto {
  @ApiProperty()
  @IsString()
  @MaxLength(120)
  name!: string;

  @ApiProperty()
  @IsLatitude()
  @IsNumber()
  latitude!: number;

  @ApiProperty()
  @IsLongitude()
  @IsNumber()
  longitude!: number;

  @ApiPropertyOptional({ default: 100 })
  @IsOptional()
  @IsNumber()
  @Min(1)
  radiusMeters?: number;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  isFlexible?: boolean;

  @ApiPropertyOptional({
    description:
      'Allowlist IP kantor (exact IP atau CIDR IPv4, mis. ["203.0.113.0/24"]). Bila list ini dan allowedWifiSsids kosong, tanpa restriksi jaringan.',
    type: [String],
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  allowedIpCidrs?: string[];

  @ApiPropertyOptional({
    description: 'Allowlist SSID WiFi kantor (case-insensitive).',
    type: [String],
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  allowedWifiSsids?: string[];
}

export class UpdateWorkLocationDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsLatitude()
  @IsNumber()
  latitude?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsLongitude()
  @IsNumber()
  longitude?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  radiusMeters?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isFlexible?: boolean;

  @ApiPropertyOptional({
    description: 'Ganti allowlist IP kantor (kosongkan array untuk menghapus restriksi).',
    type: [String],
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  allowedIpCidrs?: string[];

  @ApiPropertyOptional({
    description: 'Ganti allowlist SSID WiFi kantor (kosongkan array untuk menghapus restriksi).',
    type: [String],
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  allowedWifiSsids?: string[];
}
