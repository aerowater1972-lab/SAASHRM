import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@common/guards/auth.guard';
import { PermissionGuard } from '@common/guards/permission.guard';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { TenantId } from '@common/decorators/tenant.decorator';
import { Permissions } from '@common/decorators/permissions.decorator';
import { OverviewService } from '../services/overview.service';

@ApiTags('Recruitment - Overview, Calendar, Reports & Activity Log')
@ApiBearerAuth()
@UseGuards(AuthGuard, PermissionGuard)
@Controller('recruitment')
export class OverviewController {
  constructor(private readonly overview: OverviewService) {}

  @Get('overview')
  @Permissions('recruitment:application:read')
  @ApiOperation({
    summary:
      'Recruitment home overview: upcoming interviews, candidates overview, job openings overview (Talenta Home menu)',
  })
  @ApiQuery({ name: 'jobPostingId', required: false, type: String })
  getOverview(@TenantId() tenantId: string, @Query('jobPostingId') jobPostingId?: string) {
    return this.overview.getOverview(tenantId, { jobPostingId });
  }

  @Get('interview-calendar')
  @Permissions('recruitment:interview:read')
  @ApiOperation({ summary: 'Interview calendar over a date range (Talenta Calendar menu)' })
  @ApiQuery({ name: 'from', required: false, type: String, description: 'ISO date (default: now)' })
  @ApiQuery({ name: 'to', required: false, type: String, description: 'ISO date (default: from + 30 days)' })
  @ApiQuery({ name: 'status', required: false, type: String })
  getInterviewCalendar(
    @TenantId() tenantId: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('status') status?: string,
  ) {
    return this.overview.getInterviewCalendar(tenantId, { from, to, status });
  }

  @Get('reports/time-to-hire')
  @Permissions('recruitment:application:read')
  @ApiOperation({ summary: 'Time to Hire report, overall & per job posting (Talenta Reports menu)' })
  @ApiQuery({ name: 'jobPostingId', required: false, type: String })
  @ApiQuery({ name: 'startDate', required: false, type: String })
  @ApiQuery({ name: 'endDate', required: false, type: String })
  getTimeToHire(
    @TenantId() tenantId: string,
    @Query('jobPostingId') jobPostingId?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    return this.overview.getTimeToHire(tenantId, { jobPostingId, startDate, endDate });
  }

  @Get('activity-log')
  @Permissions('recruitment:application:read')
  @ApiOperation({
    summary: 'Recruitment activity log (Talenta Activity log menu), filterable by entity/action/date',
  })
  @ApiQuery({ name: 'entity', required: false, type: String })
  @ApiQuery({ name: 'action', required: false, type: String })
  @ApiQuery({ name: 'startDate', required: false, type: String })
  @ApiQuery({ name: 'endDate', required: false, type: String })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  getActivityLog(
    @TenantId() tenantId: string,
    @Query('entity') entity?: string,
    @Query('action') action?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.overview.getActivityLog(tenantId, {
      entity,
      action,
      startDate,
      endDate,
      page: page ? parseInt(page, 10) : undefined,
      limit: limit ? parseInt(limit, 10) : undefined,
    });
  }
}
