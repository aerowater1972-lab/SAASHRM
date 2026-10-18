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
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { AuthGuard } from '@common/guards/auth.guard';
import { PermissionGuard } from '@common/guards/permission.guard';
import { Permissions } from '@common/decorators/permissions.decorator';
import { TenantId } from '@common/decorators/tenant.decorator';
import { CurrentUser } from '@common/decorators/current-user.decorator';
import { AttendanceService } from '@modules/attendance/services/attendance.service';
import { extractClientIp } from '@modules/attendance/controllers/attendance.controller';
import { ClockInDto } from '@modules/attendance/dto/clock-in.dto';
import { ClockOutDto } from '@modules/attendance/dto/clock-out.dto';
import { AttendanceCorrectionDto } from '@modules/attendance/dto/attendance-correction.dto';

@ApiTags('ESS - Attendance')
@ApiBearerAuth()
@UseGuards(AuthGuard, PermissionGuard)
@Controller('ess')
export class AttendanceEssController {
  constructor(private readonly attendanceService: AttendanceService) {}

  @Post('clock-in')
  @Permissions('ess:attendance:clock')
  @ApiOperation({ summary: 'Clock in (delegates to attendance module)' })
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
  @Permissions('ess:attendance:clock')
  @ApiOperation({ summary: 'Clock out (delegates to attendance module)' })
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

  @Get('attendance')
  @Permissions('ess:attendance:read')
  @ApiOperation({ summary: 'My attendance history' })
  @ApiQuery({ name: 'startDate', required: false })
  @ApiQuery({ name: 'endDate', required: false })
  @ApiQuery({ name: 'status', required: false })
  getAttendance(
    @TenantId() tenantId: string,
    @CurrentUser('employeeId') employeeId: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('status') status?: string,
  ) {
    return this.attendanceService.findAll(tenantId, {
      employeeId,
      startDate,
      endDate,
      status: status as any,
    });
  }

  @Get('attendance/weekly')
  @Permissions('ess:attendance:read')
  @ApiOperation({ summary: 'My weekly attendance grid (GAP G2)' })
  @ApiQuery({ name: 'date', required: false, description: 'Tanggal acuan dalam minggu (default hari ini)' })
  getAttendanceWeekly(
    @TenantId() tenantId: string,
    @CurrentUser('employeeId') employeeId: string,
    @Query('date') date?: string,
  ) {
    return this.attendanceService.getEssWeekly(tenantId, employeeId, date);
  }

  // GAP Talenta Mobile: request attendance correction dari ESS.
  // Delegasi ke AttendanceService.correct(recordId, employeeId, dto) — sama dengan web.
  @Put('attendance/correction/:recordId')
  @Permissions('ess:attendance:clock')
  @ApiOperation({ summary: 'Request attendance correction for my own record (Talenta parity)' })
  requestCorrectionByRecord(
    @TenantId() tenantId: string,
    @Param('recordId') recordId: string,
    @CurrentUser('employeeId') employeeId: string,
    @Body() dto: AttendanceCorrectionDto,
  ) {
    return this.attendanceService.correct(tenantId, recordId, employeeId, dto);
  }

  @Get('attendance/corrections')
  @Permissions('ess:attendance:read')
  @ApiOperation({ summary: 'My attendance correction requests (Talenta parity)' })
  getMyCorrections(
    @TenantId() tenantId: string,
    @CurrentUser('employeeId') employeeId: string,
  ) {
    return this.attendanceService.findCorrectionsByRequester(tenantId, employeeId);
  }

  @Get('attendance/today')
  @Permissions('ess:attendance:read')
  @ApiOperation({ summary: 'My attendance status today (GAP G2)' })
  getAttendanceToday(
    @TenantId() tenantId: string,
    @CurrentUser('employeeId') employeeId: string,
  ) {
    return this.attendanceService.getToday(tenantId, employeeId);
  }

  @Post('attendance/correction')
  @Permissions('ess:attendance:clock')
  @ApiOperation({ summary: 'Request attendance correction' })
  requestCorrection(
    @TenantId() tenantId: string,
    @CurrentUser('employeeId') employeeId: string,
    @Body() dto: AttendanceCorrectionDto,
  ) {
    return this.attendanceService.correct(tenantId, '', employeeId, dto);
  }

  // US-06 / BR-03: manager approval on-the-go — same source logic as web.
  // approverId WAJIB user id (sub) agar guard segregation-of-duties
  // dan audit approvedBy konsisten; permission dinaikkan ke approve.
  @Post('approvals/correction/:id')
  @Permissions('attendance:correction:approve')
  @ApiOperation({ summary: 'Approve/reject a team attendance correction (mobile)' })
  reviewCorrection(
    @TenantId() tenantId: string,
    @Param('id') id: string,
    @CurrentUser('sub') approverId: string,
    @Body() dto: { approve: boolean },
  ) {
    return this.attendanceService.approveCorrection(tenantId, id, approverId, dto.approve);
  }
}
