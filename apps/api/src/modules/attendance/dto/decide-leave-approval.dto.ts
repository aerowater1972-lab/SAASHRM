import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';

/**
 * P1(d): keputusan satu jenjang approval (approve/reject/skip level ini).
 */
export class DecideLeaveApprovalDto {
  @ApiPropertyOptional({ description: 'Catatan approver (opsional).' })
  @IsOptional()
  @IsString()
  note?: string;
}
