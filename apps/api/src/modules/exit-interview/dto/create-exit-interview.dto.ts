import { IsString, IsNotEmpty, IsBoolean, IsOptional, IsDate, IsEnum } from 'class-validator';

export class CreateExitInterviewDto {
  @IsString()
  @IsNotEmpty()
  reason!: string;

  @IsString()
  @IsOptional()
  feedback?: string;

  @IsBoolean()
  @IsOptional()
  wouldRecommend?: boolean;

  @IsString()
  @IsOptional()
  areasForImprovement?: string;

  @IsString()
  @IsNotEmpty()
  conductedBy!: string;

  @IsDate()
  @IsOptional()
  conductedAt?: string;
}

export class CreateExitSurveyDto {
  @IsString()
  @IsNotEmpty()
  reason!: string;

  @IsString()
  @IsOptional()
  feedback?: string;

  @IsBoolean()
  @IsOptional()
  wouldRecommend?: boolean;

  @IsString()
  @IsOptional()
  improvements?: string;

  @IsString()
  @IsOptional()
  agreedToLeave?: string;

  @IsString()
  @IsOptional()
  thoughtsOnOffer?: string;
}
