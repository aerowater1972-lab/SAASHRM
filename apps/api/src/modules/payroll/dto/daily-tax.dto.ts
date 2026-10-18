import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsNumber, IsOptional, IsString, Max, Min } from 'class-validator';

/**
 * Input hitung PPh 21 harian pegawai tidak tetap — PP 58/2023 jo. PMK 168/2023.
 * `dailyGross` = rata-rata penghasilan BRUTO sehari (total upah harian/mingguan/
 * satuan/borongan dibagi jumlah hari kerja). PTKP tidak dipakai pada jalur TER.
 */
export class DailyTaxDto {
  @ApiPropertyOptional({ description: 'Opsional: bila diisi, nama karyawan diambil dari data employee' })
  @IsOptional()
  @IsString()
  employeeId?: string;

  @ApiProperty({ description: 'Rata-rata penghasilan bruto sehari (Rp)' })
  @IsNumber()
  @Min(1)
  dailyGross!: number;

  @ApiPropertyOptional({ description: 'Jumlah hari kerja untuk total (default 1)', default: 1 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(31)
  workDays?: number;

  @ApiPropertyOptional({ description: 'Tanpa NPWP: tarif +20% (UU PPh Ps.21 ayat 5a)', default: false })
  @IsOptional()
  withoutNpwp?: boolean;
}
