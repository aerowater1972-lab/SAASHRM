import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsNotEmpty, IsOptional, IsString, Min } from 'class-validator';

/** P2(q): konversi menit lembur terbayar menjadi hari cuti (time off in lieu). */
export class ConvertOvertimeToLeaveDto {
  @ApiProperty({ description: 'ID OvertimeRecord yang dikonversi (harus approved & belum dikonversi)' })
  @IsString()
  @IsNotEmpty()
  overtimeRecordId!: string;

  @ApiPropertyOptional({ description: 'ID leave type tujuan (default: jenis cuti tahunan tenant)' })
  @IsOptional()
  @IsString()
  leaveTypeId?: string;

  @ApiPropertyOptional({ description: 'Menit lembur yang dikonversi (maks payableMinutes record)', default: 0 })
  @IsOptional()
  @IsInt()
  @Min(1)
  minutes?: number;
}
