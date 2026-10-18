import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException } from '@nestjs/common';
import { LeaveService } from './leave.service';
import { PrismaService } from '@common/prisma/prisma.service';
import { AuditService } from '@modules/system-administration/audit/audit.service';

/** Unit test LeaveService - memverifikasi BR-11 (PRD Attendance & Leave v1.2 Addendum): jenis cuti dengan isBalanceDeducting=false (Cuti Haid, Duka, Menikah, dst) TIDAK PERNAH memotong leave_balances, terlepas dari approval - beda dari Annual Leave yang tetap memotong saldo seperti biasa. */
describe('LeaveService', () => {
  let service: LeaveService;
  let prisma: any;
  let auditService: { ingest: jest.Mock };

  const EMPLOYEE_ID = 'emp-1';
  const TENANT_ID = 'tenant-1';

  beforeEach(async () => {
    prisma = {
      leaveType: { findUniqueOrThrow: jest.fn() },
      leaveBalance: { findUnique: jest.fn(), update: jest.fn() },
      leaveRequest: { create: jest.fn(), update: jest.fn() },
    };
    auditService = { ingest: jest.fn().mockResolvedValue({ queued: true, jobId: '1' }) };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        LeaveService,
        { provide: PrismaService, useValue: prisma },
        { provide: AuditService, useValue: auditService },
      ],
    }).compile();

    service = module.get(LeaveService);
  });

  it('menolak pengajuan Annual Leave (balance-deducting) bila saldo tidak cukup', async () => {
    prisma.leaveType.findUniqueOrThrow.mockResolvedValue({
      id: 'lt-annual',
      isBalanceDeducting: true,
    });
    prisma.leaveBalance.findUnique.mockResolvedValue({ balance: 2 });

    await expect(
      service.createRequest(TENANT_ID, EMPLOYEE_ID, {
        leaveTypeId: 'lt-annual',
        startDate: '2026-08-10',
        endDate: '2026-08-14', // 5 hari, saldo cuma 2
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('MENGIZINKAN pengajuan Cuti Haid meski TIDAK ADA saldo sama sekali (is_balance_deducting=false)', async () => {
    prisma.leaveType.findUniqueOrThrow.mockResolvedValue({
      id: 'lt-haid',
      isBalanceDeducting: false, // Cuti Haid - BR-11
    });
    // leaveBalance.findUnique SENGAJA tidak di-mock dipanggil - service
    // TIDAK BOLEH bahkan mengecek saldo untuk jenis non-deducting.
    prisma.leaveRequest.create.mockResolvedValue({ id: 'req-1' });

    const result = await service.createRequest(TENANT_ID, EMPLOYEE_ID, {
      leaveTypeId: 'lt-haid',
      startDate: '2026-08-10',
      endDate: '2026-08-10',
    });

    expect(result).toBeDefined();
    expect(prisma.leaveBalance.findUnique).not.toHaveBeenCalled();
  });

  it('TIDAK memotong leave_balances saat approval Cuti Duka (is_balance_deducting=false)', async () => {
    prisma.leaveRequest.update.mockResolvedValue({
      id: 'req-1',
      employeeId: EMPLOYEE_ID,
      leaveTypeId: 'lt-duka',
      startDate: new Date('2026-08-10'),
      endDate: new Date('2026-08-11'),
      leaveType: { isBalanceDeducting: false },
    });

    await service.approve('req-1', 'approver-1', TENANT_ID);

    expect(prisma.leaveBalance.update).not.toHaveBeenCalled();
  });

  it('MEMOTONG leave_balances saat approval Annual Leave (is_balance_deducting=true)', async () => {
    prisma.leaveRequest.update.mockResolvedValue({
      id: 'req-2',
      employeeId: EMPLOYEE_ID,
      leaveTypeId: 'lt-annual',
      startDate: new Date('2026-08-10'),
      endDate: new Date('2026-08-11'),
      leaveType: { isBalanceDeducting: true },
      hoursRequested: 16,
      shiftType: 'full',
    });

    await service.approve('req-2', 'approver-1', TENANT_ID);

    expect(prisma.leaveBalance.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { balance: { decrement: 16 } } }),
    );
  });

  it('createRequest dengan shiftType half -> hoursRequested=4', async () => {
    prisma.leaveType.findUniqueOrThrow.mockResolvedValue({
      id: 'lt-annual',
      isBalanceDeducting: true,
    });
    prisma.leaveBalance.findUnique.mockResolvedValue({ balance: 4 });
    prisma.leaveRequest.create.mockResolvedValue({ id: 'req-1' });

    const result = await service.createRequest(TENANT_ID, EMPLOYEE_ID, {
      leaveTypeId: 'lt-annual',
      startDate: '2026-08-10',
      endDate: '2026-08-10',
      shiftType: 'half',
    });

    expect(result.hoursRequested).toBe(4);
    expect(result.shiftType).toBe('half');
    expect(result.isHalfDay).toBe(true);
  });

  it('createRequest dengan hoursRequested=3 (hourly)', async () => {
    prisma.leaveType.findUniqueOrThrow.mockResolvedValue({
      id: 'lt-annual',
      isBalanceDeducting: true,
    });
    prisma.leaveBalance.findUnique.mockResolvedValue({ balance: 3 });
    prisma.leaveRequest.create.mockResolvedValue({ id: 'req-1' });

    const result = await service.createRequest(TENANT_ID, EMPLOYEE_ID, {
      leaveTypeId: 'lt-annual',
      startDate: '2026-08-10',
      endDate: '2026-08-10',
      hoursRequested: 3,
    });

    expect(result.hoursRequested).toBe(3);
    expect(result.shiftType).toBe('full');
    expect(result.isHalfDay).toBe(false);
  });

  it('approve dengan hoursRequested -> decrement balance dengan hoursRequested', async () => {
    prisma.leaveRequest.update.mockResolvedValue({
      id: 'req-1',
      employeeId: EMPLOYEE_ID,
      leaveTypeId: 'lt-annual',
      startDate: new Date('2026-08-10'),
      endDate: new Date('2026-08-10'),
      leaveType: { isBalanceDeducting: true },
      hoursRequested: 6,
      shiftType: 'full',
    });

    await service.approve('req-1', 'approver-1', TENANT_ID);

    expect(prisma.leaveBalance.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { balance: { decrement: 6 } } }),
    );
  });
});
