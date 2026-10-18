import {
  Controller,
  Get,
  Post,
  Put,
  Body,
  Param,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { Throttle } from '@nestjs/throttler';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { TenantId } from '@common/decorators/tenant.decorator';
import { CurrentUser } from '@common/decorators/current-user.decorator';
import { Permissions } from '@common/decorators/permissions.decorator';
import { AuthGuard } from '@common/guards/auth.guard';
import { PermissionGuard } from '@common/guards/permission.guard';
import { AttendanceService } from '../services/attendance.service';
import { QrTokenService } from '../services/qr-token.service';
import { AuditService } from '@modules/admin/services/audit.service';
import { ClockInDto } from '../dto/clock-in.dto';
import { ClockOutDto } from '../dto/clock-out.dto';
import { AttendanceFilterDto } from '../dto/attendance-filter.dto';
import { AttendanceCorrectionDto } from '../dto/attendance-correction.dto';
import { UpdateAntiSpoofSettingsDto } from '../dto/anti-spoof-settings.dto';
import { CreateWorkLocationDto, UpdateWorkLocationDto } from '../dto/work-location.dto';

/** Ambil IP klien asli (depan X-Forwarded-For bila ada proxy/load balancer). */
export function extractClientIp(req: Request): string | undefined {
  const xff = req.headers['x-forwarded-for'];
  if (typeof xff === 'string' && xff.length > 0) {
    return xff.split(',')[0].trim();
  }
  return req.ip ?? req.socket?.remoteAddress ?? undefined;
}

@ApiTags('Attendance')
@ApiBearerAuth()
@UseGuards(AuthGuard, PermissionGuard)
@Controller('attendance')
export class AttendanceController {
  constructor(
    private readonly attendanceService: AttendanceService,
    private readonly qrTokenService: QrTokenService,
    private readonly auditService: AuditService,
  ) {}

  @Post('clock-in')
  @Permissions('ess:attendance:clock', 'attendance:create')
  @ApiOperation({ summary: 'Clock in with GPS location and method' })
  clockIn(
    @TenantId() tenantId: string,
    @CurrentUser('employeeId') employeeId: string,
    @Body() dto: ClockInDto,
    @Req() req: Request,
  ) {
    return this.attendanceService.clockIn(tenantId, employeeId, dto, {
      clientIp: extractClientIp(req),
    });
  }

  @Post('clock-out')
  @Permissions('ess:attendance:clock', 'attendance:create')
  @ApiOperation({ summary: 'Clock out with GPS location and method' })
  clockOut(
    @TenantId() tenantId: string,
    @CurrentUser('employeeId') employeeId: string,
    @Body() dto: ClockOutDto,
    @Req() req: Request,
  ) {
    return this.attendanceService.clockOut(tenantId, employeeId, dto, {
      clientIp: extractClientIp(req),
    });
  }

  @Get('qr-token')
  @Permissions('ess:attendance:clock', 'attendance:read')
  @ApiOperation({
    summary:
      'Issue rotating attendance QR token untuk kiosk/admin (token HMAC, rotasi otomatis, single-use per karyawan) + PNG data URL',
  })
  async issueQrToken(@TenantId() tenantId: string) {
    const issued = this.qrTokenService.issue(tenantId);
    const qrDataUrl = await this.qrTokenService.toDataUrl(issued.token);
    return { ...issued, qrDataUrl };
  }

  @Get('work-locations')
  @Permissions('attendance:read', 'ess:attendance:read')
  @ApiOperation({ summary: 'List work locations (geofence + allowlist jaringan)' })
  listWorkLocations(@TenantId() tenantId: string) {
    return this.attendanceService.listWorkLocations(tenantId);
  }

  @Post('work-locations')
  @Permissions('attendance:create')
  @ApiOperation({ summary: 'Create work location (radius geofence + allowlist IP/SSID)' })
  createWorkLocation(@TenantId() tenantId: string, @Body() dto: CreateWorkLocationDto) {
    return this.attendanceService.createWorkLocation(tenantId, dto);
  }

  @Put('work-locations/:id')
  @Permissions('attendance:create')
  @ApiOperation({ summary: 'Update work location (termasuk allowlist IP/SSID)' })
  updateWorkLocation(
    @TenantId() tenantId: string,
    @Param('id') id: string,
    @Body() dto: UpdateWorkLocationDto,
  ) {
    return this.attendanceService.updateWorkLocation(tenantId, id, dto);
  }

  @Get('records')
  @Permissions('attendance:read')
  @ApiOperation({ summary: 'Get attendance records with filters' })
  findAll(
    @TenantId() tenantId: string,
    @Query() filters: AttendanceFilterDto,
  ) {
    return this.attendanceService.findAll(tenantId, filters);
  }

  @Get('records/:id')
  @Permissions('attendance:read')
  @ApiOperation({ summary: 'Get attendance record by ID' })
  findOne(@TenantId() tenantId: string, @Param('id') id: string) {
    return this.attendanceService.findOne(tenantId, id);
  }

  @Put('records/:id')
  @Permissions('attendance:correction:create')
  @ApiOperation({ summary: 'Correct attendance record (requires approval)' })
  correct(
    @TenantId() tenantId: string,
    @Param('id') id: string,
    @CurrentUser('employeeId') employeeId: string,
    @Body() dto: AttendanceCorrectionDto,
  ) {
    return this.attendanceService.correct(tenantId, id, employeeId, dto);
  }

  @Get('today')
  @Permissions('ess:attendance:read', 'attendance:read')
  @ApiOperation({ summary: 'Get current day attendance status' })
  getToday(
    @TenantId() tenantId: string,
    @CurrentUser('employeeId') employeeId: string,
  ) {
    return this.attendanceService.getToday(tenantId, employeeId);
  }

  @Get('flagged')
  @Permissions('attendance:read')
  @ApiOperation({ summary: 'List attendance records flagged as suspicious by anti-spoof checks' })
  findFlagged(
    @TenantId() tenantId: string,
    @Query('reviewed') reviewed?: string,
  ) {
    return this.attendanceService.findFlagged(tenantId, reviewed);
  }

  @Post('records/:id/review-spoof')
  @Permissions('attendance:correction:approve')
  @ApiOperation({ summary: 'Mark a suspicious attendance record as reviewed by HR' })
  reviewSpoof(
    @TenantId() tenantId: string,
    @Param('id') id: string,
    @CurrentUser('employeeId') reviewerId: string,
    @Body() body: { note?: string },
  ) {
    return this.attendanceService.reviewSpoof(tenantId, id, reviewerId, body?.note);
  }

  @Get('anti-spoof/settings')
  @Permissions('attendance:biometric:enroll')
  @ApiOperation({ summary: 'Get effective per-tenant anti-spoof thresholds' })
  getAntiSpoofSettings(@TenantId() tenantId: string) {
    return this.attendanceService.getAntiSpoofSettings(tenantId);
  }

  @Put('anti-spoof/settings')
  @Permissions('attendance:biometric:enroll')
  @ApiOperation({ summary: 'Update per-tenant anti-spoof thresholds (null clears an override)' })
  updateAntiSpoofSettings(
    @TenantId() tenantId: string,
    @Body() dto: UpdateAntiSpoofSettingsDto,
  ) {
    return this.attendanceService.updateAntiSpoofSettings(tenantId, dto);
  }

  @Post('bulk')
  @Permissions('attendance:create')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @ApiOperation({ summary: 'Bulk create attendance records (HR admin)' })
  bulkCreate(
    @TenantId() tenantId: string,
    @Body() records: { employeeId: string; date: string; clockIn?: string; clockOut?: string; notes?: string }[],
  ) {
    return this.attendanceService.bulkCreate(tenantId, records);
  }

  @Post('periods/:id/close')
  @Permissions('attendance:period:close')
  @ApiOperation({ summary: 'Close attendance period and emit attendance.period.closed event to Payroll' })
  closePeriod(
    @TenantId() tenantId: string,
    @Param('id') id: string,
    @CurrentUser('employeeId') employeeId: string,
  ) {
    return this.attendanceService.closePeriod(tenantId, id, employeeId);
  }

  @Post('corrections/:id/approve')
  @Permissions('attendance:correction:approve')
  @ApiOperation({ summary: 'Approve an attendance correction (FR-06)' })
  approveCorrection(
    @TenantId() tenantId: string,
    @Param('id') id: string,
    @CurrentUser('employeeId') approverId: string,
  ) {
    return this.attendanceService.approveCorrection(tenantId, id, approverId, true);
  }

  @Post('corrections/:id/reject')
  @Permissions('attendance:correction:approve')
  @ApiOperation({ summary: 'Reject an attendance correction (FR-06)' })
  rejectCorrection(
    @TenantId() tenantId: string,
    @Param('id') id: string,
    @CurrentUser('employeeId') approverId: string,
  ) {
    return this.attendanceService.approveCorrection(tenantId, id, approverId, false);
  }

  // =========================== PAYROLL INTEGRATION (GAP R1) ===========================

  @Get('payroll-summary')
  @Permissions('payroll:read')
  @ApiOperation({
    summary: 'Aggregated attendance + overtime summary untuk payroll period (GAP R1)',
  })
  @ApiQuery({ name: 'periodId', required: true, description: 'Payroll period ID' })
  @ApiQuery({ name: 'employeeId', required: false, description: 'Filter per karyawan (opsional)' })
  getPayrollSummary(
    @TenantId() tenantId: string,
    @Query('periodId') periodId: string,
    @Query('employeeId') employeeId?: string,
  ) {
    return this.attendanceService.getPayrollSummary(tenantId, periodId, employeeId);
  }

  @Get('payroll-summary/aggregate')
  @Permissions('payroll:read')
  @ApiOperation({
    summary: 'Mesoscale aggregation per karyawan/kelompok untuk template gaji (GAP R1)',
  })
  @ApiQuery({ name: 'periodId', required: true, description: 'Payroll period ID' })
  @ApiQuery({ name: 'groupBy', required: false, description: 'employeeId | department' })
  aggregatePayrollSummary(
    @TenantId() tenantId: string,
    @Query('periodId') periodId: string,
    @Query('groupBy') groupBy: 'employeeId' | 'department' = 'employeeId',
  ) {
    return this.attendanceService.aggregatePayrollSummary(tenantId, periodId, groupBy);
  }

  @Get('audit-log')
  @Permissions('attendance:read')
  @ApiOperation({ summary: 'Audit log untuk peristiwa attendance (GAP R2)' })
  @ApiQuery({ name: 'startDate', required: false })
  @ApiQuery({ name: 'endDate', required: false })
  @ApiQuery({ name: 'entity', required: false, description: 'Filter nama entity (mis. AttendanceRecord)' })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  getAttendanceAuditLog(
    @TenantId() tenantId: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('entity') entity?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.auditService.findAll(tenantId, {
      module: 'attendance',
      entity,
      startDate,
      endDate,
      page: page ? parseInt(page, 10) : undefined,
      limit: limit ? parseInt(limit, 10) : undefined,
    });
  }
}
