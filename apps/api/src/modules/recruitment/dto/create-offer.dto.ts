import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNumber, IsDateString, IsOptional, IsString, Min } from 'class-validator';
import { Type } from 'class-transformer';
export class CreateOfferDto {
  @ApiProperty()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  baseSalary!: number;
  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  allowance?: number;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  benefitDescription?: string;
  @ApiProperty()
  @IsDateString()
  joinDate!: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;
}

/** Talenta offer e-signature: reference dokumen tanda tangan (Mekari Sign). */
export class SignOfferDto {
  @ApiProperty({ description: 'Referensi dokumen tanda tangan dari penyedia e-signature' })
  @IsString()
  signatureRef!: string;
}
