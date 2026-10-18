import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException } from '@nestjs/common';
import { LeaveService } from './leave.service';
import { PrismaService } from '@common/prisma/prisma.service';
import { EmployeeService } from '@modules/employee/services/employee.service';
import { WorkflowEngineService } from '@modules/shared/workflow/workflow-engine.service';
import { EventBusService } from '@modules/shared/events/event-bus.service';
import { PayrollAdjustmentService } from '@modules/payroll/services/payroll-adjustment.service';
import { MailService } from '@modules/integrations/services/mail.service';

describe('LeaveService - Addendum Serikat Pekerja (BR-01/BR-02)', () => {
  let service: LeaveService;

  const mockPrisma = {
    leaveType: { findFirst: jest.fn(), findMany: jest.fn() },
    leaveRequest: { findFirst: jest.fn(), findMany: jest.fn(), create: jest.fn(), update: jest.fn() },
    leaveBalance: { findUnique: jest.fn(), update: jest.fn(), create: jest.fn() },
    leaveApprovalRoute: { findUnique: jest.fn(), findMany: jest.fn(), create: jest.fn(), update: jest.fn(), count: jest.fn() },
    leaveApprovalLevel: { findFirst: jest.fn(), findMany: jest.fn(), create: jest.fn(), delete: jest.fn() },
    leaveTypeAssignment: { findMany: jest.fn().mockResolvedValue([]) },
    featureFlag: { findFirst: jest.fn() },
    user: { findUnique: jest.fn() },
    attendanceRecord: { upsert: jest.fn() },
    employee: { findMany: jest.fn() },
    tenant: { findMany: jest.fn() },
  };

  const mockEmployeeService = { findById: jest.fn() };
  const mockWorkflow = { transition: jest.fn() };
  const mockEventBus = { publish: jest.fn() };

  const unionLeaveType = {
    id: 'lt-union',
    tenantId: 'nusantara',
    name: 'Izin Kegiatan Serikat',
    code: 'IKS',
    isActive: true,
    isBalanceDeducting: false,
    isUnionActivity: true,
    sameDayApproval: false,
  };

  const baseDto = {
    leaveTypeId: 'lt-union',
    startDate: '2026-08-10',
    endDate: '2026-08-10',
    reason: 'Kongres serikat',
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        LeaveService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: EmployeeService, useValue: mockEmployeeService },
        { provide: WorkflowEngineService, useValue: mockWorkflow },
        { provide: EventBusService, useValue: mockEventBus },
      ],
    }).compile();

    service = module.get<LeaveService>(LeaveService);
  });

  afterEach(() => jest.clearAllMocks());

  it('BR-02: rejects union leave when labor_union feature flag is OFF', async () => {
    mockPrisma.leaveType.findFirst.mockResolvedValue(unionLeaveType);
    mockPrisma.featureFlag.findFirst.mockResolvedValue(null);

    await expect(
      service.createLeaveRequest('nusantara', 'emp-1', baseDto as any),
    ).rejects.toThrow(BadRequestException);
    await expect(
      service.createLeaveRequest('nusantara', 'emp-1', baseDto as any),
    ).rejects.toThrow(/labor_union/);
    expect(mockPrisma.leaveRequest.create).not.toHaveBeenCalled();
  });

  it('BR-01: rejects union leave when employee is not an OFFICER', async () => {
    mockPrisma.leaveType.findFirst.mockResolvedValue(unionLeaveType);
    mockPrisma.featureFlag.findFirst.mockResolvedValue({ enabled: true });
    mockEmployeeService.findById.mockResolvedValue({ id: 'emp-1', unionStatus: 'MEMBER' });

    await expect(
      service.createLeaveRequest('nusantara', 'emp-1', baseDto as any),
    ).rejects.toThrow(/officer/i);
    expect(mockPrisma.leaveRequest.create).not.toHaveBeenCalled();
  });

  it('BR-01: rejects union leave when employee unionStatus is NONE', async () => {
    mockPrisma.leaveType.findFirst.mockResolvedValue(unionLeaveType);
    mockPrisma.featureFlag.findFirst.mockResolvedValue({ enabled: true });
    mockEmployeeService.findById.mockResolvedValue({ id: 'emp-1', unionStatus: 'NONE' });

    await expect(
      service.createLeaveRequest('nusantara', 'emp-1', baseDto as any),
    ).rejects.toThrow(BadRequestException);
    expect(mockPrisma.leaveRequest.create).not.toHaveBeenCalled();
  });

  it('BR-01: allows union leave when flag ON and employee is OFFICER (non-deducting, no balance touched)', async () => {
    mockPrisma.leaveType.findFirst.mockResolvedValue(unionLeaveType);
    mockPrisma.featureFlag.findFirst.mockResolvedValue({ enabled: true });
    mockEmployeeService.findById.mockResolvedValue({ id: 'emp-1', unionStatus: 'OFFICER' });
    mockPrisma.leaveRequest.findFirst.mockResolvedValue(null);
    mockPrisma.leaveRequest.create.mockResolvedValue({ id: 'req-1', leaveTypeId: 'lt-union' });

    const result = await service.createLeaveRequest('nusantara', 'emp-1', baseDto as any);

    expect(result).toEqual(expect.objectContaining({ id: 'req-1' }));
    expect(mockPrisma.leaveRequest.create).toHaveBeenCalled();
    expect(mockPrisma.leaveBalance.findUnique).not.toHaveBeenCalled();
  });

  it('does not apply union checks to non-union leave types', async () => {
    const normalLeave = { ...unionLeaveType, id: 'lt-annual', code: 'CT', isUnionActivity: false, isBalanceDeducting: true };
    mockPrisma.leaveType.findFirst.mockResolvedValue(normalLeave);
    mockPrisma.leaveBalance.findUnique.mockResolvedValue({ totalEntitled: 12, carryForward: 0, totalUsed: 0, totalPending: 0 });
    mockPrisma.leaveRequest.findFirst.mockResolvedValue(null);
    mockPrisma.leaveRequest.create.mockResolvedValue({ id: 'req-2' });

    await service.createLeaveRequest('nusantara', 'emp-1', { ...baseDto, leaveTypeId: 'lt-annual' } as any);

    expect(mockPrisma.featureFlag.findFirst).not.toHaveBeenCalled();
    expect(mockEmployeeService.findById).not.toHaveBeenCalled();
  });

  describe('totalDays integrity (P0 audit)', () => {
    // 2026-08-10 (Sen) .. 2026-08-14 (Jum) = 5 hari kerja.
    const annualType = {
      id: 'lt-annual',
      code: 'AL',
      isActive: true,
      isBalanceDeducting: true,
      isUnionActivity: false,
    };
    const range5 = { startDate: '2026-08-10', endDate: '2026-08-14' };

    beforeEach(() => {
      mockPrisma.leaveType.findFirst.mockResolvedValue(annualType);
      mockPrisma.leaveBalance.findUnique.mockResolvedValue({
        totalEntitled: 30, carryForward: 0, totalUsed: 0, totalPending: 0,
      });
      mockPrisma.leaveRequest.findFirst.mockResolvedValue(null);
      mockPrisma.leaveRequest.create.mockResolvedValue({ id: 'req-td' });
    });

    it('menolak totalDays lebih kecil dari hari kerja rentang (bypass saldo)', async () => {
      await expect(
        service.createLeaveRequest('t1', 'emp-1', {
          leaveTypeId: 'lt-annual', ...range5, reason: 'libur', totalDays: 1,
        } as any),
      ).rejects.toThrow(/tidak sesuai hari kerja/i);
      expect(mockPrisma.leaveRequest.create).not.toHaveBeenCalled();
    });

    it('menolak totalDays lebih besar dari hari kerja rentang', async () => {
      await expect(
        service.createLeaveRequest('t1', 'emp-1', {
          leaveTypeId: 'lt-annual', ...range5, reason: 'libur', totalDays: 10,
        } as any),
      ).rejects.toThrow(/tidak sesuai hari kerja/i);
      expect(mockPrisma.leaveRequest.create).not.toHaveBeenCalled();
    });

    it('menerima totalDays yang sama persis dengan hari kerja rentang', async () => {
      const r = await service.createLeaveRequest('t1', 'emp-1', {
        leaveTypeId: 'lt-annual', ...range5, reason: 'libur', totalDays: 5,
      } as any);
      expect(r.id).toBe('req-td');
      expect(mockPrisma.leaveRequest.create).toHaveBeenCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ totalDays: 5 }) }),
      );
    });

    it('menghitung sendiri bila klien tidak mengirim totalDays', async () => {
      await service.createLeaveRequest('t1', 'emp-1', {
        leaveTypeId: 'lt-annual', ...range5, reason: 'libur',
      } as any);
      expect(mockPrisma.leaveRequest.create).toHaveBeenCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ totalDays: 5 }) }),
      );
    });

    it('mengizinkan 0.5 hari pada rentang satu hari', async () => {
      const r = await service.createLeaveRequest('t1', 'emp-1', {
        leaveTypeId: 'lt-annual', startDate: '2026-08-10', endDate: '2026-08-10',
        reason: 'izin setengah hari', totalDays: 0.5,
      } as any);
      expect(r.id).toBe('req-td');
      expect(mockPrisma.leaveRequest.create).toHaveBeenCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ totalDays: 0.5 }) }),
      );
    });

    it('menolak 0.5 hari pada rentang multi-hari', async () => {
      await expect(
        service.createLeaveRequest('t1', 'emp-1', {
          leaveTypeId: 'lt-annual', ...range5, reason: 'libur', totalDays: 0.5,
        } as any),
      ).rejects.toThrow(/tidak sesuai hari kerja/i);
      expect(mockPrisma.leaveRequest.create).not.toHaveBeenCalled();
    });
  });

  describe('saveLeaveDocument (P0-b upload lampiran)', () => {
    it('menolak bila file tidak ada', async () => {
      await expect(service.saveLeaveDocument(undefined)).rejects.toThrow(/tidak ditemukan/i);
    });

    it('menolak mimetype di luar PDF/JPG/PNG/WEBP', async () => {
      const file = { originalname: 'x.html', mimetype: 'text/html', size: 10, buffer: Buffer.from('<b>') } as any;
      await expect(service.saveLeaveDocument(file)).rejects.toThrow(/PDF, JPG, PNG, atau WEBP/i);
    });

    it('menolak file > 5MB', async () => {
      const file = {
        originalname: 'big.pdf', mimetype: 'application/pdf',
        size: 6 * 1024 * 1024, buffer: Buffer.alloc(10),
      } as any;
      await expect(service.saveLeaveDocument(file)).rejects.toThrow(/maksimal 5MB/i);
    });

    it('mengembalikan data URL base64 untuk PDF yang valid', async () => {
      const file = {
        originalname: 'surat-dokter.pdf', mimetype: 'application/pdf',
        size: 128, buffer: Buffer.from('%PDF-1.4 test'),
      } as any;
      const r = await service.saveLeaveDocument(file);
      expect(r.documentUrl).toMatch(/^data:application\/pdf;base64,/);
      expect(r.fileName).toBe('surat-dokter.pdf');
      expect(r.documentUrl).toContain(file.buffer.toString('base64'));
    });
  });

  describe('getLongLeaveStatus (UU 13/2003 Art 79)', () => {
    it('eligible bila masa kerja >= 6 tahun, sisa = 60 - terpakai', async () => {
      mockEmployeeService.findById.mockResolvedValue({ id: 'emp-1', startDate: new Date('2016-02-01') });
      mockPrisma.leaveType.findFirst.mockResolvedValue({ id: 'lt-long' });
      mockPrisma.leaveRequest.findMany.mockResolvedValue([{ totalDays: 30 }]);

      const r = await service.getLongLeaveStatus('nusantara', 'emp-1');

      expect(r.eligible).toBe(true);
      expect(r).toEqual(expect.objectContaining({ yearsOfService: expect.any(Number), entitledDays: 60, usedDays: 30, remainingDays: 30 }));
      expect(r.yearsOfService).toBeGreaterThanOrEqual(6);
    });

    it('tidak eligible bila < 6 tahun', async () => {
      mockEmployeeService.findById.mockResolvedValue({ id: 'emp-2', startDate: new Date('2024-01-15') });

      const r = await service.getLongLeaveStatus('nusantara', 'emp-2');

      expect(r.eligible).toBe(false);
      expect((r as any).reason).toBe('UNDER_6_YEARS');
      expect(mockPrisma.leaveType.findFirst).not.toHaveBeenCalled();
    });

    it('eligible tapi beri tahu bila jenis LONG belum dikonfigurasi', async () => {
      mockEmployeeService.findById.mockResolvedValue({ id: 'emp-1', startDate: new Date('2016-02-01') });
      mockPrisma.leaveType.findFirst.mockResolvedValue(null);

      const r = await service.getLongLeaveStatus('nusantara', 'emp-1');

      expect(r.eligible).toBe(true);
      expect((r as any).reason).toBe('TYPE_NOT_CONFIGURED');
    });
  });

  describe('getSickPayStatus (UU 13/2003 Art 93)', () => {
    const d = (s: string) => new Date(s + 'T00:00:00Z');
    it.each([[0, 100], [3, 100], [4, 75], [7, 75], [8, 50], [11, 50], [12, 25], [20, 25]])(
      'bulan %i -> %i persen', (m, p) => {
        expect(service.sickPayPercentForMonth(m)).toBe(p);
      },
    );
    it('rentang tanpa riwayat: bracket 100% dari bulan 0', async () => {
      mockPrisma.leaveType.findMany.mockResolvedValue([{ id: 'lt-sick' }]);
      mockPrisma.leaveRequest.findMany.mockResolvedValue([]);
      const r = await service.getSickPayStatus('t1', 'emp-1', d('2026-09-01'), d('2026-09-30'));
      expect(r.priorSickDays).toBe(0);
      expect(r.rangeSickDays).toBe(0);
      expect(r.brackets).toEqual([{ fromMonth: 0, toMonth: 0, percent: 100 }]);
    });
    it('riwayat 150 hari + 30 hari berjalan -> tetap 75% (bln 6-7)', async () => {
      mockPrisma.leaveType.findMany.mockResolvedValue([{ id: 'lt-sick' }]);
      mockPrisma.leaveRequest.findMany.mockResolvedValue([
        { startDate: d('2026-01-01'), endDate: d('2026-05-30') },
        { startDate: d('2026-09-01'), endDate: d('2026-09-30') },
      ]);
      const r = await service.getSickPayStatus('t1', 'emp-1', d('2026-09-01'), d('2026-09-30'));
      expect(r.priorSickDays).toBe(150);
      expect(r.rangeSickDays).toBe(30);
      expect(r.brackets).toEqual([{ fromMonth: 5, toMonth: 6, percent: 75 }]);
    });
    it('melewati ambang 8 bulan -> menyentuh 50%', async () => {
      mockPrisma.leaveType.findMany.mockResolvedValue([{ id: 'lt-sick' }]);
      mockPrisma.leaveRequest.findMany.mockResolvedValue([
        { startDate: d('2026-01-01'), endDate: d('2026-07-29') },
        { startDate: d('2026-09-01'), endDate: d('2026-09-30') },
      ]);
      const r = await service.getSickPayStatus('t1', 'emp-1', d('2026-09-01'), d('2026-09-30'));
      expect(r.priorSickDays).toBe(210);
      expect(r.brackets).toEqual([
        { fromMonth: 7, toMonth: 7, percent: 75 },
        { fromMonth: 8, toMonth: 8, percent: 50 },
      ]);
    });
    it('tanpa jenis SL/CS -> TYPE_NOT_CONFIGURED', async () => {
      mockPrisma.leaveType.findMany.mockResolvedValue([]);
      const r = await service.getSickPayStatus('t1', 'emp-1', d('2026-09-01'), d('2026-09-30'));
      expect(r.reason).toBe('TYPE_NOT_CONFIGURED');
    });
  });

  describe('document and gender enforcement', () => {
    const docType = { id: 'lt-ckg', isBalanceDeducting: false, requiresDocument: true, genderRestriction: 'FEMALE' };
    const dto = { leaveTypeId: 'lt-ckg', startDate: '2026-08-10', endDate: '2026-08-10', reason: 'CKG' };
    it('menolak tanpa documentUrl bila requiresDocument', async () => {
      mockPrisma.leaveType.findFirst.mockResolvedValue(docType);
      await expect(service.createLeaveRequest('t1', 'emp-1', dto)).rejects.toThrow(/dokumen/i);
      expect(mockPrisma.leaveRequest.create).not.toHaveBeenCalled();
    });
    it('menolak gender tak sesuai (MATL/CKG untuk FEMALE)', async () => {
      mockPrisma.leaveType.findFirst.mockResolvedValue(docType);
      mockEmployeeService.findById.mockResolvedValue({ id: 'emp-1', unionStatus: 'NONE', gender: 'MALE' });
      await expect(
        service.createLeaveRequest('t1', 'emp-1', { ...dto, documentUrl: 'http://x/doc.pdf' }),
      ).rejects.toThrow(/gender/i);
    });
    it('lolos bila dokumen ada dan gender sesuai', async () => {
      mockPrisma.leaveType.findFirst.mockResolvedValue(docType);
      mockEmployeeService.findById.mockResolvedValue({ id: 'emp-1', unionStatus: 'NONE', gender: 'FEMALE' });
      mockPrisma.leaveRequest.findFirst.mockResolvedValue(null);
      mockPrisma.leaveRequest.create.mockResolvedValue({ id: 'req-doc' });
      const r = await service.createLeaveRequest('t1', 'emp-1', { ...dto, documentUrl: 'http://x/doc.pdf' });
      expect(r.id).toBe('req-doc');
    });
    it('approve jenis non-deducting TIDAK menyentuh saldo (BR-11)', async () => {
      const req = {
        id: 'req-ck', employeeId: 'emp-1', leaveTypeId: 'lt-ckg',
        startDate: new Date('2026-08-10'), endDate: new Date('2026-08-10'),
        totalDays: 1, reason: 'x', isUrgent: false, escalated: false, status: 'PENDING',
        leaveType: { isBalanceDeducting: false },
      };
      mockPrisma.leaveRequest.findFirst.mockResolvedValue(req);
      mockPrisma.leaveBalance.findUnique.mockResolvedValue({ id: 'bal-1', totalUsed: 0, totalPending: 0 });
      mockWorkflow.transition.mockReturnValue({ to: 'APPROVED' });
      mockPrisma.leaveRequest.update.mockResolvedValue({ ...req, status: 'APPROVED' });
      mockPrisma.attendanceRecord.upsert.mockResolvedValue({});
      await service.approveRequest('t1', 'req-ck', 'mgr-1');
      expect(mockPrisma.leaveBalance.update).not.toHaveBeenCalled();
    });
  });

  describe('approveRequest segregation of duties', () => {
    const req = {
      id: 'req-1', employeeId: 'emp-1', leaveTypeId: 'lt-annual',
      startDate: new Date('2026-10-05'), endDate: new Date('2026-10-06'),
      totalDays: 2, reason: 'x', isUrgent: false, escalated: false, status: 'PENDING',
      leaveType: { isBalanceDeducting: true },
    };
    beforeEach(() => {
      mockPrisma.leaveRequest.findFirst.mockResolvedValue(req);
      mockPrisma.leaveBalance.findUnique.mockResolvedValue({ id: 'bal-1' });
      mockPrisma.leaveApprovalRoute.count.mockResolvedValue(0); // approval tunggal (tanpa rute berjenjang)
      mockWorkflow.transition.mockReturnValue({ to: 'APPROVED' });
      mockPrisma.leaveRequest.update.mockImplementation(({ data }) => Promise.resolve({ ...req, ...data }));
      mockPrisma.attendanceRecord.upsert.mockResolvedValue({});
    });
    it('menolak bila pengaju menyetujui sendiri', async () => {
      mockPrisma.user.findUnique.mockResolvedValue({ employeeId: 'emp-1' });
      await expect(service.approveRequest('t1', 'req-1', 'user-1')).rejects.toThrow('sendiri');
      expect(mockPrisma.leaveRequest.update).not.toHaveBeenCalled();
    });
    it('mengizinkan approver berbeda dan memindahkan saldo', async () => {
      mockPrisma.user.findUnique.mockResolvedValue({ employeeId: 'mgr-1' });
      const res = await service.approveRequest('t1', 'req-1', 'user-2');
      expect(res.status).toBe('APPROVED');
      expect(mockPrisma.leaveBalance.update).toHaveBeenCalled();
    });
  });

  describe('accrueAnnualEntitlement', () => {
    const asOf = new Date('2026-09-15T00:00:00Z');
    beforeEach(() => {
      mockPrisma.leaveType.findFirst.mockResolvedValue({ id: 'lt-al' });
    });
    it('memberi 12 hari pada yang >= 12 bulan dan belum punya saldo', async () => {
      mockPrisma.employee.findMany.mockResolvedValue([
        { id: 'emp-old', startDate: new Date('2020-01-10') },
      ]);
      mockPrisma.leaveBalance.findUnique.mockResolvedValue(null);
      mockPrisma.leaveBalance.create.mockResolvedValue({ id: 'bal-1' });
      const r = await service.accrueAnnualEntitlement('t1', asOf);
      expect(r).toEqual({ granted: 1, skipped: 0 });
      expect(mockPrisma.leaveBalance.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ totalEntitled: 12, year: 2026 }),
        }),
      );
    });
    it('melewatkan yang < 12 bulan dan yang sudah punya saldo', async () => {
      mockPrisma.employee.findMany.mockResolvedValue([
        { id: 'emp-new', startDate: new Date('2026-03-01') },
        { id: 'emp-has', startDate: new Date('2020-01-10') },
      ]);
      mockPrisma.leaveBalance.findUnique.mockImplementation(({ where }) =>
        where.employeeId_leaveTypeId_year.employeeId === 'emp-has'
          ? Promise.resolve({ id: 'bal-x' })
          : Promise.resolve(null),
      );
      const r = await service.accrueAnnualEntitlement('t1', asOf);
      expect(r).toEqual({ granted: 0, skipped: 2 });
      expect(mockPrisma.leaveBalance.create).not.toHaveBeenCalled();
    });
    it('tidak melakukan apa-apa tanpa jenis AL', async () => {
      mockPrisma.leaveType.findFirst.mockResolvedValue(null);
      const r = await service.accrueAnnualEntitlement('t1', asOf);
      expect(r).toEqual({ granted: 0, skipped: 0 });
      expect(mockPrisma.employee.findMany).not.toHaveBeenCalled();
    });
  });

  describe('accrueAnnualEntitlement', () => {
    const asOf = new Date('2026-09-15T00:00:00Z');
    beforeEach(() => {
      mockPrisma.leaveType.findFirst.mockResolvedValue({ id: 'lt-al' });
    });
    it('memberi 12 hari pada yang >= 12 bulan dan belum punya saldo', async () => {
      mockPrisma.employee.findMany.mockResolvedValue([
        { id: 'emp-old', startDate: new Date('2020-01-10') },
      ]);
      mockPrisma.leaveBalance.findUnique.mockResolvedValue(null);
      mockPrisma.leaveBalance.create.mockResolvedValue({ id: 'bal-1' });
      const r = await service.accrueAnnualEntitlement('t1', asOf);
      expect(r).toEqual({ granted: 1, skipped: 0 });
      expect(mockPrisma.leaveBalance.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ totalEntitled: 12, year: 2026 }),
        }),
      );
    });
    it('melewatkan yang < 12 bulan dan yang sudah punya saldo', async () => {
      mockPrisma.employee.findMany.mockResolvedValue([
        { id: 'emp-new', startDate: new Date('2026-03-01') },
        { id: 'emp-has', startDate: new Date('2020-01-10') },
      ]);
      mockPrisma.leaveBalance.findUnique.mockImplementation(({ where }) =>
        where.employeeId_leaveTypeId_year.employeeId === 'emp-has'
          ? Promise.resolve({ id: 'bal-x' })
          : Promise.resolve(null),
      );
      const r = await service.accrueAnnualEntitlement('t1', asOf);
      expect(r).toEqual({ granted: 0, skipped: 2 });
      expect(mockPrisma.leaveBalance.create).not.toHaveBeenCalled();
    });
    it('tidak melakukan apa-apa tanpa jenis AL', async () => {
      mockPrisma.leaveType.findFirst.mockResolvedValue(null);
      const r = await service.accrueAnnualEntitlement('t1', asOf);
      expect(r).toEqual({ granted: 0, skipped: 0 });
      expect(mockPrisma.employee.findMany).not.toHaveBeenCalled();
    });
    it('mencari jenis cuti tahunan AL maupun CT (multi-tenant)', async () => {
      mockPrisma.employee.findMany.mockResolvedValue([]);
      await service.accrueAnnualEntitlement('t1', asOf);
      expect(mockPrisma.leaveType.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({ where: expect.objectContaining({ code: { in: ['AL', 'CT'] } }) }),
      );
    });
  });

  describe('findOneRequestScoped (ESS privacy)', () => {
    it('pemilik boleh buka detailnya', async () => {
      mockPrisma.leaveRequest.findFirst.mockResolvedValue({
        id: 'req-1', employeeId: 'emp-1', leaveType: {},
      });
      const r = await service.findOneRequestScoped('t1', 'req-1', 'emp-1');
      expect(r.id).toBe('req-1');
    });
    it('orang lain -> Forbidden', async () => {
      mockPrisma.leaveRequest.findFirst.mockResolvedValue({
        id: 'req-1', employeeId: 'emp-1', leaveType: {},
      });
      await expect(service.findOneRequestScoped('t1', 'req-1', 'emp-9')).rejects.toThrow('milik Anda');
    });
  });
});

describe('LeaveService - potongan upah sakit otomatis (UU Art 93)', () => {
  let service: LeaveService;

  const mockPrisma = {
    leaveType: { findFirst: jest.fn(), findMany: jest.fn() },
    leaveRequest: { findMany: jest.fn() },
    payrollComponent: { findMany: jest.fn().mockResolvedValue([]) },
  };
  const mockEmployeeService = {
    findById: jest.fn().mockResolvedValue({
      id: 'emp-1', employments: [{ grade: { level: 8 } }],
    }),
  };
  const mockAdjustments = { create: jest.fn().mockResolvedValue({}) };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        LeaveService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: EmployeeService, useValue: mockEmployeeService },
        { provide: WorkflowEngineService, useValue: {} },
        { provide: EventBusService, useValue: {} },
        { provide: PayrollAdjustmentService, useValue: mockAdjustments },
      ],
    }).compile();

    service = module.get<LeaveService>(LeaveService);
    // jenis SL ada; belum ada riwayat sakit -> bracket 100% untuk request pendek
    mockPrisma.leaveType.findMany.mockResolvedValue([{ id: 'lt-sl', code: 'SL' }]);
    mockPrisma.leaveRequest.findMany.mockResolvedValue([]);
  });

  afterEach(() => jest.clearAllMocks());

  it('tanpa potongan bila masih bracket 100% (sakit pendek)', async () => {
    const res = await service.postSickPayDeduction('t1', {
      id: 'req-1', employeeId: 'emp-1',
      startDate: new Date('2026-09-01'), endDate: new Date('2026-09-03'),
      leaveType: { code: 'SL' },
    });
    expect(res).toEqual({ days: 3, unpaidAmount: 0, posted: false });
    expect(mockAdjustments.create).not.toHaveBeenCalled();
  });

  it('memposting DEDUCTION untuk hari di bracket 75% (150 hari sakit sblmnya)', async () => {
    mockPrisma.leaveRequest.findMany.mockResolvedValue([
      { startDate: new Date('2026-01-01'), endDate: new Date('2026-05-30') }, // 150 hari
    ]);
    const res: any = await service.postSickPayDeduction('t1', {
      id: 'req-2', employeeId: 'emp-1',
      startDate: new Date('2026-09-01'), endDate: new Date('2026-09-02'),
      leaveType: { code: 'SL' },
    });
    // 150 hari sblmnya -> bulan ke-5 (indeks 5) = 75% -> unpaid 25% x 2 hari
    const daily = 8000000 / 30;
    expect(res.unpaidAmount).toBe(Math.round(daily * 0.25 * 2));
    expect(res.posted).toBe(true);
    expect(mockAdjustments.create).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'DEDUCTION', sourceEvent: 'SICK_PAY_UNPAID', referenceId: 'req-2' }),
    );
  });

  it('melewatkan jenis non-sakit', async () => {
    const res = await service.postSickPayDeduction('t1', {
      id: 'req-3', employeeId: 'emp-1',
      startDate: new Date('2026-09-01'), endDate: new Date('2026-09-03'),
      leaveType: { code: 'AL' },
    });
    expect(res).toBeNull();
  });

  it('kode CS (tenant demo) memicu skema yang sama dengan SL', async () => {
    const res: any = await service.postSickPayDeduction('t1', {
      id: 'req-4', employeeId: 'emp-1',
      startDate: new Date('2026-09-01'), endDate: new Date('2026-09-02'),
      leaveType: { code: 'CS' },
    });
    expect(res).toEqual({ days: 2, unpaidAmount: 0, posted: false });
  });
});

describe('LeaveService - P1 (entitlement config, carry-forward expiry, adjust balance)', () => {
  let service: LeaveService;

  const mockPrisma = {
    leaveType: { findFirst: jest.fn(), findMany: jest.fn() },
    leaveRequest: { findFirst: jest.fn(), findMany: jest.fn(), create: jest.fn(), update: jest.fn() },
    leaveBalance: { findUnique: jest.fn(), update: jest.fn(), create: jest.fn(), findMany: jest.fn() },
    leaveApprovalLevel: { findFirst: jest.fn(), findMany: jest.fn(), create: jest.fn(), delete: jest.fn() },
    leaveApprovalRoute: { findUnique: jest.fn(), findMany: jest.fn(), create: jest.fn(), update: jest.fn(), count: jest.fn() },
    leaveTypeAssignment: { findMany: jest.fn().mockResolvedValue([]) },
    featureFlag: { findFirst: jest.fn() },
    user: { findUnique: jest.fn() },
    attendanceRecord: { upsert: jest.fn() },
    employee: { findMany: jest.fn() },
    tenant: { findMany: jest.fn() },
  };

  const mockEmployeeService = { findById: jest.fn() };
  const mockWorkflow = { transition: jest.fn() };
  const mockEventBus = { publish: jest.fn() };
  const mockMail = { sendMail: jest.fn() };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        LeaveService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: EmployeeService, useValue: mockEmployeeService },
        { provide: WorkflowEngineService, useValue: mockWorkflow },
        { provide: EventBusService, useValue: mockEventBus },
        { provide: MailService, useValue: mockMail },
      ],
    }).compile();
    service = module.get<LeaveService>(LeaveService);
  });

  afterEach(() => jest.clearAllMocks());

  describe('P1(e): computeAnnualEntitlement mengganti hardcode 12', () => {
    it('mengembalikan null untuk jenis non-akrual (annualDays null)', () => {
      expect(service.computeAnnualEntitlement(null, false, 'DOWN', 24)).toBeNull();
    });
    it('tanpa prorata: kuota penuh meski masa kerja < 12 bulan', () => {
      expect(service.computeAnnualEntitlement(12, false, 'DOWN', 6)).toBe(12);
    });
    it('prorata DOWN: 12 hari x 6/12 = 6', () => {
      expect(service.computeAnnualEntitlement(12, true, 'DOWN', 6)).toBe(6);
    });
    it('prorata UP membulatkan ke atas (10 x 7/12 = 5.83 -> 6)', () => {
      expect(service.computeAnnualEntitlement(10, true, 'UP', 7)).toBe(6);
    });
    it('prorata NEAREST membulatkan terdekat', () => {
      expect(service.computeAnnualEntitlement(10, true, 'NEAREST', 7)).toBe(6);
    });
    it('prorata tidak berlaku bila masa kerja >= 12 bulan', () => {
      expect(service.computeAnnualEntitlement(12, true, 'DOWN', 18)).toBe(12);
    });
  });

  describe('P1(f): resolveCarryForwardExpiryDate', () => {
    it('Q1_NEXT_YEAR -> 31 Maret tahun saldo', () => {
      const d = service.resolveCarryForwardExpiryDate('Q1_NEXT_YEAR', 2026)!;
      expect(d.getFullYear()).toBe(2026);
      expect(d.getMonth()).toBe(2);
      expect(d.getDate()).toBe(31);
    });
    it('END_OF_YEAR -> 31 Desember tahun saldo', () => {
      const d = service.resolveCarryForwardExpiryDate('END_OF_YEAR', 2026)!;
      expect(d.getMonth()).toBe(11);
      expect(d.getDate()).toBe(31);
    });
    it('null / unknown -> null (tak pernah expire)', () => {
      expect(service.resolveCarryForwardExpiryDate(null, 2026)).toBeNull();
      expect(service.resolveCarryForwardExpiryDate('WHATEVER', 2026)).toBeNull();
    });
  });


  describe('P1(f): expireCarryForward', () => {
    it('menolkan (nolkan) carry-forward yang sudah lewat expiry Q1', async () => {
      mockPrisma.leaveBalance.findMany.mockResolvedValue([
        { id: 'bal-1', employeeId: 'emp-1', leaveTypeId: 'lt-al', year: 2025, carryForward: 5,
          leaveType: { carryForwardExpiry: 'Q1_NEXT_YEAR' } },
      ]);
      mockPrisma.leaveBalance.update.mockResolvedValue({ id: 'bal-1' });

      const res = await service.expireCarryForward('t1', new Date('2026-06-01'));

      expect(mockPrisma.leaveBalance.update).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: 'bal-1' }, data: { carryForward: 0 } }),
      );
      expect(res.expired).toBe(1);
      expect(res.details[0].expiredAmount).toBe(5);
    });

    it('tidak menyentuh carry-forward yang masih dalam masa berlaku', async () => {
      mockPrisma.leaveBalance.findMany.mockResolvedValue([
        { id: 'bal-1', employeeId: 'emp-1', leaveTypeId: 'lt-al', year: 2026, carryForward: 5,
          leaveType: { carryForwardExpiry: 'Q1_NEXT_YEAR' } },
      ]);
      const res = await service.expireCarryForward('t1', new Date('2026-02-01'));
      expect(mockPrisma.leaveBalance.update).not.toHaveBeenCalled();
      expect(res.expired).toBe(0);
    });

    it('melewati saldo tanpa kebijakan expiry', async () => {
      mockPrisma.leaveBalance.findMany.mockResolvedValue([
        { id: 'bal-1', employeeId: 'emp-1', leaveTypeId: 'lt-al', year: 2020, carryForward: 5,
          leaveType: { carryForwardExpiry: null } },
      ]);
      const res = await service.expireCarryForward('t1', new Date('2026-06-01'));
      expect(mockPrisma.leaveBalance.update).not.toHaveBeenCalled();
      expect(res.expired).toBe(0);
    });
  });

  describe('P1(h): adjustLeaveBalance (Time Off Transaction)', () => {
    it('menambah kuota pada saldo yang sudah ada', async () => {
      mockPrisma.leaveBalance.findUnique.mockResolvedValue({ id: 'bal-1', totalEntitled: 10 });
      mockPrisma.leaveBalance.update.mockResolvedValue({ id: 'bal-1', totalEntitled: 12 });
      const res = await service.adjustLeaveBalance('t1', {
        employeeId: 'emp-1', leaveTypeId: 'lt-al', year: 2026, delta: 2, reason: 'koreksi',
      });
      expect(mockPrisma.leaveBalance.update).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: 'bal-1' }, data: { totalEntitled: 12 } }),
      );
      expect(res.transaction).toEqual({ delta: 2, previous: 10, next: 12, reason: 'koreksi' });
    });

    it('menolak pengurangan yang membuat kuota negatif', async () => {
      mockPrisma.leaveBalance.findUnique.mockResolvedValue({ id: 'bal-1', totalEntitled: 1 });
      await expect(
        service.adjustLeaveBalance('t1', { employeeId: 'emp-1', leaveTypeId: 'lt-al', year: 2026, delta: -5 }),
      ).rejects.toThrow(/negatif/i);
      expect(mockPrisma.leaveBalance.update).not.toHaveBeenCalled();
    });

    it('membuat baris saldo baru saat belum ada dan delta positif', async () => {
      mockPrisma.leaveBalance.findUnique.mockResolvedValue(null);
      mockPrisma.leaveBalance.create.mockResolvedValue({ id: 'bal-new', totalEntitled: 3 });
      const res = await service.adjustLeaveBalance('t1', {
        employeeId: 'emp-1', leaveTypeId: 'lt-al', year: 2026, delta: 3,
      });
      expect(mockPrisma.leaveBalance.create).toHaveBeenCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ totalEntitled: 3, year: 2026 }) }),
      );
      expect(res.transaction.next).toBe(3);
    });

    it('menolak delta negatif bila belum ada saldo', async () => {
      mockPrisma.leaveBalance.findUnique.mockResolvedValue(null);
      await expect(
        service.adjustLeaveBalance('t1', { employeeId: 'emp-1', leaveTypeId: 'lt-al', year: 2026, delta: -2 }),
      ).rejects.toThrow(/belum memiliki saldo/i);
      expect(mockPrisma.leaveBalance.create).not.toHaveBeenCalled();
    });

    it('menolak delta nol', async () => {
      await expect(
        service.adjustLeaveBalance('t1', { employeeId: 'emp-1', leaveTypeId: 'lt-al', year: 2026, delta: 0 }),
      ).rejects.toThrow(/non-nol/i);
    });
  });

  describe('P1(i): sendLeaveEmail best-effort', () => {
    it('mengirim email ke alamat karyawan', async () => {
      mockEmployeeService.findById.mockResolvedValue({ id: 'emp-1', email: 'budi@corp.id' });
      mockMail.sendMail.mockResolvedValue({ success: true });
      await (service as any).sendLeaveEmail('t1', 'emp-1', 'Subjek', 'Isi');
      expect(mockMail.sendMail).toHaveBeenCalledWith(
        expect.objectContaining({ to: 'budi@corp.id', subject: 'Subjek' }),
      );
    });

    it('tidak error bila karyawan tanpa email', async () => {
      mockEmployeeService.findById.mockResolvedValue({ id: 'emp-1', email: null });
      await expect((service as any).sendLeaveEmail('t1', 'emp-1', 'Subjek', 'Isi')).resolves.toBeUndefined();
      expect(mockMail.sendMail).not.toHaveBeenCalled();
    });
  });
  describe('P1(d): createApprovalRoutes hanya bila >= 2 level', () => {
    it('tidak membuat rute bila level <= 1 (approval tunggal)', async () => {
      mockPrisma.leaveApprovalLevel.findMany.mockResolvedValue([{ id: 'lv-1', order: 10 }]);
      const n = await (service as any).createApprovalRoutes('t1', 'req-1', 'lt-al');
      expect(n).toBe(0);
      expect(mockPrisma.leaveApprovalRoute.create).not.toHaveBeenCalled();
    });

    it('membuat satu rute pending per level bila >= 2 level', async () => {
      mockPrisma.leaveApprovalLevel.findMany.mockResolvedValue([
        { id: 'lv-1', order: 10 },
        { id: 'lv-2', order: 20 },
      ]);
      mockPrisma.leaveApprovalRoute.create.mockResolvedValue({ id: 'route' });
      const n = await (service as any).createApprovalRoutes('t1', 'req-1', 'lt-al');
      expect(n).toBe(2);
      expect(mockPrisma.leaveApprovalRoute.create).toHaveBeenCalledTimes(2);
      expect(mockPrisma.leaveApprovalRoute.create).toHaveBeenCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ leaveRequestId: 'req-1', levelId: 'lv-1', status: 'pending' }) }),
      );
    });
  });

  describe('P1(d): getApprovalProgress', () => {
    it('multiLevel=false bila tidak ada rute', async () => {
      mockPrisma.leaveApprovalRoute.findMany.mockResolvedValue([]);
      const res = await service.getApprovalProgress('t1', 'req-1');
      expect(res.multiLevel).toBe(false);
    });

    it('allApproved=true bila semua level approved/skipped', async () => {
      mockPrisma.leaveApprovalRoute.findMany.mockResolvedValue([
        { id: 'r1', status: 'approved', level: { order: 10 } },
        { id: 'r2', status: 'skipped', level: { order: 20 } },
      ]);
      const res = await service.getApprovalProgress('t1', 'req-1');
      expect(res.multiLevel).toBe(true);
      expect(res.allApproved).toBe(true);
    });

    it('allApproved=false bila ada level masih pending', async () => {
      mockPrisma.leaveApprovalRoute.findMany.mockResolvedValue([
        { id: 'r1', status: 'approved', level: { order: 10 } },
        { id: 'r2', status: 'pending', level: { order: 20 } },
      ]);
      const res = await service.getApprovalProgress('t1', 'req-1');
      expect(res.allApproved).toBe(false);
    });
  });


  describe('P1(d): decideApprovalLevel', () => {
    const pendingReq = {
      id: 'req-1', employeeId: 'emp-1', leaveTypeId: 'lt-al',
      status: 'PENDING', totalDays: 2,
      startDate: new Date('2026-09-01'), endDate: new Date('2026-09-02'),
      isUrgent: false, escalated: false,
      leaveType: { code: 'AL', isBalanceDeducting: true },
    };

    beforeEach(() => {
      mockPrisma.leaveRequest.findFirst.mockResolvedValue(pendingReq);
      mockPrisma.user.findUnique.mockResolvedValue({ employeeId: 'approver-emp' });
      mockPrisma.leaveBalance.findUnique.mockResolvedValue({ id: 'bal-1', totalEntitled: 10, totalPending: 2 });
      mockPrisma.leaveBalance.update.mockResolvedValue({ id: 'bal-1' });
      mockPrisma.leaveRequest.update.mockResolvedValue({ id: 'req-1' });
      mockPrisma.attendanceRecord.upsert.mockResolvedValue({});
    });

    it('menolak bila rute level tidak ada', async () => {
      mockPrisma.leaveApprovalRoute.findUnique.mockResolvedValue(null);
      await expect(
        service.decideApprovalLevel('t1', 'req-1', 'lv-1', 'approver-1', 'approve'),
      ).rejects.toThrow(/tidak ditemukan/i);
    });

    it('menolak bila level sudah diputuskan', async () => {
      mockPrisma.leaveApprovalRoute.findUnique.mockResolvedValue({ id: 'r1', status: 'approved', levelId: 'lv-1' });
      await expect(
        service.decideApprovalLevel('t1', 'req-1', 'lv-1', 'approver-1', 'approve'),
      ).rejects.toThrow(/sudah diputuskan/i);
    });

    it('menolak self-approval (segregation of duties)', async () => {
      mockPrisma.leaveApprovalRoute.findUnique.mockResolvedValue({ id: 'r1', status: 'pending', levelId: 'lv-1' });
      mockPrisma.user.findUnique.mockResolvedValue({ employeeId: 'emp-1' });
      await expect(
        service.decideApprovalLevel('t1', 'req-1', 'lv-1', 'approver-1', 'approve'),
      ).rejects.toThrow(/segregation|menyetujui pengajuan sendiri/i);
    });

    it('masih PENDING bila belum semua level approve', async () => {
      mockPrisma.leaveApprovalRoute.findUnique.mockResolvedValue({ id: 'r1', status: 'pending', levelId: 'lv-1' });
      mockPrisma.leaveApprovalRoute.update.mockResolvedValue({ id: 'r1', status: 'approved' });
      mockPrisma.leaveApprovalRoute.findMany.mockResolvedValue([
        { id: 'r1', status: 'approved', level: { order: 10 } },
        { id: 'r2', status: 'pending', level: { order: 20 } },
      ]);
      const res = await service.decideApprovalLevel('t1', 'req-1', 'lv-1', 'approver-1', 'approve');
      expect(res.requestStatus).toBe('PENDING');
      expect(res.allLevelsDone).toBe(false);
      expect(mockPrisma.leaveRequest.update).not.toHaveBeenCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ status: 'APPROVED' }) }),
      );
    });

    it('REJECTED bila ada level yang menolak', async () => {
      mockPrisma.leaveApprovalRoute.findUnique.mockResolvedValue({ id: 'r2', status: 'pending', levelId: 'lv-2' });
      mockPrisma.leaveApprovalRoute.update.mockResolvedValue({ id: 'r2', status: 'rejected' });
      mockPrisma.leaveApprovalRoute.findMany.mockResolvedValue([
        { id: 'r1', status: 'approved', level: { order: 10 } },
        { id: 'r2', status: 'rejected', level: { order: 20 } },
      ]);
      const res = await service.decideApprovalLevel('t1', 'req-1', 'lv-2', 'approver-1', 'reject', 'kurang dana');
      expect(res.requestStatus).toBe('REJECTED');
      expect(res.allLevelsDone).toBe(true);
      expect(mockPrisma.leaveRequest.update).toHaveBeenCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ status: 'REJECTED' }) }),
      );
    });

    it('APPROVED (memotong saldo) saat semua level selesai', async () => {
      mockPrisma.leaveApprovalRoute.findUnique.mockResolvedValue({ id: 'r2', status: 'pending', levelId: 'lv-2' });
      mockPrisma.leaveApprovalRoute.update.mockResolvedValue({ id: 'r2', status: 'approved' });
      // Semua level approved -> decideApprovalLevel memanggil finalizeApproval
      // langsung (bukan approveRequest), sehingga saldo dipotong tanpa guard rute.
      mockPrisma.leaveApprovalRoute.findMany.mockResolvedValue([
        { id: 'r1', status: 'approved', level: { order: 10 } },
        { id: 'r2', status: 'approved', level: { order: 20 } },
      ]);
      mockWorkflow.transition.mockReturnValue({ from: 'PENDING', action: 'APPROVE', to: 'APPROVED' });

      const res = await service.decideApprovalLevel('t1', 'req-1', 'lv-2', 'approver-1', 'approve');
      expect(res.requestStatus).toBe('APPROVED');
      expect(res.allLevelsDone).toBe(true);
      expect(mockPrisma.leaveBalance.update).toHaveBeenCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ totalUsed: { increment: 2 }, totalPending: { decrement: 2 } }) }),
      );
    });
  });
});

describe('LeaveService - P2 (half-day, delegasi, encashment, konversi lembur, assignment)', () => {
  let service: LeaveService;

  const mockPrisma = {
    leaveType: { findFirst: jest.fn(), findMany: jest.fn() },
    leaveRequest: { findFirst: jest.fn(), findMany: jest.fn(), create: jest.fn(), update: jest.fn(), count: jest.fn() },
    leaveBalance: { findUnique: jest.fn(), update: jest.fn(), create: jest.fn(), findMany: jest.fn() },
    leaveApprovalRoute: { findUnique: jest.fn(), findMany: jest.fn(), create: jest.fn(), update: jest.fn(), count: jest.fn() },
    leaveApprovalLevel: { findFirst: jest.fn(), findMany: jest.fn(), create: jest.fn(), delete: jest.fn() },
    leaveApprovalDelegation: { findMany: jest.fn(), findFirst: jest.fn(), create: jest.fn(), update: jest.fn() },
    leaveTypeAssignment: { findMany: jest.fn(), deleteMany: jest.fn(), createMany: jest.fn() },
    overtimeRecord: { findFirst: jest.fn(), update: jest.fn() },
    holidayCalendar: { findMany: jest.fn() },
    featureFlag: { findFirst: jest.fn() },
    user: { findUnique: jest.fn() },
    attendanceRecord: { upsert: jest.fn() },
    employee: { findMany: jest.fn() },
    tenant: { findMany: jest.fn() },
  };

  const mockEmployeeService = {
    findById: jest.fn(),
    findSubordinates: jest.fn().mockResolvedValue([]),
  };
  const mockWorkflow = { transition: jest.fn() };
  const mockEventBus = { publish: jest.fn() };
  const mockAdjustments = { create: jest.fn() };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        LeaveService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: EmployeeService, useValue: mockEmployeeService },
        { provide: WorkflowEngineService, useValue: mockWorkflow },
        { provide: EventBusService, useValue: mockEventBus },
        { provide: PayrollAdjustmentService, useValue: mockAdjustments },
      ],
    }).compile();
    service = module.get<LeaveService>(LeaveService);
  });

  afterEach(() => jest.clearAllMocks());

  describe('P2(h): half-day (AM/PM)', () => {
    const baseLeaveType = {
      id: 'lt-1', tenantId: 't1', name: 'Cuti Tahunan', code: 'AL',
      isActive: true, isBalanceDeducting: true, sameDayApproval: false,
      multiLevelApproval: false, requiresDocument: false,
    };

    it('menolak halfDaySlot selain AM/PM', async () => {
      mockPrisma.leaveType.findFirst.mockResolvedValue(baseLeaveType);
      mockPrisma.leaveTypeAssignment.findMany.mockResolvedValue([]);
      await expect(
        service.createLeaveRequest('t1', 'emp-1', {
          leaveTypeId: 'lt-1', startDate: '2026-09-01', endDate: '2026-09-01',
          totalDays: 0.5, reason: 'sakit', halfDaySlot: 'NOON',
        } as any),
      ).rejects.toThrow(/halfDaySlot/);
    });

    it('menolak halfDaySlot pada rentang multi-hari', async () => {
      mockPrisma.leaveType.findFirst.mockResolvedValue(baseLeaveType);
      mockPrisma.leaveTypeAssignment.findMany.mockResolvedValue([]);
      await expect(
        service.createLeaveRequest('t1', 'emp-1', {
          leaveTypeId: 'lt-1', startDate: '2026-09-01', endDate: '2026-09-02',
          reason: 'sakit', halfDaySlot: 'AM',
        } as any),
      ).rejects.toThrow(/satu tanggal/);
    });

    it('menolak halfDaySlot dengan totalDays != 0.5', async () => {
      mockPrisma.leaveType.findFirst.mockResolvedValue(baseLeaveType);
      mockPrisma.leaveTypeAssignment.findMany.mockResolvedValue([]);
      await expect(
        service.createLeaveRequest('t1', 'emp-1', {
          leaveTypeId: 'lt-1', startDate: '2026-09-01', endDate: '2026-09-01',
          totalDays: 1, reason: 'sakit', halfDaySlot: 'AM',
        } as any),
      ).rejects.toThrow(/0\.5/);
    });
  });

  describe('P2(l): delegasi approval', () => {
    it('menolak delegator == delegate', async () => {
      await expect(
        service.createDelegation('t1', {
          delegatorId: 'emp-1', delegateId: 'emp-1',
          startDate: '2026-09-01', endDate: '2026-09-05',
        }),
      ).rejects.toThrow(/sama/);
    });

    it('menolak periode terbalik', async () => {
      await expect(
        service.createDelegation('t1', {
          delegatorId: 'emp-1', delegateId: 'emp-2',
          startDate: '2026-09-05', endDate: '2026-09-01',
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('revokeDelegation menonaktifkan baris yang ada', async () => {
      mockPrisma.leaveApprovalDelegation.findFirst.mockResolvedValue({ id: 'del-1', isActive: true });
      mockPrisma.leaveApprovalDelegation.update.mockResolvedValue({ id: 'del-1', isActive: false });
      const res = await service.revokeDelegation('t1', 'del-1');
      expect(res.isActive).toBe(false);
    });

    it('revokeDelegation throw 404 bila tidak ditemukan', async () => {
      mockPrisma.leaveApprovalDelegation.findFirst.mockResolvedValue(null);
      await expect(service.revokeDelegation('t1', 'del-x')).rejects.toThrow(/tidak ditemukan/);
    });
  });

  describe('P2(m): encashment resign', () => {
    it('menolak bila melebihi saldo tersedia', async () => {
      mockPrisma.leaveType.findFirst.mockResolvedValue({ id: 'lt-al' });
      mockPrisma.leaveBalance.findUnique.mockResolvedValue({
        id: 'bal-1', totalEntitled: 10, carryForward: 0, totalUsed: 8, totalPending: 0, debtCarry: 0,
      });
      await expect(
        service.encashLeaveBalance('t1', { employeeId: 'emp-1', days: 5 }),
      ).rejects.toThrow(/tidak mencukupi/);
      expect(mockPrisma.leaveBalance.update).not.toHaveBeenCalled();
    });

    it('memotong saldo dan membuat payroll adjustment bila tersedia', async () => {
      mockPrisma.leaveType.findFirst.mockResolvedValue({ id: 'lt-al' });
      mockPrisma.leaveBalance.findUnique.mockResolvedValue({
        id: 'bal-1', totalEntitled: 12, carryForward: 0, totalUsed: 0, totalPending: 0, debtCarry: 0,
      });
      mockPrisma.leaveBalance.update.mockResolvedValue({ id: 'bal-1', totalUsed: 3 });
      const res = await service.encashLeaveBalance('t1', { employeeId: 'emp-1', days: 3, reason: 'resign' });
      expect(mockPrisma.leaveBalance.update).toHaveBeenCalledWith(
        expect.objectContaining({ data: { totalUsed: { increment: 3 } } }),
      );
      expect(mockAdjustments.create).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'EARNING', sourceEvent: 'LEAVE_ENCASHMENT' }),
      );
      expect(res.days).toBe(3);
    });
  });

  describe('P2(q): konversi lembur -> cuti', () => {
    it('menolak record yang sudah dikonversi', async () => {
      mockPrisma.overtimeRecord.findFirst.mockResolvedValue({
        id: 'ot-1', employeeId: 'emp-1', payableMinutes: 240, convertedToLeave: true,
      });
      await expect(
        service.convertOvertimeToLeave('t1', { overtimeRecordId: 'ot-1' }),
      ).rejects.toThrow(/sudah pernah dikonversi/);
    });

    it('menolak menit melebihi payableMinutes', async () => {
      mockPrisma.overtimeRecord.findFirst.mockResolvedValue({
        id: 'ot-1', employeeId: 'emp-1', payableMinutes: 120, convertedToLeave: false,
      });
      await expect(
        service.convertOvertimeToLeave('t1', { overtimeRecordId: 'ot-1', minutes: 300 }),
      ).rejects.toThrow(/melebihi payable/);
    });

    it('mengonversi 480 menit menjadi 1 hari dan menandai record', async () => {
      mockPrisma.overtimeRecord.findFirst.mockResolvedValue({
        id: 'ot-1', employeeId: 'emp-1', payableMinutes: 480, convertedToLeave: false,
      });
      mockPrisma.leaveType.findFirst.mockResolvedValue({ id: 'lt-al' });
      mockPrisma.leaveBalance.findUnique.mockResolvedValue({
        id: 'bal-1', totalEntitled: 12, carryForward: 0, totalUsed: 0, totalPending: 0, debtCarry: 0,
      });
      mockPrisma.leaveBalance.update.mockResolvedValue({ id: 'bal-1', totalEntitled: 13 });
      mockPrisma.overtimeRecord.update.mockResolvedValue({ id: 'ot-1', convertedToLeave: true });

      const res = await service.convertOvertimeToLeave('t1', { overtimeRecordId: 'ot-1' });
      expect(res.days).toBe(1);
      expect(mockPrisma.leaveBalance.update).toHaveBeenCalledWith(
        expect.objectContaining({ data: { totalEntitled: { increment: 1 } } }),
      );
      expect(mockPrisma.overtimeRecord.update).toHaveBeenCalledWith(
        expect.objectContaining({ data: { convertedToLeave: true } }),
      );
    });
  });

  describe('P2(j): export CSV', () => {
    it('menghasilkan header dan escape koma/quote', async () => {
      mockPrisma.leaveRequest.findMany.mockResolvedValue([
        {
          id: 'req-1', totalDays: 1, status: 'APPROVED', halfDaySlot: null,
          reason: 'AC, "dingin"', approvedBy: 'mgr-1',
          startDate: new Date('2026-09-01'), endDate: new Date('2026-09-01'),
          createdAt: new Date('2026-08-20'),
          employee: { fullName: 'Budi', employeeId: 'NIK-1' },
          leaveType: { name: 'Cuti Tahunan', code: 'AL' },
        },
      ]);
      const csv = await service.exportRequestsCsv('t1', { page: 1, limit: 10 } as any);
      expect(csv.split('\n')[0]).toContain('Karyawan');
      expect(csv.split('\n')[0]).toContain('Slot Setengah Hari');
      expect(csv).toContain('"AC, ""dingin"""');
    });
  });

  describe('P2(p): assignment per department', () => {
    it('menolak pengajuan bila department karyawan tidak terdaftar', async () => {
      mockPrisma.leaveType.findFirst.mockResolvedValue({
        id: 'lt-1', isActive: true, isBalanceDeducting: false, sameDayApproval: false, multiLevelApproval: false,
      });
      mockPrisma.leaveTypeAssignment.findMany.mockResolvedValue([{ id: 'asg-1', departmentId: 'dept-hq' }]);
      mockEmployeeService.findById.mockResolvedValue({
        employments: [{ departmentId: 'dept-site', isActive: true }],
      });
      await expect(
        service.createLeaveRequest('t1', 'emp-1', {
          leaveTypeId: 'lt-1', startDate: '2026-09-01', endDate: '2026-09-01', reason: 'izin',
        } as any),
      ).rejects.toThrow(/unit organisasi/);
    });

    it('mengizinkan pengajuan bila department terdaftar', async () => {
      mockPrisma.leaveType.findFirst.mockResolvedValue({
        id: 'lt-1', isActive: true, isBalanceDeducting: false, sameDayApproval: false, multiLevelApproval: false,
      });
      mockPrisma.leaveTypeAssignment.findMany.mockResolvedValue([{ id: 'asg-1', departmentId: 'dept-hq' }]);
      mockEmployeeService.findById.mockResolvedValue({
        employments: [{ departmentId: 'dept-hq', isActive: true }],
      });
      mockPrisma.leaveRequest.findFirst.mockResolvedValue(null);
      mockPrisma.leaveRequest.create.mockResolvedValue({ id: 'req-new', status: 'PENDING' });

      const res = await service.createLeaveRequest('t1', 'emp-1', {
        leaveTypeId: 'lt-1', startDate: '2026-09-01', endDate: '2026-09-01', reason: 'izin',
      } as any);
      expect(res.id).toBe('req-new');
    });
  });
});
