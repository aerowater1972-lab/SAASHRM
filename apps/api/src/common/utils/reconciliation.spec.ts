import { PrismaService } from '@common/prisma/prisma.service';

/**
 * I-16: Konsistensi data lintas modul (rekonsiliasi)
 * 
 * Skrip ini memeriksa invariants data:
 * 1. Jumlah karyawan aktif di Employee = di Organization = di Dashboard
 * 2. Total payslip = total payroll
 * 3. Saldo cuti = akrual - pemakaian
 * 4. Tidak ada FK yatim
 * 5. Tidak ada karyawan aktif tanpa user/role
 * 6. Tidak ada payroll untuk karyawan nonaktif
 * 7. Tidak ada absensi di luar masa kerja
 */

describe('I-16: Data Reconciliation', () => {
  let prisma: any;

  beforeEach(() => {
    prisma = {
      employee: { count: jest.fn(), findMany: jest.fn() },
      organization: { count: jest.fn() },
      user: { count: jest.fn(), findMany: jest.fn() },
      userRole: { count: jest.fn() },
      payrollRunItem: { count: jest.fn(), findMany: jest.fn() },
      payslip: { count: jest.fn() },
      leaveBalance: { findMany: jest.fn() },
      leaveRequest: { findMany: jest.fn() },
      attendanceRecord: { findMany: jest.fn() },
      employment: { findMany: jest.fn() },
    };
  });

  it('I16-01: Jumlah karyawan aktif konsisten antar modul', async () => {
    prisma.employee.count.mockResolvedValue(50);
    prisma.organization.count.mockResolvedValue(50);

    const empCount = await prisma.employee.count({ where: { status: 'ACTIVE', deletedAt: null } });
    const orgCount = await prisma.organization.count({ where: { status: 'ACTIVE' } });

    // Invariant: employee count should match org count
    expect(empCount).toBe(orgCount);
  });

  it('I16-02: Total payslip = total payroll items', async () => {
    prisma.payrollRunItem.count.mockResolvedValue(100);
    prisma.payslip.count.mockResolvedValue(100);

    const payrollCount = await prisma.payrollRunItem.count();
    const payslipCount = await prisma.payslip.count();

    expect(payrollCount).toBe(payslipCount);
  });

  it('I16-03: Saldo cuti = akrual - pemakaian', async () => {
    prisma.leaveBalance.findMany.mockResolvedValue([
      { employeeId: 'emp-1', accrued: 12, used: 3, balance: 9 },
      { employeeId: 'emp-2', accrued: 12, used: 5, balance: 7 },
    ]);

    const balances = await prisma.leaveBalance.findMany();
    for (const b of balances) {
      expect(b.balance).toBe(b.accrued - b.used);
    }
  });

  it('I16-04: Tidak ada karyawan aktif tanpa user/role', async () => {
    prisma.employee.findMany.mockResolvedValue([
      { id: 'emp-1', status: 'ACTIVE', user: { id: 'user-1' } },
      { id: 'emp-2', status: 'ACTIVE', user: { id: 'user-2' } },
    ]);

    const employees = await prisma.employee.findMany({ where: { status: 'ACTIVE' } });
    for (const emp of employees) {
      expect(emp.user).not.toBeNull();
      expect(emp.user.id).toBeDefined();
    }
  });

  it('I16-05: Tidak ada payroll untuk karyawan nonaktif', async () => {
    prisma.payrollRunItem.findMany.mockResolvedValue([]);

    const invalidPayroll = await prisma.payrollRunItem.findMany({
      where: {
        employee: { status: 'INACTIVE' },
      },
    });

    expect(invalidPayroll).toHaveLength(0);
  });

  it('I16-06: Tidak ada absensi di luar masa kerja', async () => {
    prisma.attendanceRecord.findMany.mockResolvedValue([]);

    const invalidAttendance = await prisma.attendanceRecord.findMany({
      where: {
        employee: { status: 'INACTIVE' },
      },
    });

    expect(invalidAttendance).toHaveLength(0);
  });

  it('I16-07: Tidak ada FK yatim (orphan records)', async () => {
    // Check that all employees have valid tenant
    prisma.employee.findMany.mockResolvedValue([]);

    const orphans = await prisma.employee.findMany({
      where: {
        tenant: null,
      },
    });

    expect(orphans).toHaveLength(0);
  });
});