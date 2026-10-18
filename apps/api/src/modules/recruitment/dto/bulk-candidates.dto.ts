import { ApiProperty } from '@nestjs/swagger';
import { IsArray, IsOptional, IsString, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';

export class BulkCandidateRowDto {
  @IsString()
  firstName!: string;

  @IsString()
  lastName!: string;

  @IsString()
  email!: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsString()
  source?: string;

  @IsOptional()
  @IsString()
  currentCompany?: string;

  @IsOptional()
  @IsString()
  currentPosition?: string;

  @IsOptional()
  @IsString()
  notes?: string;
}

export class BulkCreateCandidatesDto {
  @ApiProperty({ type: [BulkCandidateRowDto], description: 'Daftar kandidat hasil parse CSV/Excel' })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => BulkCandidateRowDto)
  rows!: BulkCandidateRowDto[];
}

export class BulkImportResultDto {
  @ApiProperty()
  total!: number;

  @ApiProperty()
  success!: number;

  @ApiProperty()
  failed!: number;

  @ApiProperty({ type: [Object], required: false })
  errors?: Array<{ row: number; field: string; message: string }>;
}
