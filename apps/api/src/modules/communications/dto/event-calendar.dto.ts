import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsString, IsOptional, IsArray, IsUUID, IsEnum, IsDateString, IsBoolean } from 'class-validator';
import { EventType } from '@prisma/client';

export class CreateEventCalendarDto {
  @ApiProperty({ description: 'Event title' })
  @IsString()
  title!: string;

  @ApiPropertyOptional({ description: 'Event description' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ description: 'Event type', enum: EventType, default: 'OTHER' })
  @IsOptional()
  @IsEnum(EventType)
  type?: EventType;

  @ApiProperty({ description: 'Event date (ISO 8601)' })
  @IsDateString()
  eventDate!: string;

  @ApiPropertyOptional({ description: 'Is recurring event', default: false })
  @IsOptional()
  @IsBoolean()
  isRecurring?: boolean;

  @ApiPropertyOptional({ description: 'Reminder days ahead (array of numbers, e.g. [7, 3, 1])', type: [Number] })
  @IsOptional()
  @IsArray()
  reminderDaysAhead?: number[];

  @ApiPropertyOptional({ description: 'Related employee ID' })
  @IsOptional()
  @IsUUID('4')
  relatedEmployeeId?: string;
}

export class UpdateEventCalendarDto {
  @ApiPropertyOptional({ description: 'Event title' })
  @IsOptional()
  @IsString()
  title?: string;

  @ApiPropertyOptional({ description: 'Event description' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ description: 'Event type', enum: EventType })
  @IsOptional()
  @IsEnum(EventType)
  type?: EventType;

  @ApiPropertyOptional({ description: 'Event date (ISO 8601)' })
  @IsOptional()
  @IsDateString()
  eventDate?: string;

  @ApiPropertyOptional({ description: 'Is recurring event' })
  @IsOptional()
  @IsBoolean()
  isRecurring?: boolean;

  @ApiPropertyOptional({ description: 'Reminder days ahead', type: [Number] })
  @IsOptional()
  @IsArray()
  reminderDaysAhead?: number[];

  @ApiPropertyOptional({ description: 'Related employee ID' })
  @IsOptional()
  @IsUUID('4')
  relatedEmployeeId?: string;
}

export class EventCalendarResponse {
  id!: string;
  tenantId!: string;
  title!: string;
  description!: string | null;
  type!: EventType;
  eventDate!: string;
  isRecurring!: boolean;
  reminderDaysAhead!: number[];
  relatedEmployeeId!: string | null;
  createdById!: string;
  createdAt!: string;
  updatedAt!: string;
  deletedAt!: string | null;
  relatedEmployee?: { id: string; employeeId: string; fullName: string; email: string } | null;
  createdBy?: { id: string; fullName: string; email: string } | null;
  daysUntil?: number;
  isUpcoming?: boolean;
}

export interface EventCalendarListParams {
  type?: string;
  employeeId?: string;
  upcoming?: string;
  page?: string;
  limit?: string;
}