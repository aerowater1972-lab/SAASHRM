import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AuthGuard } from '@common/guards/auth.guard';
import { PermissionGuard } from '@common/guards/permission.guard';
import { Permissions } from '@common/decorators/permissions.decorator';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { TenantId } from '@common/decorators/tenant.decorator';
import { CurrentUser } from '@common/decorators/current-user.decorator';
import { CustomDashboardService } from '../services/custom-dashboard.service';
import { AnalyticsFilterDto } from '../dto/analytics-filter.dto';
import {
  CreateDashboardDto,
  CreateWidgetDto,
  UpdateDashboardDto,
  UpdateWidgetDto,
} from '../dto/custom-dashboard.dto';

@ApiTags('Analytics - Custom Dashboard')
@ApiBearerAuth()
@UseGuards(AuthGuard, PermissionGuard)
@Controller('analytics/dashboards')
export class CustomDashboardController {
  constructor(private readonly service: CustomDashboardService) {}

  @Get()
  @Permissions('analytics:read')
  @ApiOperation({
    summary:
      'Daftar dashboard custom tenant (auto-seed "Dashboard Default" berisi headcount/attendance/payroll/turnover bila belum ada) — Talenta custom dashboard',
  })
  list(@TenantId() tenantId: string) {
    return this.service.findAll(tenantId);
  }

  @Get(':id')
  @Permissions('analytics:read')
  @ApiOperation({ summary: 'Detail dashboard beserta widget-nya' })
  detail(@TenantId() tenantId: string, @Param('id') id: string) {
    return this.service.findOne(tenantId, id);
  }

  @Post()
  @Permissions('analytics:read')
  @ApiOperation({ summary: 'Buat dashboard custom (dengan widget awal opsional)' })
  create(
    @TenantId() tenantId: string,
    @CurrentUser('employeeId') userId: string,
    @Body() dto: CreateDashboardDto,
  ) {
    return this.service.create(tenantId, userId, dto);
  }

  @Patch(':id')
  @Permissions('analytics:read')
  @ApiOperation({ summary: 'Ubah dashboard (nama, deskripsi, layout, default)' })
  update(
    @TenantId() tenantId: string,
    @Param('id') id: string,
    @Body() dto: UpdateDashboardDto,
  ) {
    return this.service.update(tenantId, id, dto);
  }

  @Delete(':id')
  @Permissions('analytics:read')
  @ApiOperation({ summary: 'Hapus dashboard (dashboard default tidak bisa dihapus)' })
  remove(@TenantId() tenantId: string, @Param('id') id: string) {
    return this.service.remove(tenantId, id);
  }

  // ──────────────────────────────────────────────────────────────── Widgets

  @Get('widgets/:type/data')
  @Permissions('analytics:read')
  @Throttle({ default: { limit: 60, ttl: 60000 } })
  @ApiOperation({
    summary:
      'Preview data widget tanpa dashboard (widget picker): HEADCOUNT | ATTENDANCE | LEAVE | PAYROLL | TURNOVER | RECRUITMENT | PERFORMANCE | BRADFORD | FLIGHT_RISK | GENDER_PAY_GAP | WORKFORCE_COST',
  })
  previewWidgetData(
    @TenantId() tenantId: string,
    @Param('type') type: string,
    @Query() query: AnalyticsFilterDto,
  ) {
    return this.service.previewWidgetData(
      tenantId,
      type,
      query as AnalyticsFilterDto & { limit?: string },
    );
  }

  @Post(':id/widgets')
  @Permissions('analytics:read')
  @ApiOperation({ summary: 'Tambah widget ke dashboard' })
  addWidget(
    @TenantId() tenantId: string,
    @Param('id') id: string,
    @Body() dto: CreateWidgetDto,
  ) {
    return this.service.addWidget(tenantId, id, dto);
  }

  @Patch(':id/widgets/:widgetId')
  @Permissions('analytics:read')
  @ApiOperation({ summary: 'Ubah widget (posisi, ukuran, filter, visibilitas)' })
  updateWidget(
    @TenantId() tenantId: string,
    @Param('id') id: string,
    @Param('widgetId') widgetId: string,
    @Body() dto: UpdateWidgetDto,
  ) {
    return this.service.updateWidget(tenantId, id, widgetId, dto);
  }

  @Delete(':id/widgets/:widgetId')
  @Permissions('analytics:read')
  @ApiOperation({ summary: 'Hapus widget dari dashboard' })
  removeWidget(
    @TenantId() tenantId: string,
    @Param('id') id: string,
    @Param('widgetId') widgetId: string,
  ) {
    return this.service.removeWidget(tenantId, id, widgetId);
  }

  @Get(':id/widgets/:widgetId/data')
  @Permissions('analytics:read')
  @Throttle({ default: { limit: 60, ttl: 60000 } })
  @ApiOperation({ summary: 'Data widget: filter config widget digabung dengan query' })
  @ApiQuery({ name: 'startDate', required: false, type: String })
  @ApiQuery({ name: 'endDate', required: false, type: String })
  @ApiQuery({ name: 'departmentId', required: false, type: String })
  @ApiQuery({ name: 'period', required: false, type: String })
  @ApiQuery({ name: 'limit', required: false, type: String })
  widgetData(
    @TenantId() tenantId: string,
    @Param('id') id: string,
    @Param('widgetId') widgetId: string,
    @Query() query: AnalyticsFilterDto,
  ) {
    return this.service.getWidgetData(
      tenantId,
      id,
      widgetId,
      query as AnalyticsFilterDto & { limit?: string },
    );
  }
}
