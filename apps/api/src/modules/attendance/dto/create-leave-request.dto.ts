import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsInt, IsNumber, IsOptional, IsString, Max, Min } from 'class-validator';
export class CreateLeaveRequestDto {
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
  @ApiPropertyOptional({ description: 'Addendum v1.2 BR-13: referensi kejadian unik untuk izin sekali-pakai per kejadian' })
  @IsOptional()
  @IsString()
  eventRef?: string;
  @ApiPropertyOptional({ description: 'P2(h): slot setengah hari "AM" | "PM" — hanya valid pada rentang satu hari', enum: ['AM', 'PM'] })
  @IsOptional()
  @IsString()
  halfDaySlot?: string;
  @ApiPropertyOptional({ description: 'P2(h2): cuti per-jam 1-8 (satu tanggal; totalDays = jam/8)' })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(8)
  hoursRequested?: number;
}
