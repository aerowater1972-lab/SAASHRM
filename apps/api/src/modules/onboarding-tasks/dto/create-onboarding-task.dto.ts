import { IsString, IsNotEmpty, IsOptional, IsEnum, IsUUID, MinDate, MaxDate } from 'class-validator';
import { OnboardingOwnerTeam } from '@prisma/client';

export class CreateOnboardingTaskDto {
  @IsString()
  @IsNotEmpty()
  title!: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsEnum(OnboardingOwnerTeam)
  ownerTeam!: OnboardingOwnerTeam;

  @IsUUID()
  @IsOptional()
  ownerEmployeeId?: string;

  @IsOptional()
  dueDate?: string;

  @IsString()
  @IsOptional()
  templateId?: string;
}

export class UpdateOnboardingTaskDto {
  @IsString()
  @IsOptional()
  title?: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsEnum(OnboardingOwnerTeam)
  @IsOptional()
  ownerTeam?: OnboardingOwnerTeam;

  @IsUUID()
  @IsOptional()
  ownerEmployeeId?: string;

  @IsOptional()
  dueDate?: string;

  @IsString()
  @IsOptional()
  templateId?: string;
}

export class CompleteOnboardingTaskDto {
  @IsString()
  @IsNotEmpty()
  completedBy!: string;

  @IsString()
  @IsOptional()
  completionNotes?: string;
}
