import { Controller, Get, Post, Param, Query, Body, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AuthGuard } from '@common/guards/auth.guard';
import { PermissionGuard } from '@common/guards/permission.guard';
import { Permissions } from '@common/decorators/permissions.decorator';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { TenantId } from '@common/decorators/tenant.decorator';
import { CurrentUser } from '@common/decorators/current-user.decorator';
import { AnalyticsService } from '../services/analytics.service';
import { WorkforceInsightsService } from '../services/workforce-insights.service';
import { AnalyticsFilterDto } from '../dto/analytics-filter.dto';
import { AnalyticsExportDto } from '../dto/analytics-export.dto';

@ApiTags('Analytics')
@ApiBearerAuth()
@UseGuards(AuthGuard, PermissionGuard)
@Controller('analytics')
export class AnalyticsController {
  constructor(
    private readonly analyticsService: AnalyticsService,
    private readonly insightsService: WorkforceInsightsService,
  ) {}

  @Get('headcount')
  @Permissions('analytics:read')
  @ApiOperation({ summary: 'Headcount by department, status, and grade' })
  getHeadcount(@TenantId() tenantId: string, @Query() filters: AnalyticsFilterDto) {
    return this.analyticsService.getHeadcount(tenantId, filters);
  }

  @Get('headcount/trend')
  @Permissions('analytics:read')
  @ApiOperation({ summary: 'Headcount trend over time' })
  getHeadcountTrend(@TenantId() tenantId: string, @Query() filters: AnalyticsFilterDto) {
    return this.analyticsService.getHeadcountTrend(tenantId, filters);
  }

  @Get('attendance')
  @Permissions('analytics:read')
  @ApiOperation({ summary: 'Attendance summary with avg presence, late %, absent %' })
  getAttendanceSummary(@TenantId() tenantId: string, @Query() filters: AnalyticsFilterDto) {
    return this.analyticsService.getAttendanceSummary(tenantId, filters);
  }

  @Get('attendance/department/:departmentId')
  @Permissions('analytics:read')
  @ApiOperation({ summary: 'Attendance breakdown by department' })
  getAttendanceByDepartment(
    @TenantId() tenantId: string,
    @Param('departmentId') departmentId: string,
    @Query() filters: AnalyticsFilterDto,
  ) {
    return this.analyticsService.getAttendanceByDepartment(tenantId, departmentId, filters);
  }

  @Get('leave')
  @Permissions('analytics:read')
  @ApiOperation({ summary: 'Leave utilization summary by leave type' })
  getLeaveSummary(@TenantId() tenantId: string, @Query() filters: AnalyticsFilterDto) {
    return this.analyticsService.getLeaveSummary(tenantId, filters);
  }

  @Get('leave/utilization')
  @Permissions('analytics:read')
  @ApiOperation({ summary: 'Detailed leave utilization per employee, department, and monthly trend' })
  getLeaveUtilization(@TenantId() tenantId: string, @Query() filters: AnalyticsFilterDto) {
    return this.analyticsService.getLeaveUtilization(tenantId, filters);
  }

  @Get('payroll')
  @Permissions('analytics:read')
  @ApiOperation({ summary: 'Payroll summary total, avg, by department' })
  getPayrollSummary(@TenantId() tenantId: string, @Query() filters: AnalyticsFilterDto) {
    return this.analyticsService.getPayrollSummary(tenantId, filters);
  }

  @Get('payroll/component')
  @Permissions('analytics:read')
  @ApiOperation({ summary: 'Payroll breakdown by component type' })
  getPayrollByComponent(@TenantId() tenantId: string, @Query() filters: AnalyticsFilterDto) {
    return this.analyticsService.getPayrollByComponent(tenantId, filters);
  }

  @Get('recruitment')
  @Permissions('analytics:read')
  @ApiOperation({ summary: 'Recruitment funnel by application stage' })
  getRecruitmentFunnel(@TenantId() tenantId: string, @Query() filters: AnalyticsFilterDto) {
    return this.analyticsService.getRecruitmentFunnel(tenantId, filters);
  }

  @Get('recruitment/time-to-hire')
  @Permissions('analytics:read')
  @ApiOperation({ summary: 'Average time to hire' })
  getTimeToHire(@TenantId() tenantId: string, @Query() filters: AnalyticsFilterDto) {
    return this.analyticsService.getTimeToHire(tenantId, filters);
  }

  @Get('performance')
  @Permissions('analytics:read')
  @ApiOperation({ summary: 'Performance score distribution' })
  getPerformanceDistribution(@TenantId() tenantId: string, @Query() filters: AnalyticsFilterDto) {
    return this.analyticsService.getPerformanceDistribution(tenantId, filters);
  }

  @Get('turnover')
  @Permissions('analytics:read')
  @ApiOperation({ summary: 'Turnover rate by period' })
  getTurnoverRate(@TenantId() tenantId: string, @Query() filters: AnalyticsFilterDto) {
    return this.analyticsService.getTurnoverRate(tenantId, filters);
  }

  @Get('workforce-cost')
  @Permissions('analytics:read')
  @ApiOperation({ summary: 'Cost of workforce: salary, BPJS, benefit per period/department' })
  getWorkforceCost(@TenantId() tenantId: string, @Query() filters: AnalyticsFilterDto) {
    return this.analyticsService.getWorkforceCost(tenantId, filters);
  }

  @Get('bradford')
  @Permissions('analytics:read')
  @ApiOperation({ summary: 'Skor Bradford keterputusan absensi sakit (S^2 x D)' })
  getBradford(@TenantId() tenantId: string, @Query() filters: AnalyticsFilterDto) {
    return this.analyticsService.getBradfordScores(tenantId, filters);
  }

  @Get('flight-risk')
  @Permissions('analytics:read')
  @ApiOperation({ summary: 'Heuristik risiko keluar karyawan (Bradford, SP, lembur, PIP, IDP)' })
  getFlightRisk(@TenantId() tenantId: string, @Query() filters: AnalyticsFilterDto) {
    return this.analyticsService.getFlightRisk(tenantId, filters);
  }

  @Get('insights')
  @Permissions('analytics:read')
  @ApiOperation({ summary: 'Sinyal proaktif berbasis aturan (tren telat/absen, kontrak, probation, cuti, spoof, headcount)' })
  getInsights(@TenantId() tenantId: string) {
    return this.insightsService.getInsights(tenantId);
  }

  @Get('lk-kphpp')
  @Permissions('analytics:read')
  @ApiOperation({ summary: 'Laporan Ketenagakerjaan (LK/KPHPP) bulanan ke Kemenaker' })
  getLkKphpp(@TenantId() tenantId: string, @Query() filters: AnalyticsFilterDto) {
    return this.analyticsService.getLkKphppReport(tenantId, filters);
  }

  @Get('overtime-by-grade')
  @Permissions('analytics:read')
  @ApiOperation({ summary: 'Lembur berbayar per grade (jam, sesi, rata-rata)' })
  getOvertimeByGrade(@TenantId() tenantId: string, @Query() filters: AnalyticsFilterDto) {
    return this.analyticsService.getOvertimeByGrade(tenantId, filters);
  }

  @Get('gender-pay-gap')
  @Permissions('analytics:read')
  @ApiOperation({ summary: 'Gender Pay Gap (KEBSD requirement)' })
  getGenderPayGap(@TenantId() tenantId: string, @Query() filters: AnalyticsFilterDto) {
    return this.analyticsService.getGenderPayGap(tenantId, filters);
  }

  @Post('export')
  @Permissions('analytics:read')
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @ApiOperation({ summary: 'Export an analytics report as CSV/PDF' })
  exportReport(
    @TenantId() tenantId: string,
    @CurrentUser('employeeId') userId: string,
    @Body() dto: AnalyticsExportDto,
  ) {
    return this.analyticsService.exportReport(tenantId, userId, dto);
  }

  @Get('dashboard/summary')
  @Permissions('analytics:read')
  @ApiOperation({ summary: 'Executive dashboard with all KPIs' })
  getDashboardSummary(@TenantId() tenantId: string, @Query() filters: AnalyticsFilterDto) {
    return this.analyticsService.getDashboardSummary(tenantId, filters);
  }

  @Get('drill-down/:metric')
  @Permissions('analytics:read')
  @ApiOperation({
    summary:
      'Drill-down record di balik angka KPI: headcount | attendance-late | attendance-absent | leave-pending | leave-used | turnover | recruitment | performance-low',
  })
  @ApiQuery({ name: 'startDate', required: false, type: String })
  @ApiQuery({ name: 'endDate', required: false, type: String })
  @ApiQuery({ name: 'departmentId', required: false, type: String })
  @ApiQuery({ name: 'stage', required: false, type: String, description: 'Filter status (recruitment)' })
  @ApiQuery({ name: 'threshold', required: false, type: String, description: 'Batas skor (performance-low, default 3)' })
  @ApiQuery({ name: 'limit', required: false, type: String })
  getDrillDown(
    @TenantId() tenantId: string,
    @Param('metric') metric: string,
    @Query() filters: AnalyticsFilterDto,
    @Query('stage') stage?: string,
    @Query('threshold') threshold?: string,
    @Query('limit') limit?: string,
  ) {
    return this.analyticsService.getDrillDown(tenantId, metric, {
      ...filters,
      stage,
      threshold,
      limit,
    });
  }

  @Get('comparison')
  @Permissions('analytics:read')
  @ApiOperation({
    summary:
      'Perbandingan KPI periode berjalan vs periode sebelumnya (headcount, hires, exits, turnover, absensi, cuti, payroll, performa)',
  })
  getPeriodComparison(@TenantId() tenantId: string, @Query() filters: AnalyticsFilterDto) {
    return this.analyticsService.getPeriodComparison(tenantId, filters);
  }

  @Get('dei')
  @Permissions('analytics:read')
  @ApiOperation({
    summary:
      'DEI / people analytics: distribusi usia, masa kerja, representasi gender per departemen & grade, mix tipe kontrak',
  })
  getDeiAnalytics(@TenantId() tenantId: string, @Query() filters: AnalyticsFilterDto) {
    return this.analyticsService.getDeiAnalytics(tenantId, filters);
  }
}
