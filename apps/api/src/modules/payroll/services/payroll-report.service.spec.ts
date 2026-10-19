import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import { PayrollReportService } from './payroll-report.service';
import { PrismaService } from '@common/prisma/prisma.service';

/**
 * Payroll Report — laporan & analisis payroll (gap vs Talenta).
 * Unit test memakai prisma mock: agregasi totals, breakdown komponen,
 * gaji per jabatan, ekspor CSV, dan NotFound untuk run yang tak dikenal.
 */
describe('PayrollReportService', () => {
  let service: PayrollReportService;

  const compDefs = [
    { id: 'c-allow', name: 'Tunjangan Makan', type: 'ALLOWANCE' },
    { id: 'c-bpjs', name: 'BPJS Kesehatan', type: 'BPJS_KES' },
    { id: 'c-pph21', name: 'PPh 21', type: 'PPH21' },
  ];

  const slip = (over: Record<string, any> = {}) => ({
    baseSalary: 10_000_000,
    grossPay: 11_000_000,
    totalDeductions: 1_500_000,
    netPay: 9_500_000,
    status: 'PUBLISHED',
    employee: {
      fullName: 'Budi',
      employments: [{ position: { name: 'Staff' } }],
    },
    items: [
      { componentId: 'c-allow', amount: 1_000_000 },
      { componentId: 'c-bpjs', amount: 400_000 },
      { componentId: 'c-pph21', amount: 1_100_000 },
    ],
    ...over,
  });

  const mockPrisma = {
    payrollRun: { findFirst: jest.fn(), findMany: jest.fn() },
    payslip: { findMany: jest.fn() },
    payrollItem: { findMany: jest.fn() },
    payrollComponent: { findMany: jest.fn() },
    expenseClaim: { aggregate: jest.fn() },
    overtimeRecord: { aggregate: jest.fn() },
    loan: { count: jest.fn(), aggregate: jest.fn() },
    loanInstallment: { count: jest.fn() },
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [PayrollReportService, { provide: PrismaService, useValue: mockPrisma }],
    }).compile();

    service = module.get<PayrollReportService>(PayrollReportService);
    jest.clearAllMocks();

    mockPrisma.payrollComponent.findMany.mockResolvedValue(compDefs);
    mockPrisma.payrollItem.findMany.mockResolvedValue([
      { componentId: 'c-allow' },
      { componentId: 'c-bpjs' },
      { componentId: 'c-pph21' },
    ]);
    mockPrisma.expenseClaim.aggregate.mockResolvedValue({
      _sum: { totalAmount: 5_000_000 },
      _count: { id: 3 },
    });
    mockPrisma.overtimeRecord.aggregate.mockResolvedValue({
      _sum: { payableMinutes: 600 },
      _count: { id: 5 },
    });
    mockPrisma.loan.count.mockResolvedValue(2);
    mockPrisma.loan.aggregate.mockResolvedValue({
      _sum: { remainingBalance: 4_000_000, amount: 10_000_000 },
    });
    mockPrisma.loanInstallment.count.mockResolvedValue(4);
  });

  describe('getOverview', () => {
    it('agregasi totals, komponen, posisi, dan tren dari 2 slips', async () => {
      mockPrisma.payrollRun.findFirst.mockResolvedValue({
        id: 'run-1',
        name: 'Payroll Jan 2026',
        status: 'LOCKED',
        period: { name: 'Januari 2026', startDate: null, endDate: null },
      });
      mockPrisma.payrollRun.findMany.mockResolvedValue([
        {
          id: 'run-1',
          name: 'Payroll Jan 2026',
          status: 'LOCKED',
          period: { name: 'Januari 2026' },
          payslips: [{ grossPay: 11_000_000, totalDeductions: 1_500_000, netPay: 9_500_000 }],
        },
      ]);
      mockPrisma.payslip.findMany.mockResolvedValue([
        slip(),
        slip({ employee: { fullName: 'Sari', employments: [{ position: { name: 'Manager' } }] } }),
      ]);

      const out = await service.getOverview('t1', {});

      expect(out.totals.headcount).toBe(2);
      expect(out.totals.grossTotal).toBe(22_000_000);
      expect(out.totals.deductionTotal).toBe(3_000_000);
      expect(out.totals.netTotal).toBe(19_000_000);
      expect(out.totals.bpjsTotal).toBe(800_000);
      expect(out.totals.pph21Total).toBe(2_200_000);

      const names = out.components.map((c: any) => c.name);
      expect(names).toContain('Tunjangan Makan');
      const bpjs = out.components.find((c: any) => c.name === 'BPJS Kesehatan');
      expect(bpjs?.isDeduction).toBe(true);

      const posByName = Object.fromEntries(out.positions.map((p: any) => [p.position, p]));
      expect(posByName['Staff'].headcount).toBe(1);
      expect(posByName['Manager'].avgGross).toBe(11_000_000);

      expect(out.trend).toHaveLength(1);
      expect(out.trend[0].net).toBe(9_500_000);

      expect(out.reimbursement.paidTotal).toBe(5_000_000);
      expect(out.overtime.payableHours).toBe(10);
      expect(out.loans.totalOutstanding).toBe(4_000_000);
    });

    it('karyawan tanpa jabatan aktif masuk grup "Tanpa Jabatan"', async () => {
      mockPrisma.payrollRun.findFirst.mockResolvedValue({
        id: 'run-1',
        name: 'R',
        status: 'DRAFT',
        period: { name: 'P' },
      });
      mockPrisma.payrollRun.findMany.mockResolvedValue([]);
      mockPrisma.payslip.findMany.mockResolvedValue([
        slip({ employee: { fullName: 'X', employments: [] } }),
      ]);

      const out = await service.getOverview('t1', { runId: 'run-1' });

      expect(out.positions).toHaveLength(1);
      expect(out.positions[0].position).toBe('Tanpa Jabatan');
    });

    it('lempar NotFound bila tenant tak punya run', async () => {
      mockPrisma.payrollRun.findFirst.mockResolvedValue(null);

      await expect(service.getOverview('t1', {})).rejects.toThrow(NotFoundException);
    });
  });

  describe('exportRunCsv', () => {
    it('header memuat identitas + total, baris memuat nilai komponen', async () => {
      mockPrisma.payrollRun.findFirst.mockResolvedValue({
        id: 'run-1',
        name: 'Payroll Jan 2026',
        period: { name: 'Januari 2026' },
      });
      mockPrisma.payslip.findMany.mockResolvedValue([
        slip({
          employee: {
            employeeId: 'EMP-1',
            fullName: 'Budi Santoso',
            employments: [
              { position: { name: 'Staff' }, department: { name: 'Operasional' } },
            ],
          },
        }),
      ]);

      const { csv, runName } = await service.exportRunCsv('t1', 'run-1');

      expect(runName).toBe('Payroll Jan 2026');
      const [header, row] = csv.split('\n');
      expect(header).toContain('Nama Karyawan');
      expect(header).toContain('Tunjangan Makan');
      expect(header).toContain('BPJS Kesehatan');
      expect(row).toContain('EMP-1');
      expect(row).toContain('Budi Santoso');
      expect(row).toContain('Operasional');
      expect(row).toContain('9500000');
    });

    it('lempar NotFound untuk runId tak dikenal', async () => {
      mockPrisma.payrollRun.findFirst.mockResolvedValue(null);

      await expect(service.exportRunCsv('t1', 'nope')).rejects.toThrow(NotFoundException);
    });
  });
});
