import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException, BadRequestException } from '@nestjs/common';
import { ExpenseService } from './expense.service';
import { PrismaService } from '@common/prisma/prisma.service';
import { WorkflowEngineService } from '@modules/shared/workflow/workflow-engine.service';
import { EventBusService } from '@modules/shared/events/event-bus.service';
import { RequestStatus } from '@prisma/client';

describe('ExpenseService', () => {
  let service: ExpenseService;
  let prisma: any;

  const expenseTransitions: Record<string, Record<string, string>> = {
    PENDING: { APPROVE: 'APPROVED', REJECT: 'REJECTED', CANCEL: 'CANCELLED' },
    APPROVED: { PAY: 'PAID' },
    REJECTED: {},
    CANCELLED: {},
    PAID: {},
  };
  const mockEventBus = {
    publish: jest.fn().mockResolvedValue(undefined),
    publishTyped: jest.fn().mockResolvedValue(undefined),
  };

  const mockWorkflow = {
    transition: jest.fn((_key: string, from: string, action: string) => {
      const to = expenseTransitions[from]?.[action];
      if (!to) {
        throw new BadRequestException(`Invalid transition '${action}' from '${from}'`);
      }
      return { from, action, to };
    }),
  };

  const mockPrisma = {
    expenseClaim: {
      create: jest.fn(),
      findMany: jest.fn(),
      findFirst: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    expenseItem: {
      findMany: jest.fn(),
      findFirst: jest.fn().mockResolvedValue(null),
      create: jest.fn(),
    },
    user: { findUnique: jest.fn() },
    employee: { findUnique: jest.fn() },
    receiptAttachment: { findMany: jest.fn() },
    expensePolicy: { findMany: jest.fn().mockResolvedValue([]), findFirst: jest.fn(), create: jest.fn(), findUnique: jest.fn() },
    expensePolicyItem: { createMany: jest.fn() },
    expenseClaimHistory: { create: jest.fn() },
    employment: { findFirst: jest.fn().mockResolvedValue(null) },
    workflowInstance: { findFirst: jest.fn().mockResolvedValue(null) },
    workflowApproval: { create: jest.fn() },
  };

  const mockClaim = {
    id: 'claim-1',
    tenantId: 'default',
    employeeId: 'emp-1',
    title: 'Travel',
    totalAmount: { toNumber: () => 100 },
    status: RequestStatus.PENDING,
    submittedAt: new Date(),
    paidAt: null,
    paymentChannel: 'MANUAL',
    items: [{ id: 'item-1', amount: { toNumber: () => 100 } }],
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ExpenseService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: WorkflowEngineService, useValue: mockWorkflow },
        { provide: EventBusService, useValue: mockEventBus },
      ],
    }).compile();
    service = module.get<ExpenseService>(ExpenseService);
    prisma = module.get(PrismaService);
  });

  afterEach(() => jest.clearAllMocks());

  describe('create', () => {
    it('should create a claim with computed total', async () => {
      const dto: any = {
        title: 'Travel',
        items: [
          { amount: 50, receiptUrl: 'http://x/r1.jpg' },
          { amount: 50, receiptUrl: 'http://x/r2.jpg' },
        ],
      };
      mockPrisma.expenseClaim.create.mockResolvedValue({ ...mockClaim, totalAmount: 100 });

      const result = await service.create('default', 'emp-1', dto);
      expect(result.totalAmount).toBe(100);
      expect(mockPrisma.expenseClaim.create).toHaveBeenCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ totalAmount: 100 }) }),
      );
    });
  });

  describe('findOne', () => {
    it('should return claim by id', async () => {
      mockPrisma.expenseClaim.findFirst.mockResolvedValue(mockClaim);
      expect(await service.findOne('default', 'claim-1', { employeeId: 'emp-1', permissions: [] })).toEqual(mockClaim);
    });

    it('should throw NotFoundException if missing', async () => {
      mockPrisma.expenseClaim.findFirst.mockResolvedValue(null);
      await expect(service.findOne('default', 'missing', { employeeId: 'emp-1', permissions: [] })).rejects.toThrow(NotFoundException);
    });
  });

  describe('approve', () => {
    it('should approve a pending claim', async () => {
      mockPrisma.expenseClaim.findFirst.mockResolvedValue({ ...mockClaim, status: RequestStatus.PENDING, submittedAt: new Date() });
      mockPrisma.expenseClaim.update.mockResolvedValue({ ...mockClaim, status: RequestStatus.APPROVED, submittedAt: new Date() });

      const result = await service.approve('default', 'claim-1', 'approver-1', 'ok');
      expect(result.status).toBe(RequestStatus.APPROVED);
    });

    it('should throw BadRequestException when approving non-pending claim', async () => {
      mockPrisma.expenseClaim.findFirst.mockResolvedValue({ ...mockClaim, status: RequestStatus.APPROVED });
      await expect(service.approve('default', 'claim-1', 'approver-1', undefined)).rejects.toThrow(BadRequestException);
    });
  });

  describe('reject', () => {
    it('should reject a pending claim', async () => {
      mockPrisma.expenseClaim.findFirst.mockResolvedValue({ ...mockClaim, status: RequestStatus.PENDING, submittedAt: new Date() });
      mockPrisma.expenseClaim.update.mockResolvedValue({ ...mockClaim, status: RequestStatus.REJECTED, submittedAt: new Date() });

      const result = await service.reject('default', 'claim-1', 'approver-1', 'too high');
      expect(result.status).toBe(RequestStatus.REJECTED);
    });
  });

  describe('submit', () => {
    it('should submit a draft claim successfully', async () => {
      mockPrisma.expenseClaim.findFirst.mockResolvedValue({ ...mockClaim, status: 'DRAFT' as any, submittedAt: null });
      mockPrisma.expenseItem.findMany.mockResolvedValue([
        { id: 'item-1', amount: { toNumber: () => 100 }, receiptUrl: 'http://x/r.jpg' },
      ]);
      mockPrisma.expenseClaim.update.mockResolvedValue({ ...mockClaim, status: RequestStatus.PENDING, submittedAt: new Date() });

      const result = await service.submit('default', 'claim-1', { employeeId: 'emp-1', permissions: [] });
      expect(result.status).toBe(RequestStatus.PENDING);
    });

    it('should reject submit when any item lacks receipt', async () => {
      mockPrisma.expenseClaim.findFirst.mockResolvedValue({ ...mockClaim, status: 'DRAFT' as any, submittedAt: null });
      mockPrisma.expenseItem.findMany.mockResolvedValue([
        { id: 'item-1', amount: { toNumber: () => 100 }, receiptUrl: 'http://x/r.jpg' },
        { id: 'item-2', amount: { toNumber: () => 50 }, receiptUrl: null },
      ]);
      await expect(
        service.submit('default', 'claim-1', { employeeId: 'emp-1', permissions: [] }),
      ).rejects.toThrow(/struk/);
      expect(mockPrisma.expenseClaim.update).not.toHaveBeenCalled();
    });

    it('should throw BadRequestException when submitting non-draft claim', async () => {
      mockPrisma.expenseClaim.findFirst.mockResolvedValue({ ...mockClaim, status: RequestStatus.PENDING, submittedAt: new Date() });
      await expect(service.submit('default', 'claim-1', { employeeId: 'emp-1', permissions: [] })).rejects.toThrow(BadRequestException);
    });
  });

  describe('scoping and segregation', () => {
    const owner = { employeeId: 'emp-1', permissions: ['expense-claims:read'] };
    const approver = { employeeId: 'mgr-1', permissions: ['expense-claims:read', 'expense-claims:approve'] };
    const owned = { ...{
      id: 'claim-1', tenantId: 'default', employeeId: 'emp-1', title: 'Travel',
      totalAmount: { toNumber: () => 100 }, status: 'PENDING', submittedAt: new Date(), paidAt: null, items: [],
    } };

    beforeEach(() => {
      mockPrisma.expenseClaim.findFirst.mockResolvedValue(owned);
      mockPrisma.user.findUnique.mockResolvedValue(null);
      mockPrisma.employee.findUnique.mockResolvedValue(null);
    });

    it('pemilik boleh baca; orang lain tanpa approve -> Forbidden', async () => {
      await service.findOne('default', 'claim-1', owner);
      await expect(
        service.findOne('default', 'claim-1', { employeeId: 'emp-9', permissions: ['expense-claims:read'] }),
      ).rejects.toThrow('milik Anda');
    });

    it('approver boleh ubah klaim siapa pun (DRAFT)', async () => {
      mockPrisma.expenseClaim.findFirst.mockResolvedValue({ ...owned, status: 'DRAFT' });
      mockPrisma.expenseClaim.findFirst.mockResolvedValue({ ...owned, status: 'DRAFT' });
      await service.findOne('default', 'claim-1', approver);
      await service.update('default', 'claim-1', { title: 'x' }, approver);
      expect(mockPrisma.expenseClaim.update).toHaveBeenCalled();
    });

    it('bukan pemilik tanpa approve tidak bisa update/submit', async () => {
      const other = { employeeId: 'emp-9', permissions: ['expense-claims:read'] };
      await expect(service.update('default', 'claim-1', { title: 'x' }, other)).rejects.toThrow('milik Anda');
      await expect(service.submit('default', 'claim-1', other)).rejects.toThrow('milik Anda');
    });

    it('menolak self-approve klaim sendiri', async () => {
      mockPrisma.user.findUnique.mockResolvedValue({ employeeId: 'emp-1' });
      await expect(service.approve('default', 'claim-1', 'user-1', 'ok')).rejects.toThrow('sendiri');
      expect(mockPrisma.expenseClaim.update).not.toHaveBeenCalled();
    });

    it('HR approve klaim orang lain tetap bisa', async () => {
      mockPrisma.user.findUnique.mockResolvedValue({ employeeId: null });
      mockPrisma.expenseClaim.update.mockResolvedValue({ ...owned, status: 'APPROVED' });
      const res = await service.approve('default', 'claim-1', 'hr-1', 'ok');
      expect(res.status).toBe('APPROVED');
    });
  });

  describe('pay', () => {
    const paidClaim = {
      ...mockClaim,
      status: RequestStatus.APPROVED,
      paidAt: new Date(),
      paymentMethod: 'BANK_TRANSFER',
      paymentReference: 'REF-123',
      transferToBank: 'BNI',
      depositorName: 'John Doe',
      transferDate: new Date('2026-01-01'),
    };

    it('should pay an approved claim with payment data', async () => {
      mockPrisma.expenseClaim.findFirst.mockResolvedValue({ ...mockClaim, status: RequestStatus.APPROVED, paidAt: null });
      mockPrisma.expenseClaim.update.mockResolvedValue(paidClaim);

      const result = await service.pay('default', 'claim-1', {
        paymentMethod: 'BANK_TRANSFER',
        paymentReference: 'REF-123',
        transferToBank: 'BNI',
        depositorName: 'John Doe',
        transferDate: '2026-01-01',
      });

      expect(result.paymentMethod).toBe('BANK_TRANSFER');
      expect(result.paymentReference).toBe('REF-123');
      expect(mockPrisma.expenseClaim.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'claim-1' },
          data: expect.objectContaining({
            paidAt: expect.any(Date),
            paymentMethod: 'BANK_TRANSFER',
            paymentReference: 'REF-123',
            transferToBank: 'BNI',
            depositorName: 'John Doe',
            transferDate: new Date('2026-01-01'),
          }),
        }),
      );
    });

    it('should throw BadRequestException when paying without paymentMethod', async () => {
      mockPrisma.expenseClaim.findFirst.mockResolvedValue({ ...mockClaim, status: RequestStatus.APPROVED, paidAt: null });
      await expect(
        service.pay('default', 'claim-1', { paymentReference: 'REF-123' }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw BadRequestException when paying non-approved claim', async () => {
      mockPrisma.expenseClaim.findFirst.mockResolvedValue({ ...mockClaim, status: RequestStatus.PENDING });
      await expect(service.pay('default', 'claim-1', { paymentMethod: 'CASH' })).rejects.toThrow(
        BadRequestException,
      );
    });
  });

  describe('getReceipts', () => {
    it('should return receipt attachments for a claim', async () => {
      const receipts = [{ id: 'r-1', claimId: 'claim-1', fileName: 'receipt.jpg', fileUrl: 'http://x/r.jpg' }];
      mockPrisma.expenseClaim.findFirst.mockResolvedValue(mockClaim);
      mockPrisma.receiptAttachment.findMany.mockResolvedValue(receipts);

      const result = await service.getReceipts('default', 'claim-1');
      expect(result).toEqual(receipts);
      expect(mockPrisma.receiptAttachment.findMany).toHaveBeenCalledWith({
        where: { claimId: 'claim-1' },
      });
    });

    it('should throw NotFoundException when claim does not exist', async () => {
      mockPrisma.expenseClaim.findFirst.mockResolvedValue(null);
      await expect(service.getReceipts('default', 'claim-1')).rejects.toThrow(NotFoundException);
    });
  });

  describe('getPayment', () => {
    it('should return payment details of a claim', async () => {
      const claimWithPayment = {
        ...mockClaim,
        paymentMethod: 'CASH',
        paymentReference: 'REF-999',
        transferToBank: null,
        depositorName: null,
        transferDate: null,
      };
      mockPrisma.expenseClaim.findFirst.mockResolvedValue(claimWithPayment);

      const result = await service.getPayment('default', 'claim-1');
      expect(result).toEqual({
        paymentMethod: 'CASH',
        paymentReference: 'REF-999',
        transferToBank: null,
        depositorName: null,
        transferDate: null,
      });
    });

    it('should throw NotFoundException when claim does not exist', async () => {
      mockPrisma.expenseClaim.findFirst.mockResolvedValue(null);
      await expect(service.getPayment('default', 'claim-1')).rejects.toThrow(NotFoundException);
    });
  });

  describe('updatePayment', () => {
    it('should update payment details of a draft claim', async () => {
      const draftClaim = { ...mockClaim, status: 'DRAFT' as any };
      const updated = { ...draftClaim, paymentMethod: 'CASH', paymentReference: 'REF-777' };
      mockPrisma.expenseClaim.findFirst.mockResolvedValue(draftClaim);
      mockPrisma.expenseClaim.update.mockResolvedValue(updated);

      const result = await service.updatePayment('default', 'claim-1', {
        paymentMethod: 'CASH',
        paymentReference: 'REF-777',
      });

      expect(result.paymentMethod).toBe('CASH');
      expect(result.paymentReference).toBe('REF-777');
    });

    it('should throw BadRequestException when updating non-draft claim', async () => {
      mockPrisma.expenseClaim.findFirst.mockResolvedValue({ ...mockClaim, status: RequestStatus.PENDING });
      await expect(
        service.updatePayment('default', 'claim-1', { paymentMethod: 'CASH' }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw NotFoundException when claim does not exist', async () => {
      mockPrisma.expenseClaim.findFirst.mockResolvedValue(null);
      await expect(service.updatePayment('default', 'claim-1', { paymentMethod: 'CASH' })).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('listPolicies', () => {
    it('should return all policies for a tenant', async () => {
      const policies = [{ id: 'p-1', tenantId: 'default', name: 'Travel Policy', isActive: true }];
      mockPrisma.expensePolicy.findMany.mockResolvedValue(policies);

      const result = await service.listPolicies('default');
      expect(result).toEqual(policies);
      expect(mockPrisma.expensePolicy.findMany).toHaveBeenCalledWith({
        where: { tenantId: 'default' },
        orderBy: { effectiveFrom: 'desc' },
        include: { items: true },
      });
    });

    it('should filter by isActive when provided', async () => {
      const policies = [{ id: 'p-1', tenantId: 'default', name: 'Travel Policy', isActive: true }];
      mockPrisma.expensePolicy.findMany.mockResolvedValue(policies);

      await service.listPolicies('default', true);
      expect(mockPrisma.expensePolicy.findMany).toHaveBeenCalledWith({
        where: { tenantId: 'default', isActive: true },
        orderBy: { effectiveFrom: 'desc' },
        include: { items: true },
      });
    });
  });

  describe('createPolicy', () => {
    it('should create a policy with items', async () => {
      const createdPolicy = { id: 'p-1', tenantId: 'default', name: 'Travel Policy', items: [] };
      mockPrisma.expensePolicy.create.mockResolvedValue(createdPolicy);
      mockPrisma.expensePolicyItem.createMany.mockResolvedValue({ count: 2 });
      mockPrisma.expensePolicy.findUnique.mockResolvedValue({ ...createdPolicy, items: [{ category: 'TAXI', maxPerClaim: 200000 }] });

      const result = await service.createPolicy('default', {
        name: 'Travel Policy',
        items: [{ category: 'TRAVEL' as any, maxPerClaim: 200000 }],
      });

      expect(mockPrisma.expensePolicy.create).toHaveBeenCalledWith({
        data: expect.objectContaining({ tenantId: 'default', name: 'Travel Policy' }),
      });
      expect(mockPrisma.expensePolicyItem.createMany).toHaveBeenCalledWith({
        data: [{ policyId: 'p-1', category: 'TRAVEL', maxPerClaim: 200000, maxPerEmployee: 0, description: null }],
      });
      expect(result!.items).toHaveLength(1);
    });
  });
});
