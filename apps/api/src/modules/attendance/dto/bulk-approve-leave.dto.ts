import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsArray, IsOptional, IsString, MaxLength } from 'class-validator';

/** P2(i): bulk approve — setujui beberapa pengajuan cuti sekaligus. */
export class BulkApproveLeaveDto {
  @ApiProperty({ type: [String], description: 'Daftar ID pengajuan cuti' })
  @IsArray()
  @IsString({ each: true })
  ids!: string[];

  @ApiPropertyOptional({ description: 'Catatan persetujuan (opsional, berlaku untuk semua ID)' })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;
}
