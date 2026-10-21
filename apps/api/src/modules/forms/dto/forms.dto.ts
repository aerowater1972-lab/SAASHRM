import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsOptional,
  IsString,
  IsBoolean,
  IsEnum,
  IsArray,
  ValidateNested,
  IsNumber,
  IsObject,
  Min,
  Max,
  MinLength,
} from 'class-validator';
import { Type } from 'class-transformer';
import { FormType, FormStatus, FormFieldType } from '@prisma/client';

export class FormFieldDto {
  @ApiProperty({ description: 'Field label / question text' })
  @IsString()
  @MinLength(1)
  label!: string;

  @ApiPropertyOptional({ description: 'Helper text under the label' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ enum: FormFieldType, description: 'Type of field' })
  @IsEnum(FormFieldType)
  fieldType!: FormFieldType;

  @ApiPropertyOptional({ type: [String], description: 'Options for choice fields (SINGLE_CHOICE, MULTIPLE_CHOICE, DROPDOWN)' })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  options?: string[];

  @ApiPropertyOptional({ description: 'Whether the field is required (default: false)' })
  @IsOptional()
  @IsBoolean()
  isRequired?: boolean = false;

  @ApiPropertyOptional({ description: 'Display order' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  order?: number = 0;

  @ApiPropertyOptional({ description: 'Placeholder text' })
  @IsOptional()
  @IsString()
  placeholder?: string;

  @ApiPropertyOptional({
    description: 'Validation rules JSON, e.g. { minLength, maxLength, min, max }',
  })
  @IsOptional()
  @IsObject()
  validation?: Record<string, any> | null;

  @ApiPropertyOptional({
    description:
      'Conditional logic — show this field only when matched: { fieldId, operator: equals|not_equals|in|not_in|is_answered, value }',
  })
  @IsOptional()
  @IsObject()
  conditionalLogic?: Record<string, any> | null;
}

export class CreateFormDto {
  @ApiProperty({ description: 'Form title' })
  @IsString()
  @MinLength(1)
  title!: string;

  @ApiPropertyOptional({ description: 'Form description / intro text' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ enum: FormType, default: FormType.FORM, description: 'Form type (FORM, SURVEY, POLL)' })
  @IsOptional()
  @IsEnum(FormType)
  type?: FormType = FormType.FORM;

  @ApiPropertyOptional({ default: false, description: 'Whether responses are anonymous' })
  @IsOptional()
  @IsBoolean()
  isAnonymous?: boolean = false;

  @ApiPropertyOptional({ default: true, description: 'Allow multiple responses per respondent' })
  @IsOptional()
  @IsBoolean()
  allowMultipleResponses?: boolean = true;

  @ApiPropertyOptional({ description: 'Target scope as JSON: { departmentIds, gradeIds, employeeIds }' })
  @IsOptional()
  @IsString()
  targetScope?: string;

  @ApiPropertyOptional({ description: 'Open date (ISO string). Omit for no start restriction' })
  @IsOptional()
  @IsString()
  startDate?: string;

  @ApiPropertyOptional({ description: 'Close date (ISO string). Omit for no deadline' })
  @IsOptional()
  @IsString()
  endDate?: string;

  @ApiPropertyOptional({ description: 'Message shown after submission' })
  @IsOptional()
  @IsString()
  thankYouMessage?: string;

  @ApiPropertyOptional({ description: 'Settings JSON: { showProgressBar, shuffleFields, redirectUrl }' })
  @IsOptional()
  @IsObject()
  settings?: Record<string, any>;

  @ApiPropertyOptional({ type: [FormFieldDto], description: 'Form fields' })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => FormFieldDto)
  fields?: FormFieldDto[];
}

export class UpdateFormDto {
  @ApiPropertyOptional({ description: 'Form title' })
  @IsOptional()
  @IsString()
  @MinLength(1)
  title?: string;

  @ApiPropertyOptional({ description: 'Form description' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ enum: FormType, description: 'Form type' })
  @IsOptional()
  @IsEnum(FormType)
  type?: FormType;

  @ApiPropertyOptional({ description: 'Whether responses are anonymous' })
  @IsOptional()
  @IsBoolean()
  isAnonymous?: boolean;

  @ApiPropertyOptional({ description: 'Allow multiple responses per respondent' })
  @IsOptional()
  @IsBoolean()
  allowMultipleResponses?: boolean;

  @ApiPropertyOptional({ description: 'Target scope as JSON' })
  @IsOptional()
  @IsString()
  targetScope?: string;

  @ApiPropertyOptional({ description: 'Open date (ISO string)' })
  @IsOptional()
  @IsString()
  startDate?: string;

  @ApiPropertyOptional({ description: 'Close date (ISO string)' })
  @IsOptional()
  @IsString()
  endDate?: string;

  @ApiPropertyOptional({ description: 'Message shown after submission' })
  @IsOptional()
  @IsString()
  thankYouMessage?: string;

  @ApiPropertyOptional({ description: 'Settings JSON' })
  @IsOptional()
  @IsObject()
  settings?: Record<string, any>;

  @ApiPropertyOptional({ enum: FormStatus, description: 'Form status' })
  @IsOptional()
  @IsEnum(FormStatus)
  status?: FormStatus;

  @ApiPropertyOptional({ type: [FormFieldDto], description: 'Replace all fields when provided' })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => FormFieldDto)
  fields?: FormFieldDto[];
}

export class SubmitFormResponseDto {
  @ApiProperty({ description: 'Answers keyed by field id: { [fieldId]: value }' })
  @IsObject()
  answers!: Record<string, any>;

  @ApiPropertyOptional({
    description:
      'Anonymous dedup token (UUID generated per browser). Used to prevent duplicate submissions when allowMultipleResponses=false',
  })
  @IsOptional()
  @IsString()
  respondentToken?: string;

  @ApiPropertyOptional({ description: 'Time spent filling the form, in milliseconds' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  durationMs?: number;
}

export class DistributeFormDto {
  @ApiPropertyOptional({ description: 'Custom notification message (defaults to form title)' })
  @IsOptional()
  @IsString()
  message?: string;
}

export class FormFilterDto {
  @ApiPropertyOptional({ enum: FormType, description: 'Filter by form type' })
  @IsOptional()
  @IsEnum(FormType)
  type?: FormType;

  @ApiPropertyOptional({ enum: FormStatus, description: 'Filter by form status' })
  @IsOptional()
  @IsEnum(FormStatus)
  status?: FormStatus;

  @ApiPropertyOptional({ description: 'Search in title / description' })
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional({ default: 20, minimum: 1, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  @Max(100)
  limit?: number = 20;
}


