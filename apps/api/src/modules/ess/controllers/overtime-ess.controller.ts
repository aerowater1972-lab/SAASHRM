import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { AuthGuard } from '@common/guards/auth.guard';
import { PermissionGuard } from '@common/guards/permission.guard';
import { Permissions } from '@common/decorators/permissions.decorator';
import { TenantId } from '@common/decorators/tenant.decorator';
import { CurrentUser } from '@common/decorators/current-user.decorator';
import { OvertimeService } from '@modules/attendance/services/overtime.service';
import { CreateOvertimeDto } from '@modules/attendance/dto/create-overtime.dto';
import { ReconcileOvertimeDto } from '@modules/attendance/dto/reconcile-overtime.dto';

@ApiTags('ESS - Overtime (Lembur)')
@ApiBearerAuth()
@UseGuards(AuthGuard, PermissionGuard)
@Controller('ess/overtime')
export class OvertimeEssController {
  constructor(private readonly overtimeService: OvertimeService) {}

  @Get('requests')
  @Permissions('ess:overtime:read')
  @ApiOperation({ summary: 'My overtime requests (lembur)' })
  @ApiQuery({ name: 'startDate', required: false })
  @ApiQuery({ name: 'endDate', required: false })
  getMyRequests(
    @TenantId() tenantId: string,
    @CurrentUser('employeeId') employeeId: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    return this.overtimeService.findRecords(tenantId, {
      employeeId,
      startDate,
      endDate,
    });
  }

  @Post('requests')
  @Permissions('ess:overtime:create')
  @ApiOperation({ summary: 'Submit overtime request (ajukan lembur)' })
  createRequest(
    @TenantId() tenantId: string,
    @CurrentUser('employeeId') employeeId: string,
    @Body() dto: CreateOvertimeDto,
  ) {
    return this.overtimeService.createRequest(tenantId, employeeId, dto);
  }

  @Get('records')
  @Permissions('ess:overtime:read')
  @ApiOperation({ summary: 'My overtime records (rekap lembur)' })
  @ApiQuery({ name: 'startDate', required: false })
  @ApiQuery({ name: 'endDate', required: false })
  getMyRecords(
    @TenantId() tenantId: string,
    @CurrentUser('employeeId') employeeId: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    return this.overtimeService.findRecords(tenantId, {
      employeeId,
      startDate,
      endDate,
    });
  }

  @Get('summary')
  @Permissions('ess:overtime:read')
  @ApiOperation({ summary: 'Overtime payable summary (ringkasan lembur terbayar)' })
  @ApiQuery({ name: 'startDate', required: true })
  @ApiQuery({ name: 'endDate', required: true })
  getSummary(
    @TenantId() tenantId: string,
    @CurrentUser('employeeId') employeeId: string,
    @Query('startDate') startDate: string,
    @Query('endDate') endDate: string,
  ) {
    return this.overtimeService.getSummary(tenantId, employeeId, startDate, endDate);
  }

  @Post('reconcile')
  @Permissions('ess:overtime:clock')
  @ApiOperation({ summary: 'Reconcile actual overtime from clock-out (rekonsiliasi lembur)' })
  reconcile(
    @TenantId() tenantId: string,
    @CurrentUser('employeeId') employeeId: string,
    @Body() dto: ReconcileOvertimeDto,
    @Query('date') date?: string,
  ) {
    return this.overtimeService.reconcile(
      tenantId,
      employeeId,
      date ? new Date(date) : new Date(),
      dto.actualMinutes,
    );
  }
}