import { IsString, IsNotEmpty, IsOptional, IsEnum, IsDate, IsUUID, Max, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { OffboardingCategory, TaskStatus } from '@prisma/client';

export class CreateOffboardingMilestoneDto {
  @IsString()
  @IsNotEmpty()
  taskName!: string;

  @IsEnum(OffboardingCategory)
  category?: OffboardingCategory;

  @IsString()
  @IsOptional()
  details?: string;

  @IsDate()
  @Type(() => Date)
  milestoneDate!: Date;

  @IsString()
  @IsOptional()
  assignedTo?: string;

  @IsOptional()
  relatedResignationId?: string;
}

export class UpdateOffboardingMilestoneDto {
  @IsString()
  @IsOptional()
  taskName?: string;

  @IsEnum(OffboardingCategory)
  @IsOptional()
  category?: OffboardingCategory;

  @IsString()
  @IsOptional()
  details?: string;

  @IsDate()
  @Type(() => Date)
  @IsOptional()
  milestoneDate?: Date;

  @IsString()
  @IsOptional()
  assignedTo?: string;

  @IsString()
  @IsOptional()
  relatedResignationId?: string;
}

export class CompleteMilestoneDto {
  @IsString()
  completedBy!: string;

  @IsString()
  @IsOptional()
  completionNotes?: string;
}
