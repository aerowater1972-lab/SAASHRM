import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Param,
  Body,
  Query,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { TenantId } from '@common/decorators/tenant.decorator';
import { CurrentUser } from '@common/decorators/current-user.decorator';
import { Permissions } from '@common/decorators/permissions.decorator';
import { AuthGuard } from '@common/guards/auth.guard';
import { PermissionGuard } from '@common/guards/permission.guard';
import { EventCalendarService } from '../services/event-calendar.service';
import { CreateEventCalendarDto, UpdateEventCalendarDto } from '../dto/event-calendar.dto';

@ApiTags('Event Calendar (Talenta Parity)')
@UseGuards(AuthGuard, PermissionGuard)
@Controller('event-calendar')
export class EventCalendarController {
  constructor(private readonly eventCalendarService: EventCalendarService) {}

  @Get()
  @ApiOperation({ summary: 'List event calendar items' })
  @Permissions('event-calendar:view')
  findAll(
    @TenantId() tenantId: string,
    @Query('type') type?: string,
    @Query('employeeId') employeeId?: string,
    @Query('upcoming') upcoming?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.eventCalendarService.findAll(tenantId, { type, employeeId, upcoming, page, limit });
  }

  @Get('upcoming')
  @ApiOperation({ summary: 'Get upcoming events within N days' })
  @Permissions('event-calendar:view')
  getUpcoming(@TenantId() tenantId: string, @Query('days') days?: string) {
    const daysAhead = days ? parseInt(days, 10) : 30;
    return this.eventCalendarService.getUpcomingEvents(tenantId, daysAhead);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get event calendar detail' })
  @Permissions('event-calendar:view')
  findOne(@TenantId() tenantId: string, @Param('id') id: string) {
    return this.eventCalendarService.findById(tenantId, id);
  }

  @Post()
  @ApiOperation({ summary: 'Create event calendar item' })
  @Permissions('event-calendar:manage')
  create(@TenantId() tenantId: string, @CurrentUser() user: any, @Body() dto: CreateEventCalendarDto) {
    return this.eventCalendarService.create(tenantId, user.sub, dto);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Update event calendar item' })
  @Permissions('event-calendar:manage')
  update(@TenantId() tenantId: string, @Param('id') id: string, @Body() dto: UpdateEventCalendarDto) {
    return this.eventCalendarService.update(tenantId, id, dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete event calendar item' })
  @Permissions('event-calendar:manage')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@TenantId() tenantId: string, @Param('id') id: string) {
    return this.eventCalendarService.delete(tenantId, id);
  }
}