import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsInt, IsOptional, IsString, Min } from 'class-validator';

/**
 * P1(d): definisi satu jenjang approval (mis. Manager -> Director -> HR).
 * `order` menentukan urutan (makin kecil makin dulu). `leaveTypeId` null =
 * berlaku untuk semua jenis cuti tenant.
 */
export class CreateLeaveApprovalLevelDto {
  @ApiProperty({ example: 'Manager' })
  @IsString()
  name!: string;

  @ApiPropertyOptional({ description: ' Jenis cuti spesifik; null = semua jenis.' })
  @IsOptional()
  @IsString()
  leaveTypeId?: string;

  @ApiPropertyOptional({ example: 10, description: 'Urutan jenjang (makin kecil makin dulu).' })
  @IsOptional()
  @IsInt()
  order?: number;

  @ApiPropertyOptional({ description: 'Batasi approver ke role tertentu (opsional).' })
  @IsOptional()
  @IsString()
  approverRole?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateLeaveApprovalLevelDto extends CreateLeaveApprovalLevelDto {}
