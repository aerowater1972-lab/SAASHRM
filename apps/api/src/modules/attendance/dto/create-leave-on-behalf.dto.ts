import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsInt, IsNumber, IsOptional, IsString, Max, Min } from 'class-validator';

/** P2(k): HR/admin mengajukan cuti atas nama karyawan lain. */
export class CreateLeaveOnBehalfDto {
  @ApiProperty({ description: 'employeeId karyawan yang diajukan atas namanya' })
  @IsString()
  employeeId!: string;

  @ApiProperty()
  @IsString()
  leaveTypeId!: string;

  @ApiProperty()
  @IsDateString()
  startDate!: string;

  @ApiProperty()
  @IsDateString()
  endDate!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0.5)
  totalDays?: number;

  @ApiProperty()
  @IsString()
  reason!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  documentUrl?: string;

  @ApiPropertyOptional({ enum: ['AM', 'PM'], description: 'P2(h): slot setengah hari' })
  @IsOptional()
  @IsString()
  halfDaySlot?: string;

  @ApiPropertyOptional({ description: 'P2(h2): cuti per-jam 1-8 (satu tanggal)' })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(8)
  hoursRequested?: number;
}
