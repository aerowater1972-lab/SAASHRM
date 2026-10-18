import { IsDateString, IsInt, IsOptional, IsUUID, Min, Max } from 'class-validator';

export class CreateLeaveRequestDto {
  @IsUUID()
  leaveTypeId!: string;

  @IsDateString()
  startDate!: string;

  @IsDateString()
  endDate!: string;

  @IsInt()
  @Min(1)
  @Max(8)
  @IsOptional()
  hoursRequested?: number;

  @IsOptional()
  shiftType?: 'full' | 'half';
}

export class CompleteLeaveRequestDto {
  @IsUUID()
  leaveTypeId!: string;

  @IsDateString()
  startDate!: string;

  @IsDateString()
  endDate!: string;

  @IsInt()
  @Min(1)
  @Max(8)
  hoursRequested!: number;

  @IsOptional()
  shiftType?: 'full' | 'half';
}
