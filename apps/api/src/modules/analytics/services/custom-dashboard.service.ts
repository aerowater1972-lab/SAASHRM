import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DashboardWidgetType, Prisma } from '@prisma/client';
import { PrismaService } from '@common/prisma/prisma.service';
import { AnalyticsService } from './analytics.service';
import { AnalyticsFilterDto } from '../dto/analytics-filter.dto';
import {
  CreateDashboardDto,
  CreateWidgetDto,
  UpdateDashboardDto,
  UpdateWidgetDto,
} from '../dto/custom-dashboard.dto';

export const DEFAULT_DASHBOARD_WIDGETS: Array<{
  type: DashboardWidgetType;
  title: string;
  positionX: number;
  positionY: number;
  sortOrder: number;
}> = [
  { type: 'HEADCOUNT', title: 'Headcount', positionX: 0, positionY: 0, sortOrder: 0 },
  { type: 'ATTENDANCE', title: 'Kehadiran', positionX: 4, positionY: 0, sortOrder: 1 },
  { type: 'PAYROLL', title: 'Payroll', positionX: 0, positionY: 3, sortOrder: 2 },
  { type: 'TURNOVER', title: 'Turnover', positionX: 4, positionY: 3, sortOrder: 3 },
];

/**
 * Custom Dashboard + Widget — menutup gap vs Talenta HR Analytics
 * ("custom dashboard yang bisa dikustomisasi sesuai kebutuhan people
 * analytics dan reporting").
 *
 * - CRUD dashboard per tenant (satu bisa ditandai default).
 * - CRUD widget dengan posisi grid, ukuran, visibilitas, dan config filter.
 * - Resolver data widget: setiap widgetType dipetakan ke method AnalyticsService
 *   sehingga frontend cukup memanggil GET .../widgets/:widgetId/data.
 * - Saat pertama kali dibuka dan belum ada dashboard, otomatis membuat
 *   "Dashboard Default" berisi widget insight dasar (headcount, attendance,
 *   payroll, turnover) — paralel dengan default insight di Talenta.
 */
@Injectable()
export class CustomDashboardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly analytics: AnalyticsService,
  ) {}

  // ─────────────────────────────────────────────────────────── Dashboard CRUD

  async findAll(tenantId: string) {
    await this.ensureDefaultDashboard(tenantId);
    return this.prisma.customDashboard.findMany({
      where: { tenantId },
      include: {
        widgets: {
          orderBy: [{ sortOrder: 'asc' }, { positionY: 'asc' }, { positionX: 'asc' }],
        },
      },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
    });
  }

  async findOne(tenantId: string, id: string) {
    const found = await this.prisma.customDashboard.findFirst({
      where: { id, tenantId },
      include: {
        widgets: {
          orderBy: [{ sortOrder: 'asc' }, { positionY: 'asc' }, { positionX: 'asc' }],
        },
      },
    });
    if (!found) throw new NotFoundException('Dashboard tidak ditemukan');
    return found;
  }

  async create(tenantId: string, userId: string | null, dto: CreateDashboardDto) {
    if (dto.isDefault) await this.clearDefault(tenantId, null);
    return this.prisma.customDashboard.create({
      data: {
        tenantId,
        name: dto.name,
        description: dto.description ?? null,
        isDefault: dto.isDefault ?? false,
        layout: (dto.layout ?? {}) as object,
        createdBy: userId,
        widgets: dto.widgets?.length
          ? {
              create: dto.widgets.map((w, i) => ({
                ...this.widgetData(w, i),
                tenant: { connect: { id: tenantId } },
              })),
            }
          : undefined,
      },
      include: { widgets: { orderBy: { sortOrder: 'asc' } } },
    });
  }

  async update(tenantId: string, id: string, dto: UpdateDashboardDto) {
    const existing = await this.findOne(tenantId, id);
    if (dto.isDefault) await this.clearDefault(tenantId, id);
    return this.prisma.customDashboard.update({
      where: { id: existing.id },
      data: {
        name: dto.name,
        description: dto.description,
        isDefault: dto.isDefault,
        layout: dto.layout as object | undefined,
      },
      include: { widgets: { orderBy: { sortOrder: 'asc' } } },
    });
  }

  async remove(tenantId: string, id: string) {
    const existing = await this.findOne(tenantId, id);
    if (existing.isDefault) {
      throw new BadRequestException(
        'Dashboard default tidak dapat dihapus. Tandai dashboard lain sebagai default terlebih dahulu.',
      );
    }
    return this.prisma.customDashboard.delete({ where: { id: existing.id } });
  }

  // ───────────────────────────────────────────────────────────── Widget CRUD

  async addWidget(tenantId: string, dashboardId: string, dto: CreateWidgetDto) {
    const dashboard = await this.findOne(tenantId, dashboardId);
    return this.prisma.dashboardWidget.create({
      data: {
        dashboardId: dashboard.id,
        tenantId,
        ...this.widgetData(dto, undefined),
      },
    });
  }

  async updateWidget(
    tenantId: string,
    dashboardId: string,
    widgetId: string,
    dto: UpdateWidgetDto,
  ) {
    await this.findOne(tenantId, dashboardId);
    const widget = await this.prisma.dashboardWidget.findFirst({
      where: { id: widgetId, dashboardId, tenantId },
    });
    if (!widget) throw new NotFoundException('Widget tidak ditemukan');
    return this.prisma.dashboardWidget.update({
      where: { id: widget.id },
      data: {
        title: dto.title,
        type: dto.type as DashboardWidgetType | undefined,
        positionX: dto.positionX,
        positionY: dto.positionY,
        width: dto.width,
        height: dto.height,
        config: dto.config as object | undefined,
        isVisible: dto.isVisible,
        sortOrder: dto.sortOrder,
      },
    });
  }

  async removeWidget(tenantId: string, dashboardId: string, widgetId: string) {
    await this.findOne(tenantId, dashboardId);
    const widget = await this.prisma.dashboardWidget.findFirst({
      where: { id: widgetId, dashboardId, tenantId },
    });
    if (!widget) throw new NotFoundException('Widget tidak ditemukan');
    return this.prisma.dashboardWidget.delete({ where: { id: widget.id } });
  }

  // ───────────────────────────────────────────────────── Widget data resolver

  /** Data widget dalam dashboard: gabungkan filter config widget + query. */
  async getWidgetData(
    tenantId: string,
    dashboardId: string,
    widgetId: string,
    query: AnalyticsFilterDto & { limit?: string },
  ) {
    const dashboard = await this.findOne(tenantId, dashboardId);
    const widget = dashboard.widgets.find((w) => w.id === widgetId);
    if (!widget) throw new NotFoundException('Widget tidak ditemukan');
    return this.resolveWidgetData(
      tenantId,
      widget.type,
      widget.config as Record<string, unknown>,
      query,
    );
  }

  /** Preview data widget tanpa dashboard (untuk widget picker). */
  async previewWidgetData(
    tenantId: string,
    type: string,
    query: AnalyticsFilterDto & { limit?: string },
  ) {
    return this.resolveWidgetData(tenantId, type, {}, query);
  }

  private async resolveWidgetData(
    tenantId: string,
    type: string,
    widgetConfig: Record<string, unknown>,
    query: AnalyticsFilterDto & { limit?: string },
  ) {
    // Filter query yang benar-benar diberikan menimpa config widget.
    const merged: AnalyticsFilterDto & { limit?: number } = {
      ...(widgetConfig as AnalyticsFilterDto),
    };
    for (const key of ['period', 'departmentId', 'startDate', 'endDate'] as const) {
      if (query[key] !== undefined) {
        (merged as Record<string, unknown>)[key] = query[key];
      }
    }
    const limit = Number(query.limit ?? (widgetConfig as { limit?: number })?.limit ?? 50);
    if (Number.isFinite(limit) && limit > 0) {
      merged.limit = Math.min(limit, 500);
    }

    switch (type) {
      case 'HEADCOUNT':
        return this.analytics.getHeadcount(tenantId, merged);
      case 'ATTENDANCE':
        return this.analytics.getAttendanceSummary(tenantId, merged);
      case 'LEAVE':
        return this.analytics.getLeaveSummary(tenantId, merged);
      case 'PAYROLL':
        return this.analytics.getPayrollSummary(tenantId, merged);
      case 'TURNOVER':
        return this.analytics.getTurnoverRate(tenantId, merged);
      case 'RECRUITMENT':
        return this.analytics.getRecruitmentFunnel(tenantId, merged);
      case 'PERFORMANCE':
        return this.analytics.getPerformanceDistribution(tenantId, merged);
      case 'BRADFORD':
        return this.analytics.getBradfordScores(tenantId, merged);
      case 'FLIGHT_RISK':
        return this.analytics.getFlightRisk(tenantId, merged);
      case 'GENDER_PAY_GAP':
        return this.analytics.getGenderPayGap(tenantId, merged);
      case 'WORKFORCE_COST':
        return this.analytics.getWorkforceCost(tenantId, merged);
      default:
        throw new BadRequestException(`Tipe widget tidak dikenal: ${type}`);
    }
  }

  // ──────────────────────────────────────────────────────────────── Utilities

  private widgetData(dto: CreateWidgetDto, fallbackOrder: number | undefined) {
    return {
      type: dto.type as DashboardWidgetType,
      title: dto.title,
      positionX: dto.positionX ?? 0,
      positionY: dto.positionY ?? 0,
      width: dto.width ?? 4,
      height: dto.height ?? 3,
      config: (dto.config ?? {}) as Prisma.InputJsonValue,
      isVisible: dto.isVisible ?? true,
      sortOrder: dto.sortOrder ?? fallbackOrder ?? 0,
    };
  }

  private async clearDefault(tenantId: string, exceptId: string | null) {
    await this.prisma.customDashboard.updateMany({
      where: { tenantId, isDefault: true, ...(exceptId ? { id: { not: exceptId } } : {}) },
      data: { isDefault: false },
    });
  }

  /** Auto-seed dashboard default tenant saat pertama kali diakses. */
  private async ensureDefaultDashboard(tenantId: string) {
    const count = await this.prisma.customDashboard.count({ where: { tenantId } });
    if (count > 0) return;
    try {
      await this.prisma.customDashboard.create({
        data: {
          tenantId,
          name: 'Dashboard Default',
          description:
            'Insight dasar otomatis (headcount, kehadiran, payroll, turnover) — paralel default HR Analytics Talenta',
          isDefault: true,
          widgets: {
            create: DEFAULT_DASHBOARD_WIDGETS.map((w, i) => ({
              ...w,
              sortOrder: i,
              tenant: { connect: { id: tenantId } },
            })),
          },
        },
      });
    } catch {
      /* race: dashboard lain baru dibuat oleh request paralel — abaikan */
    }
  }
}
