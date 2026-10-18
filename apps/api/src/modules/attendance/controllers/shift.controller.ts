import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery, ApiBody } from '@nestjs/swagger';
import { TenantId } from '@common/decorators/tenant.decorator';
import { CurrentUser } from '@common/decorators/current-user.decorator';
import { Permissions } from '@common/decorators/permissions.decorator';
import { AuthGuard } from '@common/guards/auth.guard';
import { PermissionGuard } from '@common/guards/permission.guard';
import { ShiftService } from '../services/shift.service';
import { CreateShiftDto } from '../dto/create-shift.dto';
import { CreateRosterDto } from '../dto/create-roster.dto';
import { RosterEntryDto } from '../dto/roster-entry.dto';
import { ShiftSwapDto, PublishRosterDto } from '../dto/shift-swap.dto';
import { CreateHolidayDto } from '../dto/create-holiday.dto';

@ApiTags('Shifts & Rosters')
@ApiBearerAuth()
@UseGuards(AuthGuard, PermissionGuard)
@Controller('attendance')
export class ShiftController {
  constructor(private readonly shiftService: ShiftService) {}

  @Post('shifts')
  @Permissions('shifts:create')
  @ApiOperation({ summary: 'Create a new shift' })
  createShift(@TenantId() tenantId: string, @Body() dto: CreateShiftDto) {
    return this.shiftService.createShift(tenantId, dto);
  }

  @Get('shifts')
  @Permissions('shifts:read')
  @ApiOperation({ summary: 'Get all shifts' })
  findAllShifts(@TenantId() tenantId: string) {
    return this.shiftService.findAllShifts(tenantId);
  }

  @Get('shifts/employee-schedule/me')
  @Permissions('ess:shift:read')
  @ApiOperation({ summary: 'My schedule' })
  mySchedule(
    @TenantId() tenantId: string,
    @Query('startDate') startDate: string,
    @Query('endDate') endDate: string,
    @CurrentUser('employeeId') employeeId: string,
  ) {
    return this.shiftService.getEmployeeSchedule(tenantId, employeeId, new Date(startDate + 'T00:00:00'), new Date(endDate + 'T23:59:59'));
  }

  @Get('shifts/employee-schedule')
  @Permissions('ess:shift:read')
  @ApiOperation({ summary: 'Employee schedule range' })
  empSchedule(
    @TenantId() tenantId: string,
    @Query('startDate') startDate: string,
    @Query('endDate') endDate: string,
    @Query('employeeId') employeeId?: string,
  ) {
    const s = new Date(startDate + 'T00:00:00');
    const e = new Date(endDate + 'T23:59:59');
    if (employeeId) return this.shiftService.getEmployeeSchedule(tenantId, employeeId, s, e);
    return this.shiftService.prisma.rosterEntry.findMany({
      where: { date: { gte: s, lte: e }, roster: { tenantId, status: 'PUBLISHED' as any, isPublished: true } },
      include: { shift: true, roster: { select: { id: true, name: true } } },
      orderBy: { date: 'asc' },
    });
  }

  @Get('shifts/employee/exists')
  @Permissions('ess:shift:read')
  @ApiOperation({ summary: 'Check conflict' })
  checkConflict(
    @TenantId() tenantId: string,
    @Query('date') date: string,
    @Query('employeeId') employeeId: string,
  ) {
    return this.shiftService.hasShiftConflict(tenantId, employeeId, new Date(date + 'T00:00:00'));
  }

  @Post('shifts/sync-attendance')
  @Permissions('rosters:update')
  @ApiOperation({ summary: 'Sync attendance from roster' })
  @ApiBody({ schema: { type: 'object', properties: { dates: { type: 'array', items: { type: 'string' } }, rosterId: { type: 'string' }, employeeId: { type: 'string' } } } })
  async syncAtt(@TenantId() tenantId: string, @Body() body: { dates?: string[]; rosterId?: string; employeeId?: string }) {
    const out: any[] = [];
    const dates = body.dates ?? [new Date().toISOString().slice(0, 10)];
    for (const d of dates) {
      if (body.rosterId) out.push(await this.shiftService.syncAttendanceFromRoster(tenantId, body.rosterId, new Date(d + 'T00:00:00'), body.employeeId));
      else {
        const entries = await this.shiftService.prisma.rosterEntry.findMany({ where: { date: new Date(d + 'T00:00:00'), roster: { tenantId, status: 'PUBLISHED' as any, isPublished: true } } });
        for (const en of entries) out.push(await this.shiftService.syncAttendanceFromRoster(tenantId, en.rosterId, new Date(d + 'T00:00:00'), en.employeeId));
      }
    }
    return { synced: out.length, results: out };
  }

  @Post('shifts/generate')
  @Permissions('rosters:generate')
  @ApiOperation({ summary: 'Generate schedule' })
  genSchedule(@TenantId() tenantId: string, @Body() dto: { rosterId: string; startDate: string; endDate: string; pattern: 'rotate' | 'fixed' | 'flex' | '2shift'; shiftId?: string; rotationDays?: number; employeeIds?: string[] }) {
    return this.shiftService.generateShiftSchedule(tenantId, dto);
  }

  @Get('shifts/:id')
  @Permissions('shifts:read')
  @ApiOperation({ summary: 'Get shift by ID' })
  findOneShift(@TenantId() tenantId: string, @Param('id') id: string) {
    return this.shiftService.findOneShift(tenantId, id);
  }

  @Put('shifts/:id')
  @Permissions('shifts:update')
  @ApiOperation({ summary: 'Update shift' })
  updateShift(
    @TenantId() tenantId: string,
    @Param('id') id: string,
    @Body() dto: Partial<CreateShiftDto>,
  ) {
    return this.shiftService.updateShift(tenantId, id, dto);
  }

  @Delete('shifts/:id')
  @Permissions('shifts:delete')
  @ApiOperation({ summary: 'Delete shift (soft)' })
  deleteShift(@TenantId() tenantId: string, @Param('id') id: string) {
    return this.shiftService.deleteShift(tenantId, id);
  }

  @Post('rosters')
  @Permissions('rosters:create')
  @ApiOperation({ summary: 'Create a new roster' })
  createRoster(@TenantId() tenantId: string, @Body() dto: CreateRosterDto) {
    return this.shiftService.createRoster(tenantId, dto);
  }

  @Get('rosters')
  @Permissions('rosters:read')
  @ApiOperation({ summary: 'Get all rosters' })
  findAllRosters(@TenantId() tenantId: string) {
    return this.shiftService.findAllRosters(tenantId);
  }

  @Get('rosters/:id')
  @Permissions('rosters:read')
  @ApiOperation({ summary: 'Get roster by ID with entries' })
  findOneRoster(@TenantId() tenantId: string, @Param('id') id: string) {
    return this.shiftService.findOneRoster(tenantId, id);
  }

  @Post('rosters/:id/entries')
  @Permissions('rosters:update')
  @ApiOperation({ summary: 'Bulk assign shifts to roster' })
  addRosterEntries(
    @TenantId() tenantId: string,
    @Param('id') rosterId: string,
    @Body() dto: RosterEntryDto,
  ) {
    return this.shiftService.addRosterEntries(tenantId, rosterId, dto);
  }

  @Post('rosters/:id/swap')
  @Permissions('rosters:update')
  @ApiOperation({ summary: 'Request shift swap' })
  requestShiftSwap(
    @TenantId() tenantId: string,
    @Param('id') rosterEntryId: string,
    @CurrentUser('employeeId') employeeId: string,
    @Body() dto: ShiftSwapDto,
  ) {
    return this.shiftService.requestShiftSwap(tenantId, rosterEntryId, employeeId, dto);
  }

  @Post('rosters/:id/publish')
  @Permissions('rosters:publish')
  @ApiOperation({ summary: 'Publish roster' })
  publishRoster(
    @TenantId() tenantId: string,
    @Param('id') rosterId: string,
    @CurrentUser('employeeId') employeeId: string,
    @Body() dto: PublishRosterDto,
  ) {
    return this.shiftService.publishRoster(tenantId, rosterId, employeeId, dto.notifyEmployees ?? true);
  }

  @Post('rosters/:id/unpublish')
  @Permissions('rosters:publish')
  @ApiOperation({ summary: 'Unpublish roster' })
  unpublishRoster(@TenantId() tenantId: string, @Param('id') rosterId: string) {
    return this.shiftService.unpublishRoster(tenantId, rosterId);
  }

  @Get('swap-requests')
  @Permissions('rosters:read')
  @ApiOperation({ summary: 'List swap requests' })
  listSwapRequests(
    @TenantId() tenantId: string,
    @Query('status') status?: string,
    @Query('employeeId') employeeId?: string,
    @Query('rosterId') rosterId?: string,
  ) {
    return this.shiftService.listSwapRequests(tenantId, { status, employeeId, rosterId });
  }

  @Post('swap-requests/:id/target-approve')
  @Permissions('ess:shift:swap')
  @ApiOperation({ summary: 'Target approves swap' })
  targetApproveSwap(@TenantId() tenantId: string, @Param('id') id: string, @CurrentUser('employeeId') targetEmployeeId: string) {
    return this.shiftService.decideSwapAsTarget(tenantId, id, targetEmployeeId, true);
  }

  @Post('swap-requests/:id/target-reject')
  @Permissions('ess:shift:swap')
  @ApiOperation({ summary: 'Target rejects swap' })
  targetRejectSwap(@TenantId() tenantId: string, @Param('id') id: string, @CurrentUser('employeeId') targetEmployeeId: string) {
    return this.shiftService.decideSwapAsTarget(tenantId, id, targetEmployeeId, false);
  }

  @Post('swap-requests/:id/hr-approve')
  @Permissions('rosters:update')
  @ApiOperation({ summary: 'HR approves swap' })
  approveSwap(@TenantId() tenantId: string, @Param('id') id: string, @CurrentUser('employeeId') approverId: string) {
    return this.shiftService.decideSwapAsHr(tenantId, id, approverId, true);
  }

  @Post('swap-requests/:id/hr-reject')
  @Permissions('rosters:update')
  @ApiOperation({ summary: 'HR rejects swap' })
  rejectSwap(@TenantId() tenantId: string, @Param('id') id: string, @CurrentUser('employeeId') approverId: string) {
    return this.shiftService.decideSwapAsHr(tenantId, id, approverId, false);
  }

  @Post('swap-requests/:id/cancel')
  @Permissions('ess:shift:swap')
  @ApiOperation({ summary: 'Cancel swap' })
  cancelSwap(@TenantId() tenantId: string, @Param('id') id: string, @CurrentUser('employeeId') requesterId: string) {
    return this.shiftService.cancelSwapRequest(tenantId, id, requesterId);
  }

  @Post('holidays')
  @Permissions('holidays:create')
  @ApiOperation({ summary: 'Create a holiday' })
  createHoliday(@TenantId() tenantId: string, @Body() dto: CreateHolidayDto) {
    return this.shiftService.createHoliday(tenantId, dto);
  }

  @Get('holidays')
  @Permissions('holidays:read')
  @ApiOperation({ summary: 'Get holidays with filters' })
  @ApiQuery({ name: 'year', required: false })
  @ApiQuery({ name: 'entityId', required: false })
  findHolidays(
    @TenantId() tenantId: string,
    @Query('year') year?: string,
    @Query('entityId') entityId?: string,
  ) {
    return this.shiftService.findHolidays(tenantId, year ? parseInt(year, 10) : undefined, entityId);
  }
}
