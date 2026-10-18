import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { CustomDashboardService } from './custom-dashboard.service';
import { AnalyticsService } from './analytics.service';
import { PrismaService } from '@common/prisma/prisma.service';

describe('CustomDashboardService', () => {
  let service: CustomDashboardService;

  const mockCustomDashboard = {
    findMany: jest.fn(),
    findFirst: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    updateMany: jest.fn(),
    delete: jest.fn(),
    count: jest.fn(),
  };
  const mockDashboardWidget = {
    findFirst: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  };
  const mockAnalytics = {
    getHeadcount: jest.fn(),
    getAttendanceSummary: jest.fn(),
    getLeaveSummary: jest.fn(),
    getPayrollSummary: jest.fn(),
    getTurnoverRate: jest.fn(),
    getRecruitmentFunnel: jest.fn(),
    getPerformanceDistribution: jest.fn(),
    getBradfordScores: jest.fn(),
    getFlightRisk: jest.fn(),
    getGenderPayGap: jest.fn(),
    getWorkforceCost: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CustomDashboardService,
        {
          provide: PrismaService,
          useValue: { customDashboard: mockCustomDashboard, dashboardWidget: mockDashboardWidget },
        },
        { provide: AnalyticsService, useValue: mockAnalytics },
      ],
    }).compile();

    service = module.get(CustomDashboardService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('findAll', () => {
    it('auto-seeds "Dashboard Default" with 4 insight widgets when tenant has none', async () => {
      mockCustomDashboard.count.mockResolvedValue(0);
      mockCustomDashboard.create.mockResolvedValue({ id: 'dash-1' });
      mockCustomDashboard.findMany.mockResolvedValue([{ id: 'dash-1', isDefault: true }]);

      const result = await service.findAll('tenant-x');

      expect(mockCustomDashboard.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ tenantId: 'tenant-x', isDefault: true }),
        }),
      );
      const createArg = mockCustomDashboard.create.mock.calls[0][0];
      expect(createArg.data.widgets.create).toHaveLength(4);
      expect(result).toHaveLength(1);
    });

    it('does not seed when dashboards already exist', async () => {
      mockCustomDashboard.count.mockResolvedValue(2);
      mockCustomDashboard.findMany.mockResolvedValue([{ id: 'd1' }]);

      await service.findAll('tenant-x');

      expect(mockCustomDashboard.create).not.toHaveBeenCalled();
      expect(mockCustomDashboard.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { tenantId: 'tenant-x' } }),
      );
    });
  });

  describe('findOne / remove guards', () => {
    it('findOne throws NotFoundException for missing dashboard', async () => {
      mockCustomDashboard.findFirst.mockResolvedValue(null);
      await expect(service.findOne('tenant-x', 'nope')).rejects.toThrow(NotFoundException);
    });

    it('remove blocks deleting the default dashboard', async () => {
      mockCustomDashboard.findFirst.mockResolvedValue({ id: 'd1', isDefault: true });
      await expect(service.remove('tenant-x', 'd1')).rejects.toThrow(BadRequestException);
      expect(mockCustomDashboard.delete).not.toHaveBeenCalled();
    });

    it('remove deletes non-default dashboard', async () => {
      mockCustomDashboard.findFirst.mockResolvedValue({ id: 'd1', isDefault: false });
      mockCustomDashboard.delete.mockResolvedValue({ id: 'd1' });
      await service.remove('tenant-x', 'd1');
      expect(mockCustomDashboard.delete).toHaveBeenCalledWith({ where: { id: 'd1' } });
    });
  });

  describe('create', () => {
    it('clears previous default flag when creating a new default dashboard', async () => {
      mockCustomDashboard.updateMany.mockResolvedValue({ count: 1 });
      mockCustomDashboard.create.mockResolvedValue({ id: 'd2' });

      await service.create('tenant-x', 'user-1', {
        name: 'Board Deck',
        isDefault: true,
      } as never);

      expect(mockCustomDashboard.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ tenantId: 'tenant-x', isDefault: true }),
        }),
      );
    });
  });

  describe('widget data resolver', () => {
    const widget = {
      id: 'w1',
      type: 'TURNOVER',
      config: { startDate: '2026-01-01', endDate: '2026-06-30' },
    };

    it('getWidgetData merges widget config with query and delegates to AnalyticsService', async () => {
      mockCustomDashboard.findFirst.mockResolvedValue({ id: 'd1', widgets: [widget] });
      mockAnalytics.getTurnoverRate.mockResolvedValue({ turnover: [] });

      const result = await service.getWidgetData('tenant-x', 'd1', 'w1', {
        departmentId: 'dept-9',
      } as never);

      expect(mockAnalytics.getTurnoverRate).toHaveBeenCalledWith('tenant-x', {
        startDate: '2026-01-01',
        endDate: '2026-06-30',
        departmentId: 'dept-9',
        limit: expect.any(Number),
      });
      expect(result).toEqual({ turnover: [] });
    });

    it('query filters override widget config filters', async () => {
      mockCustomDashboard.findFirst.mockResolvedValue({ id: 'd1', widgets: [widget] });
      mockAnalytics.getTurnoverRate.mockResolvedValue({ turnover: [] });

      await service.getWidgetData('tenant-x', 'd1', 'w1', {
        startDate: '2026-03-01',
      } as never);

      expect(mockAnalytics.getTurnoverRate).toHaveBeenCalledWith(
        'tenant-x',
        expect.objectContaining({ startDate: '2026-03-01', endDate: '2026-06-30' }),
      );
    });

    it('getWidgetData throws NotFoundException for unknown widget id', async () => {
      mockCustomDashboard.findFirst.mockResolvedValue({ id: 'd1', widgets: [] });
      await expect(
        service.getWidgetData('tenant-x', 'd1', 'missing', {} as never),
      ).rejects.toThrow(NotFoundException);
    });

    it('previewWidgetData maps HEADCOUNT to getHeadcount', async () => {
      mockAnalytics.getHeadcount.mockResolvedValue({ byDepartment: [] });
      await service.previewWidgetData('tenant-x', 'HEADCOUNT', {} as never);
      expect(mockAnalytics.getHeadcount).toHaveBeenCalledWith('tenant-x', expect.anything());
    });

    it('previewWidgetData rejects unknown widget type', async () => {
      await expect(
        service.previewWidgetData('tenant-x', 'NOPE', {} as never),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('widget CRUD', () => {
    it('addWidget creates widget bound to dashboard + tenant', async () => {
      mockCustomDashboard.findFirst.mockResolvedValue({ id: 'd1', widgets: [] });
      mockDashboardWidget.create.mockResolvedValue({ id: 'w9' });

      await service.addWidget('tenant-x', 'd1', {
        type: 'PAYROLL',
        title: 'Payroll bulan ini',
      } as never);

      expect(mockDashboardWidget.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          dashboardId: 'd1',
          tenantId: 'tenant-x',
          type: 'PAYROLL',
          title: 'Payroll bulan ini',
        }),
      });
    });

    it('removeWidget throws NotFoundException when widget missing', async () => {
      mockCustomDashboard.findFirst.mockResolvedValue({ id: 'd1', widgets: [] });
      mockDashboardWidget.findFirst.mockResolvedValue(null);
      await expect(service.removeWidget('tenant-x', 'd1', 'w1')).rejects.toThrow(
        NotFoundException,
      );
    });
  });
});
