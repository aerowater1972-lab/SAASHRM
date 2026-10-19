import { Test, TestingModule } from '@nestjs/testing';
import { LoanService } from './loan.service';
import { PrismaService } from '@common/prisma/prisma.service';
import { WorkflowEngineService } from '@modules/shared/workflow/workflow-engine.service';
import { EventBusService } from '@modules/shared/events/event-bus.service';

const mockPrisma = {
  loan: { findMany: jest.fn() },
};

describe('LoanService.getReport + exportReportCsv', () => {
  let service: LoanService;

  const loanRow = (over: Record<string, any> = {}) => ({
    id: 'loan-1',
    employeeId: 'emp-1',
    amount: 6_000_000,
    installmentCount: 6,
    installmentAmount: 1_000_000,
    purpose: 'Biaya sekolah',
    status: 'APPROVED',
    remainingBalance: 5_000_000,
    startDeductionFrom: 'Januari 2026',
    approvedAt: new Date('2026-01-10T00:00:00.000Z'),
    createdAt: new Date('2026-01-05T00:00:00.000Z'),
    employee: { id: 'emp-1', employeeId: 'EMP-1', fullName: 'Budi Santoso' },
    installments: [
      { status: 'PAID', periodName: 'Januari 2026', amount: 1_000_000 },
      { status: 'PENDING', periodName: 'Februari 2026', amount: 1_000_000 },
    ],
    ...over,
  });

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        LoanService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: WorkflowEngineService, useValue: {} },
        { provide: EventBusService, useValue: {} },
      ],
    }).compile();
    service = module.get<LoanService>(LoanService);
    jest.clearAllMocks();
    mockPrisma.loan.findMany.mockResolvedValue([loanRow()]);
  });

  it('agregat totals + progres cicilan per pinjaman', async () => {
    const report = await service.getReport('t1');

    expect(report.totals.activeCount).toBe(1);
    expect(report.totals.totalOutstanding).toBe(5_000_000);
    expect(report.totals.pendingInstallments).toBe(5);
    expect(report.loans[0].paidInstallments).toBe(1);
    expect(report.loans[0].nextInstallmentPeriod).toBe('Februari 2026');
    expect(report.loans[0].employeeName).toBe('Budi Santoso');
  });

  it('CSV memuat header dan nilai pinjaman', async () => {
    const csv = await service.exportReportCsv('t1');

    const [header, row] = csv.split('\n');
    expect(header).toContain('Sisa Kewajiban');
    expect(row).toContain('EMP-1');
    expect(row).toContain('Biaya sekolah');
    expect(row).toContain('5000000');
    expect(row).toContain('Februari 2026');
  });
});
