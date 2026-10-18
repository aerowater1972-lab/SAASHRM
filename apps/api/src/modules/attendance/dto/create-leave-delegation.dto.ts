import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsNotEmpty, IsOptional, IsString } from 'class-validator';

/** P2(l): CRUD delegasi approval cuti (atasan cuti -> delegate). */
export class CreateLeaveDelegationDto {
  @ApiProperty({ description: 'employeeId atasan yang mendelegasikan' })
  @IsString()
  @IsNotEmpty()
  delegatorId!: string;

  @ApiProperty({ description: 'employeeId penerima delegasi' })
  @IsString()
  @IsNotEmpty()
  delegateId!: string;

  @ApiProperty()
  @IsDateString()
  startDate!: string;

  @ApiProperty()
  @IsDateString()
  endDate!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  reason?: string;
}
