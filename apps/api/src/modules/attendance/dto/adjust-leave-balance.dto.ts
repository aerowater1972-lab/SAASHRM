import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsNumber, IsOptional, IsString, Min } from 'class-validator';

/**
 * P1(h): Time Off Transaction equivalent — penyesuaian saldo cuti per karyawan.
 * `delta` bersifat signed: positif menambah totalEntitled, negatif mengurangi.
 * Rekonsiliasi dilakukan di LeaveService (tidak menembus totalUsed/pending).
 */
export class AdjustLeaveBalanceDto {
  @ApiProperty({ description: 'Employee id (UUID) yang saldonya disesuaikan' })
  @IsString()
  employeeId!: string;

  @ApiProperty({ description: 'Leave type id (UUID)' })
  @IsString()
  leaveTypeId!: string;

  @ApiProperty({ example: 2026 })
  @IsInt()
  year!: number;

  @ApiProperty({ example: 2, description: 'Perubahan kuota (hari). Boleh negatif untuk pemotongan.' })
  @IsNumber()
  delta!: number;

  @ApiPropertyOptional({ description: 'Alasan penyesuaian (mis. koreksi HR, encashment).' })
  @IsOptional()
  @IsString()
  reason?: string;
}
