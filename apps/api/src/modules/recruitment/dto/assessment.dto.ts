import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsArray, IsBoolean, IsNotEmpty, IsNumber, IsOptional, IsString, Max, Min, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';

export class AssessmentQuestionDto {
  @ApiProperty() @IsString() @IsNotEmpty() questionText!: string;
  @ApiPropertyOptional({ enum: ['MULTIPLE_CHOICE', 'ESSAY', 'RATING_SCALE'] })
  @IsOptional() @IsString() questionType?: string;
  @ApiPropertyOptional({ type: [String] }) @IsOptional() @IsArray() options?: string[];
  @ApiPropertyOptional() @IsOptional() @IsString() correctAnswer?: string;
  @ApiPropertyOptional() @IsOptional() @IsNumber() maxScore?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() weight?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() competency?: string;
}

export class CreateAssessmentDto {
  @ApiProperty() @IsString() @IsNotEmpty() jobPostingId!: string;
  @ApiProperty() @IsString() @IsNotEmpty() title!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() description?: string;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(1) durationMins?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) @Max(100) passingScore?: number;
  @ApiPropertyOptional({ type: [AssessmentQuestionDto] })
  @IsOptional() @IsArray() @ValidateNested({ each: true }) @Type(() => AssessmentQuestionDto)
  questions?: AssessmentQuestionDto[];
}

export class InviteAssessmentDto {
  @ApiProperty() @IsString() @IsNotEmpty() applicationId!: string;
  @ApiProperty() @IsString() @IsNotEmpty() assessmentId!: string;
}

export class SubmitAssessmentDto {
  @ApiProperty({ description: '[{questionId, answer}]' })
  @IsArray() answers!: { questionId: string; answer: string }[];
}

export class ScoreCandidateDto {
  @ApiPropertyOptional({ description: 'Teks CV hasil parsing (bila kosong, dipakai cvRawText tersimpan)' })
  @IsOptional() @IsString() cvText?: string;
}

export class ParseCvDto {
  @ApiProperty({ description: 'Teks CV mentah hasil upload/parse di klien' })
  @IsString() @IsNotEmpty() cvText!: string;
}

export class TalentPoolDto {
  @ApiProperty() @IsBoolean() talentPool!: boolean;
}
