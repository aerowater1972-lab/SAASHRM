import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsNotEmpty, IsOptional, IsString, Min } from 'class-validator';

/** P2(m): encashment sisa saldo cuti menjadi tunjangan (payroll adjustment) — dipakai saat resign. */
export class EncashLeaveBalanceDto {
  @ApiProperty({ description: 'employeeId karyawan yang mengajukan encashment' })
  @IsString()
  @IsNotEmpty()
  employeeId!: string;

  @ApiPropertyOptional({ description: 'ID leave type tujuan (default: jenis cuti tahunan)' })
  @IsOptional()
  @IsString()
  leaveTypeId?: string;

  @ApiProperty({ description: 'Jumlah hari yang di-encash', minimum: 0.5 })
  @IsInt()
  @Min(1)
  days!: number;

  @ApiPropertyOptional({ description: 'Alasan encashment (mis. resign, akhir masa kerja)' })
  @IsOptional()
  @IsString()
  reason?: string;
}
