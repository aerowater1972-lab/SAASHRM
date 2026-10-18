import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaService } from '@common/prisma/prisma.service';
import { PayrollAdjustmentService } from '@modules/payroll/services/payroll-adjustment.service';
import { CompensationService } from './compensation.service';

function buildPrismaMock() {
  return {
    compSalaryStructure: { create: jest.fn(), findMany: jest.fn(), findFirst: jest.fn(), update: jest.fn() },
    compReviewCycle: { create: jest.fn(), findMany: jest.fn(), findFirst: jest.fn(), update: jest.fn() },
    compAdjustment: { create: jest.fn(), createMany: jest.fn(), findMany: jest.fn(), findFirst: jest.fn(), update: jest.fn(), updateMany: jest.fn() },
    compAdjustmentMatrix: { create: jest.fn(), findMany: jest.fn(), findFirst: jest.fn(), update: jest.fn() },
    compEligibilityCriteria: { create: jest.fn(), findMany: jest.fn(), findFirst: jest.fn(), update: jest.fn() },
    compBonus: { create: jest.fn(), findMany: jest.fn(), findFirst: jest.fn(), update: jest.fn() },
    compChangeLog: { create: jest.fn(), findMany: jest.fn(), count: jest.fn() },
    employee: { findFirst: jest.fn() },
    employment: { findMany: jest.fn(), count: jest.fn(), findFirst: jest.fn() },
  };
}

type PrismaMock = ReturnType<typeof buildPrismaMock>;

describe('CompensationService (GAP-06 / Epic 2.1)', () => {
  let service: CompensationService;
  let prisma: PrismaMock;
  let adjustments: { create: jest.Mock };

  const TENANT = 'tenant-1';
  const USER = 'user-1';

  beforeEach(async () => {
    prisma = buildPrismaMock();
    adjustments = { create: jest.fn() };
    const moduleRef = await Test.createTestingModule({
      providers: [
        CompensationService,
        { provide: PrismaService, useValue: prisma },
        { provide: PayrollAdjustmentService, useValue: adjustments },
      ],
    }).compile();
    service = moduleRef.get(CompensationService);
  });

  afterEach(() => jest.clearAllMocks());

  it('CM-01: tolak struktur dengan min > mid', async () => {
    await expect(
      service.createStructure(TENANT, {
        jobFamily: 'Engineering',
        grade: 'E4',
        minSalary: 10,
        midSalary: 8,
        maxSalary: 15,
        effectiveDate: '2027-01-01',
      } as any),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('CM-01: buat struktur valid', async () => {
    prisma.compSalaryStructure.create.mockResolvedValue({ id: 's-1' });
    const res = await service.createStructure(TENANT, {
      jobFamily: 'Engineering',
      grade: 'E4',
      minSalary: 8,
      midSalary: 10,
      maxSalary: 12,
      effectiveDate: '2027-01-01',
    } as any);
    expect(res).toEqual({ id: 's-1' });
  });

  it('CM-04: bulk kosong DITOLAK', async () => {
    await expect(
      service.bulkAdjustments(TENANT, { effectiveDate: '2027-04-01', items: [] } as any),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('CM-04: approve cycle bulk-approve PENDING', async () => {
    prisma.compReviewCycle.findFirst.mockResolvedValue({ id: 'c-1', status: 'OPEN' });
    prisma.compAdjustment.updateMany.mockResolvedValue({ count: 3 });
    prisma.compReviewCycle.update.mockResolvedValue({ id: 'c-1', status: 'APPROVED' });
    const res = await service.approveCycle(TENANT, 'c-1', USER);
    expect(res).toEqual({ id: 'c-1', status: 'APPROVED' });
  });

  it('CM-04: bulk hitung persen + OPEN->IN_REVIEW', async () => {
    prisma.employee.findFirst.mockResolvedValue({ id: 'emp-1' });
    prisma.compReviewCycle.findFirst.mockResolvedValue({ id: 'c-1', status: 'OPEN' });
    prisma.compAdjustment.createMany.mockResolvedValue({ count: 2 });
    prisma.compReviewCycle.update.mockResolvedValue({ id: 'c-1', status: 'IN_REVIEW' });
    const res = await service.bulkAdjustments(TENANT, {
      reviewCycleId: 'c-1',
      effectiveDate: '2027-04-01',
      items: [
        { employeeId: 'emp-1', currentSalary: 10, proposedSalary: 11 },
        { employeeId: 'emp-1', currentSalary: 10, proposedSalary: 12 },
      ],
    } as any);
    expect(res).toEqual({ created: 2, reviewCycleId: 'c-1' });
    const rows = prisma.compAdjustment.createMany.mock.calls[0][0].data;
    expect(rows[0].adjustmentPercentage).toBe(10);
    expect(rows[1].adjustmentPercentage).toBe(20);
  });

  it('CM-06: sync APPROVED idempotent', async () => {
    prisma.compAdjustment.findFirst.mockResolvedValue({
      id: 'a-1',
      employeeId: 'emp-1',
      status: 'APPROVED',
      syncedToPayroll: false,
      adjustmentType: 'MERIT',
      currentSalary: 10,
      proposedSalary: 11,
      effectiveDate: new Date('2027-04-01'),
    });
    prisma.compAdjustment.update.mockResolvedValue({ id: 'a-1', status: 'APPLIED' });
    const res = await service.syncToPayroll(TENANT, 'a-1');
    expect((res as any).alreadySynced).toBe(false);
    expect(adjustments.create).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'SALARY_UPDATE', referenceId: 'a-1' }),
    );
    prisma.compAdjustment.findFirst.mockResolvedValue({
      id: 'a-1',
      status: 'APPROVED',
      syncedToPayroll: true,
    });
    const res2 = await service.syncToPayroll(TENANT, 'a-1');
    expect((res2 as any).alreadySynced).toBe(true);
    expect(adjustments.create).toHaveBeenCalledTimes(1);
  });

  it('CM-06: sync PENDING DITOLAK', async () => {
    prisma.compAdjustment.findFirst.mockResolvedValue({ id: 'a-2', status: 'PENDING' });
    await expect(service.syncToPayroll(TENANT, 'a-2')).rejects.toBeInstanceOf(BadRequestException);
  });

  it('CM-05: equity butuh struktur aktif', async () => {
    prisma.compSalaryStructure.findMany.mockResolvedValue([]);
    await expect(service.equityAnalysis(TENANT)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('CM-05: equity hitung compa-ratio + band', async () => {
    prisma.compSalaryStructure.findMany.mockResolvedValue([
      { jobFamily: 'Engineering', grade: 'E4', midSalary: 10 },
    ]);
    prisma.employment.findMany.mockResolvedValue([
      { salary: 9, grade: { name: 'E4' }, employee: { id: 'e1' }, position: { title: 'Dev' } },
      { salary: 15, grade: { name: 'E4' }, employee: { id: 'e2' }, position: { title: 'Dev' } },
    ]);
    prisma.employment.count.mockResolvedValue(2);
    const res = await service.equityAnalysis(TENANT);
    expect(res.items[0].compaRatio).toBe(90);
    expect(res.items[0].band).toBe('WITHIN');
    expect(res.items[1].band).toBe('ABOVE');
    expect(res.summary.withinBand).toBe(1);
  });

  it('CM-05: totalRewards tanpa employee DITOLAK', async () => {
    prisma.employee.findFirst.mockResolvedValue(null);
    await expect(service.totalRewards(TENANT, 'missing')).rejects.toBeInstanceOf(NotFoundException);
  });

  // ==================== TALPARITY: ADJUSTMENT MATRIX TESTS ====================

  it('matrix: buat matrix valid', async () => {
    prisma.compAdjustmentMatrix.create.mockResolvedValue({ id: 'm-1' });
    const res = await service.createMatrix(TENANT, {
      name: 'Merit Matrix 2027',
      matrixType: 'MERIT',
      minRating: 3.0,
      maxRating: 3.9,
      adjustmentPct: 5.0,
      effectiveDate: '2027-01-01',
    } as any);
    expect(res).toEqual({ id: 'm-1' });
  });

  it('matrix: tolak bila minRating > maxRating', async () => {
    await expect(
      service.createMatrix(TENANT, {
        name: 'Bad Matrix',
        matrixType: 'MERIT',
        minRating: 4.0,
        maxRating: 3.0,
        adjustmentPct: 5.0,
        effectiveDate: '2027-01-01',
      } as any),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('matrix: list matrices', async () => {
    prisma.compAdjustmentMatrix.findMany.mockResolvedValue([{ id: 'm-1' }]);
    const res = await service.listMatrices(TENANT, { matrixType: 'MERIT' });
    expect(res).toEqual([{ id: 'm-1' }]);
  });

  it('matrix: update matrix', async () => {
    prisma.compAdjustmentMatrix.findFirst.mockResolvedValue({ id: 'm-1', tenantId: TENANT });
    prisma.compAdjustmentMatrix.update.mockResolvedValue({ id: 'm-1' });
    const res = await service.updateMatrix(TENANT, 'm-1', { adjustmentPct: 7.5 } as any);
    expect(res).toEqual({ id: 'm-1' });
  });

  it('matrix: update matrix tidak ditemukan DITOLAK', async () => {
    prisma.compAdjustmentMatrix.findFirst.mockResolvedValue(null);
    await expect(service.updateMatrix(TENANT, 'missing', {} as any)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('matrix: delete (soft) matrix', async () => {
    prisma.compAdjustmentMatrix.findFirst.mockResolvedValue({ id: 'm-1', tenantId: TENANT });
    prisma.compAdjustmentMatrix.update.mockResolvedValue({ id: 'm-1', isActive: false });
    const res = await service.deleteMatrix(TENANT, 'm-1');
    expect(res).toEqual({ id: 'm-1', isActive: false });
  });

  // ==================== TALPARITY: ELIGIBILITY CRITERIA TESTS ====================

  it('eligibility: buat kriteria kelayakan', async () => {
    prisma.compEligibilityCriteria.create.mockResolvedValue({ id: 'e-1' });
    const res = await service.createEligibilityCriteria(TENANT, {
      name: 'Karyawan Tetap E4+',
      scope: 'GRADE',
      gradeId: 'g-1',
      minServiceMonths: 12,
      effectiveFrom: '2027-01-01',
    } as any);
    expect(res).toEqual({ id: 'e-1' });
  });

  it('eligibility: list kriteria', async () => {
    prisma.compEligibilityCriteria.findMany.mockResolvedValue([{ id: 'e-1' }]);
    const res = await service.listEligibilityCriterias(TENANT, { scope: 'GRADE' });
    expect(res).toEqual([{ id: 'e-1' }]);
  });

  it('eligibility: update kriteria', async () => {
    prisma.compEligibilityCriteria.findFirst.mockResolvedValue({ id: 'e-1', tenantId: TENANT });
    prisma.compEligibilityCriteria.update.mockResolvedValue({ id: 'e-1' });
    const res = await service.updateEligibilityCriteria(TENANT, 'e-1', { isActive: false } as any);
    expect(res).toEqual({ id: 'e-1' });
  });

  it('eligibility: delete (soft) kriteria', async () => {
    prisma.compEligibilityCriteria.findFirst.mockResolvedValue({ id: 'e-1', tenantId: TENANT });
    prisma.compEligibilityCriteria.update.mockResolvedValue({ id: 'e-1', isActive: false });
    const res = await service.deleteEligibilityCriteria(TENANT, 'e-1');
    expect(res).toEqual({ id: 'e-1', isActive: false });
  });

  // ==================== TALPARITY: BONUS TESTS ====================

  it('bonus: buat bonus PENDING', async () => {
    prisma.employee.findFirst.mockResolvedValue({ id: 'emp-1' });
    prisma.compBonus.create.mockResolvedValue({ id: 'b-1' });
    const res = await service.createBonus(TENANT, {
      employeeId: 'emp-1',
      bonusType: 'PERFORMANCE',
      amount: 5000000,
      reason: 'Bonus tahunan',
    } as any);
    expect(res).toEqual({ id: 'b-1' });
  });

  it('bonus: tolak bila employee tidak ditemukan', async () => {
    prisma.employee.findFirst.mockResolvedValue(null);
    await expect(
      service.createBonus(TENANT, { employeeId: 'missing', amount: 100 } as any),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('bonus: list bonuses dengan filter', async () => {
    prisma.compBonus.findMany.mockResolvedValue([{ id: 'b-1' }]);
    const res = await service.listBonuses(TENANT, { employeeId: 'emp-1', status: 'PENDING' });
    expect(res).toEqual([{ id: 'b-1' }]);
  });

  it('bonus: approve bonus', async () => {
    prisma.compBonus.findFirst.mockResolvedValue({ id: 'b-1', tenantId: TENANT, status: 'PENDING' });
    prisma.compBonus.update.mockResolvedValue({ id: 'b-1', status: 'APPROVED' });
    const res = await service.approveBonus(TENANT, 'b-1', USER);
    expect(res).toEqual({ id: 'b-1', status: 'APPROVED' });
  });

  it('bonus: approve non-PENDING DITOLAK', async () => {
    prisma.compBonus.findFirst.mockResolvedValue({ id: 'b-1', tenantId: TENANT, status: 'APPROVED' });
    await expect(service.approveBonus(TENANT, 'b-1', USER)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('bonus: bayarkan bonus APPROVED', async () => {
    prisma.compBonus.findFirst.mockResolvedValue({ id: 'b-1', tenantId: TENANT, status: 'APPROVED' });
    prisma.compBonus.update.mockResolvedValue({ id: 'b-1', status: 'PAID' });
    const res = await service.payBonus(TENANT, 'b-1', USER);
    expect(res).toEqual({ id: 'b-1', status: 'PAID' });
  });

  it('bonus: tolak bonus PENDING', async () => {
    prisma.compBonus.findFirst.mockResolvedValue({ id: 'b-1', tenantId: TENANT, status: 'PENDING' });
    prisma.compBonus.update.mockResolvedValue({ id: 'b-1', status: 'REJECTED' });
    const res = await service.rejectBonus(TENANT, 'b-1', USER);
    expect(res).toEqual({ id: 'b-1', status: 'REJECTED' });
  });

  // ==================== TALPARITY: CHANGE LOG TESTS ====================

  it('changelog: list change logs dengan pagination', async () => {
    prisma.compChangeLog.findMany.mockResolvedValue([{ id: 'cl-1' }]);
    prisma.compChangeLog.count.mockResolvedValue(1);
    const res = await service.listChangeLogs(TENANT, { page: 1, limit: 10 } as any);
    expect(res).toEqual({ items: [{ id: 'cl-1' }], total: 1, page: 1, limit: 10 });
  });

  it('changelog: list dengan filter employee + action', async () => {
    prisma.compChangeLog.findMany.mockResolvedValue([]);
    prisma.compChangeLog.count.mockResolvedValue(0);
    await service.listChangeLogs(TENANT, { employeeId: 'emp-1', action: 'CREATE' } as any);
    expect(prisma.compChangeLog.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { tenantId: TENANT, employeeId: 'emp-1', action: 'CREATE' },
      }),
    );
  });
});
