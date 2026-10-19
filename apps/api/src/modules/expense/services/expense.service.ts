import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '@common/prisma/prisma.service';
import { assertNotSelfApproval, assertOwnerOrApprover } from '@common/util/approval.util';
import { WorkflowEngineService } from '@modules/shared/workflow/workflow-engine.service';
import { EventBusService } from '@modules/shared/events/event-bus.service';
import { DomainEventType } from '@modules/shared/events/event-registry';
import { paginate, Paginated } from '@common/prisma/pagination.util';
import { Prisma, RequestStatus, ExpenseClaim, ExpenseCategory } from '@prisma/client';
import { CreateExpenseClaimDto, ExpenseClaimStatus } from '../dto/create-expense-claim.dto';
import { CreateExpenseItemDto } from '../dto/create-expense-item.dto';
import { ExpenseFilterDto } from '../dto/expense-filter.dto';
import {
  CreateExpensePolicyDto,
  UpdateExpensePolicyDto,
  SimulateExpensePolicyDto,
} from '../dto/expense-policy.dto';

export interface ExpenseViewer {
  employeeId?: string | null;
  permissions?: string[];
}

@Injectable()
export class ExpenseService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly workflow: WorkflowEngineService,
    private readonly eventBus: EventBusService,
  ) {}

  async create(tenantId: string, employeeId: string, dto: CreateExpenseClaimDto) {
    const items = dto.items || [];
    const totalAmount = items.reduce((sum, item) => sum + item.amount, 0);

    const isSubmitted = items.length > 0;

    // Klaim dengan item divalidasi lewat jalur yang sama dengan submit():
    // struk per item, deteksi duplikat, dan plafon kebijakan — tanpa bypass.
    if (items.length > 0) {
      await this.validateForSubmission(tenantId, {
        id: null,
        employeeId,
        departmentId: dto.departmentId ?? null,
        entityId: dto.entityId ?? null,
        policyId: dto.policyId ?? null,
      }, items);
    }

    const claim = await this.prisma.expenseClaim.create({
      data: {
        tenantId,
        employeeId,
        title: dto.title,
        description: dto.description,
        totalAmount,
        status: RequestStatus.PENDING,
        submittedAt: isSubmitted ? new Date() : undefined,
        notes: dto.notes,
        departmentId: dto.departmentId,
        entityId: dto.entityId,
        paymentMethod: dto.paymentMethod,
        paymentReference: dto.paymentReference,
        transferToBank: dto.transferToBank,
        depositorName: dto.depositorName,
        transferDate: dto.transferDate ? new Date(dto.transferDate) : undefined,
        paymentChannel: dto.paymentChannel as any,
        policyId: dto.policyId ?? null,
        items: items.length > 0
          ? { create: items.map((item) => ({ ...item, date: item.date ? new Date(item.date) : undefined })) }
          : undefined,
      },
      include: { items: true, employee: { select: { id: true, employeeId: true, fullName: true } } },
    });

    if (isSubmitted) {
      await this.createHistory(tenantId, claim.id, employeeId, 'SUBMIT', null, 'PENDING' as ExpenseClaimStatus, null);
      await this.startApprovalInstanceIfConfigured(tenantId, claim.id, employeeId);
    }

    return this.enrichStatus(claim);
  }

  async findAll(
    tenantId: string,
    filters: ExpenseFilterDto,
    viewer?: ExpenseViewer,
  ): Promise<ExpenseClaim[] | Paginated<ExpenseClaim>> {
    const where: Prisma.ExpenseClaimWhereInput = { tenantId };

    // Tanpa expense-claims:approve, paksa ke milik token (privasi klaim).
    if (viewer && !(viewer.permissions ?? []).includes('expense-claims:approve')) {
      if (!viewer.employeeId) {
        throw new ForbiddenException('Akun ini tidak tertaut ke karyawan');
      }
      where.employeeId = viewer.employeeId;
    } else if (filters.employeeId) {
      where.employeeId = filters.employeeId;
    }

    if (filters.startDate || filters.endDate) {
      where.createdAt = {};
      if (filters.startDate) where.createdAt.gte = new Date(filters.startDate);
      if (filters.endDate) where.createdAt.lte = new Date(filters.endDate);
    }

    if (filters.departmentId) where.departmentId = filters.departmentId;
    if (filters.entityId) where.entityId = filters.entityId;
    if (filters.policyId) where.policyId = filters.policyId;
    if (filters.paymentChannel) where.paymentChannel = filters.paymentChannel as any;

    const term = filters.q ?? filters.search;
    if (term) {
      where.OR = [
        { title: { contains: term, mode: 'insensitive' } },
        { description: { contains: term, mode: 'insensitive' } },
      ];
    }

    if (filters.status) {
      this.applyStatusFilter(where, filters.status);
    }

    const result = await paginate<ExpenseClaim>(
      this.prisma.expenseClaim,
      {
        where,
        include: {
          items: true,
          employee: { select: { id: true, employeeId: true, fullName: true } },
        },
        orderBy: { createdAt: 'desc' },
      },
      filters.page,
      filters.limit,
    );

    if (Array.isArray(result)) {
      return result.map((c) => this.enrichStatus(c) as ExpenseClaim);
    }
    return { ...result, data: result.data.map((c) => this.enrichStatus(c) as ExpenseClaim) };
  }

  async findOne(tenantId: string, id: string, viewer?: ExpenseViewer) {
    const claim = await this.prisma.expenseClaim.findFirst({
      where: { id, tenantId },
      include: {
        items: true,
        employee: { select: { id: true, employeeId: true, fullName: true } },
      },
    });

    if (!claim) {
      throw new NotFoundException('Expense claim not found');
    }

    if (viewer && !(viewer.permissions ?? []).includes('expense-claims:approve')) {
      if (!viewer.employeeId || claim.employeeId !== viewer.employeeId) {
        throw new ForbiddenException('Klaim ini bukan milik Anda');
      }
    }

    return this.enrichStatus(claim);
  }

  async update(
    tenantId: string,
    id: string,
    dto: Partial<CreateExpenseClaimDto>,
    requester: ExpenseViewer,
  ) {
    const claim = await this.findOne(tenantId, id);
    assertOwnerOrApprover(
      claim.employeeId,
      requester?.employeeId,
      requester?.permissions ?? [],
      'expense-claims:approve',
      'Klaim',
    );

    if (this.resolveStatus(claim) !== ExpenseClaimStatus.DRAFT) {
      throw new BadRequestException('Only draft claims can be edited');
    }

    let totalAmount = claim.totalAmount.toNumber();

    if (dto.items && dto.items.length > 0) {
      totalAmount = dto.items.reduce((sum, item) => sum + item.amount, 0);
    }

    const data: any = {};
    if (dto.title !== undefined) data.title = dto.title;
    if (dto.description !== undefined) data.description = dto.description;
    if (dto.notes !== undefined) data.notes = dto.notes;
    if (dto.paymentChannel !== undefined) data.paymentChannel = dto.paymentChannel;
    if (dto.policyId !== undefined) data.policyId = dto.policyId || null;
    if (dto.items !== undefined) {
      data.totalAmount = totalAmount;
      data.items = {
        deleteMany: {},
        create: dto.items.map((item) => ({ ...item, date: item.date ? new Date(item.date) : undefined })),
      };
    }

    const updated = await this.prisma.expenseClaim.update({
      where: { id },
      data,
      include: { items: true, employee: { select: { id: true, employeeId: true, fullName: true } } },
    });

    return this.enrichStatus(updated);
  }

  async submit(tenantId: string, id: string, requester: ExpenseViewer) {
    const claim = await this.findOne(tenantId, id);
    assertOwnerOrApprover(
      claim.employeeId,
      requester?.employeeId,
      requester?.permissions ?? [],
      'expense-claims:approve',
      'Klaim',
    );
    const status = this.resolveStatus(claim);

    if (status !== ExpenseClaimStatus.DRAFT) {
      throw new BadRequestException('Only draft claims can be submitted');
    }

    const items = await this.prisma.expenseItem.findMany({ where: { claimId: id } });
    if (items.length === 0) {
      throw new BadRequestException('Cannot submit a claim with no items');
    }

    const totalAmount = items.reduce((sum, item) => sum + item.amount.toNumber(), 0);

    // Jalur validasi tunggal: struk per item + deteksi duplikat + plafon kebijakan.
    await this.validateForSubmission(
      tenantId,
      {
        id,
        employeeId: claim.employeeId,
        departmentId: (claim as any).departmentId ?? null,
        entityId: (claim as any).entityId ?? null,
        policyId: (claim as any).policyId ?? null,
      },
      items.map((i: any) => ({
        category: i.category,
        description: i.description,
        amount: i.amount.toNumber(),
        date: i.date ? new Date(i.date).toISOString() : undefined,
        receiptUrl: i.receiptUrl,
      })),
    );

    const updated = await this.prisma.expenseClaim.update({
      where: { id },
      data: {
        totalAmount,
        status: RequestStatus.PENDING,
        submittedAt: new Date(),
      },
      include: { items: true, employee: { select: { id: true, employeeId: true, fullName: true } } },
    });

    await this.createHistory(tenantId, id, requester?.employeeId ?? 'SYSTEM', 'SUBMIT', 'DRAFT' as ExpenseClaimStatus, 'PENDING' as ExpenseClaimStatus, null);
    await this.startApprovalInstanceIfConfigured(tenantId, id, requester?.employeeId ?? 'SYSTEM');

    const submitCategory = items[0]?.category || 'OTHER';
    await this.eventBus.publishTyped(DomainEventType.EXPENSE_CLAIM_SUBMITTED, {
      employeeId: claim.employeeId,
      claimId: id,
      amount: totalAmount,
      category: submitCategory,
      tenantId,
    }, { aggregateId: id, tenantId, userId: requester?.employeeId ?? undefined });

    return this.enrichStatus(updated);
  }

  async approve(tenantId: string, id: string, approverId: string, notes?: string) {
    const claim = await this.findOne(tenantId, id);

    await assertNotSelfApproval(this.prisma, approverId, claim.employeeId);

    // Persetujuan berjenjang — aktif bila tenant mengonfigurasi workflow
    // 'expense-approval' (entityType EXPENSE_CLAIM). Tanpa definisi → satu langkah.
    const instance = await this.prisma.workflowInstance.findFirst({
      where: {
        tenantId,
        entityType: 'EXPENSE_CLAIM',
        entityId: id,
        status: { in: ['PENDING', 'IN_PROGRESS'] },
      },
      include: { workflowDefinition: { include: { steps: { orderBy: { stepOrder: 'asc' } } } } },
    });

    if (instance) {
      const steps = instance.workflowDefinition.steps;
      const step = steps.find((s: any) => s.stepOrder === instance.currentStep) ?? steps[0];
      if (!step) {
        throw new BadRequestException('Workflow persetujuan tidak memiliki langkah');
      }
      const eligible = await this.isStepApprover(step, approverId, claim);
      if (!eligible) {
        throw new ForbiddenException(
          `Anda bukan approver untuk langkah "${step.name}". Serahkan kepada approver yang berwenang.`,
        );
      }
      const isFinal = step.stepOrder === steps[steps.length - 1].stepOrder;

      await this.prisma.workflowApproval.create({
        data: {
          workflowInstId: instance.id,
          stepOrder: step.stepOrder,
          approverId,
          status: 'APPROVED' as any,
          notes: notes || null,
          actedAt: new Date(),
        },
      });

      if (!isFinal) {
        await this.prisma.workflowInstance.update({
          where: { id: instance.id },
          data: { currentStep: { increment: 1 }, status: 'IN_PROGRESS' },
        });
        await this.createHistory(
          tenantId,
          id,
          approverId,
          `APPROVE_STEP_${step.stepOrder}`,
          claim.status as ExpenseClaimStatus,
          claim.status as ExpenseClaimStatus,
          notes || `Disetujui pada langkah ${step.stepOrder} (${step.name})`,
        );
        // Masih menunggu langkah berikutnya — klaim tetap PENDING.
        return this.enrichStatus(claim);
      }

      await this.prisma.workflowInstance.update({
        where: { id: instance.id },
        data: { status: 'APPROVED', completedAt: new Date() },
      });
    }

    const transition = this.workflow.transition('expense', claim.status, 'APPROVE');

    const updated = await this.prisma.expenseClaim.update({
      where: { id },
      data: {
        status: transition.to as RequestStatus,
        approvedBy: approverId,
        approvedAt: new Date(),
        notes: notes || claim.notes,
      },
      include: { items: true, employee: { select: { id: true, employeeId: true, fullName: true } } },
    });

    const topItem = (updated as any).items?.[0];
    const amount = typeof updated.totalAmount === 'number' ? updated.totalAmount : (updated.totalAmount as any)?.toNumber?.() ?? 0;
    // Klaim channel MANUAL dibayar terpisah di luar payroll — jangan ikut take-home pay
    // (mencegah double-pay: payroll adjustment + pembayaran manual).
    if ((claim as any).paymentChannel !== 'MANUAL') {
      await this.eventBus.publishTyped(DomainEventType.EXPENSE_CLAIM_APPROVED, {
        employeeId: claim.employeeId,
        claimId: id,
        amount,
        category: topItem?.category || 'OTHER',
        tenantId,
      }, { aggregateId: id, tenantId, userId: approverId });
    }

    await this.createHistory(tenantId, id, approverId, 'APPROVE', claim.status, transition.to as ExpenseClaimStatus, notes || null);

    return this.enrichStatus(updated);
  }

  async reject(tenantId: string, id: string, approverId: string, reason: string) {
    const claim = await this.findOne(tenantId, id);

    await assertNotSelfApproval(this.prisma, approverId, claim.employeeId);

    if (!reason) {
      throw new BadRequestException('Rejection reason is required');
    }

    // Finalisasi instance persetujuan berjenjang (bila aktif).
    const instance = await this.prisma.workflowInstance.findFirst({
      where: { tenantId, entityType: 'EXPENSE_CLAIM', entityId: id, status: { in: ['PENDING', 'IN_PROGRESS'] } },
    });
    if (instance) {
      await this.prisma.workflowApproval.create({
        data: {
          workflowInstId: instance.id,
          stepOrder: instance.currentStep,
          approverId,
          status: 'REJECTED' as any,
          notes: reason || null,
          actedAt: new Date(),
        },
      });
      await this.prisma.workflowInstance.update({
        where: { id: instance.id },
        data: { status: 'REJECTED', completedAt: new Date() },
      });
    }

    const transition = this.workflow.transition('expense', claim.status, 'REJECT');

    const updated = await this.prisma.expenseClaim.update({
      where: { id },
      data: {
        status: transition.to as RequestStatus,
        approvedBy: approverId,
        approvedAt: new Date(),
        notes: reason,
      },
      include: { items: true, employee: { select: { id: true, employeeId: true, fullName: true } } },
    });

    await this.createHistory(tenantId, id, approverId, 'REJECT', claim.status, transition.to as ExpenseClaimStatus, reason || null);

    const rejectCategory = (claim as any).items?.[0]?.category || 'OTHER';
    const rejectAmount = typeof claim.totalAmount === 'number' ? claim.totalAmount : (claim.totalAmount as any)?.toNumber?.() ?? 0;
    await this.eventBus.publishTyped(DomainEventType.EXPENSE_CLAIM_REJECTED, {
      employeeId: claim.employeeId,
      claimId: id,
      amount: rejectAmount,
      category: rejectCategory,
      reason,
      tenantId,
    }, { aggregateId: id, tenantId, userId: approverId });

    return this.enrichStatus(updated);
  }

  async pay(tenantId: string, id: string, paymentData?: {
    paymentMethod?: string;
    paymentReference?: string;
    transferToBank?: string;
    depositorName?: string;
    transferDate?: string;
  }) {
    const claim = await this.findOne(tenantId, id);

    // Pembayaran manual hanya untuk klaim channel MANUAL (di luar take-home pay).
    if ((claim as any).paymentChannel !== 'MANUAL') {
      throw new BadRequestException(
        'Klaim ini dijadwalkan cair lewat payroll (take-home pay). Ubah channel pembayaran ke MANUAL sebelum persetujuan untuk memproses pembayaran terpisah di luar payroll.',
      );
    }

    this.workflow.transition('expense', claim.status, 'PAY');

    const paidData: any = { paidAt: new Date() };
    if (paymentData) {
      if (paymentData.paymentMethod) paidData.paymentMethod = paymentData.paymentMethod;
      if (paymentData.paymentReference) paidData.paymentReference = paymentData.paymentReference;
      if (paymentData.transferToBank) paidData.transferToBank = paymentData.transferToBank;
      if (paymentData.depositorName) paidData.depositorName = paymentData.depositorName;
      if (paymentData.transferDate) paidData.transferDate = paymentData.transferDate ? new Date(paymentData.transferDate) : undefined;
      if (!paidData.paymentMethod) {
        throw new BadRequestException('paymentMethod wajib diisi saat membayar klaim.');
      }
    }

    const updated = await this.prisma.expenseClaim.update({
      where: { id },
      data: paidData,
      include: { items: true, employee: { select: { id: true, employeeId: true, fullName: true } } },
    });

    await this.createHistory(tenantId, id, 'SYSTEM', 'PAY', claim.status, 'PAID' as ExpenseClaimStatus, null);

    const payCategory = (claim as any).items?.[0]?.category || 'OTHER';
    const payAmount = typeof claim.totalAmount === 'number' ? claim.totalAmount : (claim.totalAmount as any)?.toNumber?.() ?? 0;
    await this.eventBus.publishTyped(DomainEventType.EXPENSE_CLAIM_PAID, {
      employeeId: claim.employeeId,
      claimId: id,
      amount: payAmount,
      category: payCategory,
      tenantId,
    }, { aggregateId: id, tenantId, userId: 'SYSTEM' });

    return this.enrichStatus(updated);
  }

  async getItems(tenantId: string, id: string, viewer?: ExpenseViewer) {
    const claim = await this.findOne(tenantId, id, viewer);
    return this.prisma.expenseItem.findMany({ where: { claimId: claim.id } });
  }

  async addItem(tenantId: string, id: string, dto: CreateExpenseItemDto, requester?: ExpenseViewer) {
    const claim = await this.findOne(tenantId, id, requester);
    assertOwnerOrApprover(
      claim.employeeId,
      requester?.employeeId,
      requester?.permissions ?? [],
      'expense-claims:approve',
      'Klaim',
    );

    if (this.resolveStatus(claim) !== ExpenseClaimStatus.DRAFT) {
      throw new BadRequestException('Cannot add items to a non-draft claim');
    }

    const item = await this.prisma.expenseItem.create({
      data: {
        claimId: id,
        category: dto.category,
        description: dto.description,
        amount: dto.amount,
        receiptUrl: dto.receiptUrl,
        date: dto.date ? new Date(dto.date) : undefined,
      },
    });

    await this.recalculateTotal(id);

    return item;
  }

  /** Batalkan klaim milik sendiri (atau oleh approver) selama DRAFT/PENDING. */
  async cancel(tenantId: string, id: string, requester: ExpenseViewer, reason?: string) {
    const claim = await this.findOne(tenantId, id);
    assertOwnerOrApprover(
      claim.employeeId,
      requester?.employeeId,
      requester?.permissions ?? [],
      'expense-claims:approve',
      'Klaim',
    );
    const status = this.resolveStatus(claim);
    if (status !== ExpenseClaimStatus.DRAFT && status !== ExpenseClaimStatus.PENDING) {
      throw new BadRequestException('Hanya klaim DRAFT/PENDING yang dapat dibatalkan');
    }

    const transition = this.workflow.transition('expense', claim.status, 'CANCEL');
    const updated = await this.prisma.expenseClaim.update({
      where: { id },
      data: { status: transition.to as RequestStatus },
      include: { items: true, employee: { select: { id: true, employeeId: true, fullName: true } } },
    });

    const instance = await this.prisma.workflowInstance.findFirst({
      where: { tenantId, entityType: 'EXPENSE_CLAIM', entityId: id, status: { in: ['PENDING', 'IN_PROGRESS'] } },
    });
    if (instance) {
      await this.prisma.workflowInstance.update({
        where: { id: instance.id },
        data: { status: 'CANCELLED', completedAt: new Date() },
      });
    }

    await this.createHistory(
      tenantId,
      id,
      requester?.employeeId ?? 'SYSTEM',
      'CANCEL',
      claim.status as ExpenseClaimStatus,
      'CANCELLED' as ExpenseClaimStatus,
      reason || null,
    );

    return this.enrichStatus(updated);
  }

  /** Riwayat audit trail klaim (SUBMIT/APPROVE/REJECT/PAY/CANCEL + langkah berjenjang). */
  async getHistory(tenantId: string, id: string, viewer?: ExpenseViewer) {
    const claim = await this.findOne(tenantId, id, viewer);
    return this.prisma.expenseClaimHistory.findMany({
      where: { claimId: claim.id },
      orderBy: { createdAt: 'asc' },
    });
  }

  /** Progres persetujuan berjenjang: definisi langkah + instance + aksi approver. */
  async getApprovalProgress(tenantId: string, id: string, viewer?: ExpenseViewer) {
    const claim = await this.findOne(tenantId, id, viewer);
    const instance = await this.prisma.workflowInstance.findFirst({
      where: { tenantId, entityType: 'EXPENSE_CLAIM', entityId: claim.id },
      include: {
        workflowDefinition: { include: { steps: { orderBy: { stepOrder: 'asc' } } } },
        approvals: { orderBy: { stepOrder: 'asc' } },
      },
      orderBy: { createdAt: 'desc' },
    });
    return {
      configured: !!instance && instance.workflowDefinition.steps.length > 0,
      currentStep: instance?.currentStep ?? null,
      instance,
    };
  }

  /** Saldo plafon reimbursement karyawan (per kategori: limit, terpakai, sisa). */
  async getBalance(tenantId: string, employeeId: string, policyId?: string) {
    if (!employeeId) {
      throw new ForbiddenException('Akun ini tidak tertaut ke karyawan');
    }
    const policy = await this.resolveApplicablePolicy(tenantId, employeeId, { policyId: policyId ?? null });
    if (!policy) {
      return { policy: null, period: null, categories: [] };
    }

    const window = this.periodWindow(policy.periodType);
    const used = await this.usedByCategory(tenantId, employeeId, window);

    return {
      policy: {
        id: policy.id,
        name: policy.name,
        periodType: policy.periodType,
        departmentId: policy.departmentId ?? null,
        entityId: policy.entityId ?? null,
        positionId: policy.positionId ?? null,
        eligibleEmployeeIds: policy.eligibleEmployeeIds ?? [],
      },
      period: policy.periodType === 'NONE' ? null : window,
      categories: (policy.items ?? []).map((pi: any) => {
        const max = Number(pi.maxPerEmployee);
        const usedAmt = used[pi.category] || 0;
        return {
          category: pi.category,
          maxPerClaim: Number(pi.maxPerClaim),
          maxPerEmployee: max,
          used: usedAmt,
          remaining: max > 0 ? Math.max(max - usedAmt, 0) : null,
        };
      }),
    };
  }

  /** Simulasi reimbursement: cek apakah klaim akan lolos plafon sebelum diajukan. */
  async simulate(tenantId: string, dto: SimulateExpensePolicyDto, viewer?: ExpenseViewer) {
    const employeeId = dto.employeeId ?? viewer?.employeeId ?? null;
    if (!employeeId) {
      throw new ForbiddenException('Akun ini tidak tertaut ke karyawan');
    }

    const claimTotals: Record<string, number> = {};
    for (const it of dto.items) {
      claimTotals[it.category] = (claimTotals[it.category] || 0) + it.amount;
    }
    const total = dto.items.reduce((s, i) => s + i.amount, 0);

    const policy = await this.resolveApplicablePolicy(tenantId, employeeId, {
      policyId: dto.policyId ?? null,
      departmentId: dto.departmentId ?? null,
      entityId: dto.entityId ?? null,
    });

    if (!policy) {
      return {
        policy: null,
        period: null,
        total,
        valid: true,
        items: dto.items.map((i) => ({
          category: i.category,
          amount: i.amount,
          maxPerClaim: null,
          maxPerEmployee: null,
          used: 0,
          remaining: null,
          remainingAfter: null,
          wouldExceedPerClaim: false,
          wouldExceedPerEmployee: false,
        })),
        warnings: ['Tidak ada kebijakan aktif yang berlaku — klaim diterima tanpa batas plafon.'],
      };
    }

    const window = this.periodWindow(policy.periodType);
    const used = await this.usedByCategory(tenantId, employeeId, window);
    const policyItems: any[] = policy.items ?? [];
    const categories = Array.from(
      new Set([...Object.keys(claimTotals), ...policyItems.map((p) => p.category)]),
    );

    let valid = true;
    const rows = categories.map((category) => {
      const pi = policyItems.find((p) => p.category === category);
      const amount = claimTotals[category] || 0;
      const maxPerClaim = pi ? Number(pi.maxPerClaim) : 0;
      const maxPerEmployee = pi ? Number(pi.maxPerEmployee) : 0;
      const priorUsed = used[category] || 0;
      const wouldExceedPerClaim = maxPerClaim > 0 && amount > maxPerClaim;
      const wouldExceedPerEmployee = maxPerEmployee > 0 && priorUsed + amount > maxPerEmployee;
      if (wouldExceedPerClaim || wouldExceedPerEmployee) valid = false;
      return {
        category,
        amount,
        maxPerClaim: maxPerClaim > 0 ? maxPerClaim : null,
        maxPerEmployee: maxPerEmployee > 0 ? maxPerEmployee : null,
        used: priorUsed,
        remaining: maxPerEmployee > 0 ? Math.max(maxPerEmployee - priorUsed, 0) : null,
        remainingAfter: maxPerEmployee > 0 ? Math.max(maxPerEmployee - priorUsed - amount, 0) : null,
        wouldExceedPerClaim,
        wouldExceedPerEmployee,
      };
    });

    return {
      policy: {
        id: policy.id,
        name: policy.name,
        periodType: policy.periodType,
        departmentId: policy.departmentId ?? null,
        entityId: policy.entityId ?? null,
        positionId: policy.positionId ?? null,
      },
      period: policy.periodType === 'NONE' ? null : window,
      total,
      valid,
      items: rows,
      warnings: valid
        ? []
        : ['Simulasi melebihi plafon kebijakan — klaim akan ditolak sistem bila diajukan.'],
    };
  }

  /** Ringkasan laporan reimbursement (rekap status, kategori, divisi) untuk monitoring HR/Finance. */
  private buildReportWhere(
    tenantId: string,
    filters: ExpenseFilterDto,
    viewer?: ExpenseViewer,
  ): Prisma.ExpenseClaimWhereInput {
    const where: Prisma.ExpenseClaimWhereInput = { tenantId };
    if (viewer && !(viewer.permissions ?? []).includes('expense-claims:approve')) {
      if (!viewer.employeeId) {
        throw new ForbiddenException('Akun ini tidak tertaut ke karyawan');
      }
      where.employeeId = viewer.employeeId;
    }
    if (filters.departmentId) where.departmentId = filters.departmentId;
    if (filters.entityId) where.entityId = filters.entityId;
    if (filters.paymentChannel) where.paymentChannel = filters.paymentChannel as any;
    if (filters.startDate || filters.endDate) {
      where.createdAt = {};
      if (filters.startDate) where.createdAt.gte = new Date(filters.startDate);
      if (filters.endDate) where.createdAt.lte = new Date(filters.endDate);
    }
    return where;
  }

  /** Ekspor daftar klaim reimbursement ke CSV (Excel-compatible). */
  async exportClaimsCsv(
    tenantId: string,
    filters: ExpenseFilterDto,
    viewer?: ExpenseViewer,
  ): Promise<string> {
    const where = this.buildReportWhere(tenantId, filters, viewer);
    const claims = await this.prisma.expenseClaim.findMany({
      where,
      select: {
        id: true,
        title: true,
        status: true,
        submittedAt: true,
        approvedAt: true,
        paidAt: true,
        totalAmount: true,
        currency: true,
        departmentId: true,
        paymentChannel: true,
        employeeId: true,
        employee: { select: { employeeId: true, fullName: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    const escape = (v: unknown): string => {
      const s = v == null ? '' : String(v);
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const fmtDate = (d: Date | null | undefined) => (d ? new Date(d).toISOString().slice(0, 10) : '');

    const header = [
      'Judul',
      'NIK',
      'Nama Karyawan',
      'Divisi',
      'Kanal Pembayaran',
      'Total',
      'Mata Uang',
      'Status',
      'Diajukan',
      'Disetujui',
      'Dibayar',
    ];
    const lines = [header.join(',')];
    for (const c of claims) {
      const status = this.enrichStatus(c).status;
      lines.push(
        [
          c.title,
          c.employee?.employeeId ?? c.employeeId,
          c.employee?.fullName ?? '',
          c.departmentId ?? '',
          String(c.paymentChannel ?? ''),
          Number(c.totalAmount),
          c.currency,
          String(status),
          fmtDate(c.submittedAt),
          fmtDate(c.approvedAt),
          fmtDate(c.paidAt),
        ]
          .map((v) => escape(v))
          .join(','),
      );
    }
    return lines.join('\n');
  }

  async getReportSummary(tenantId: string, filters: ExpenseFilterDto, viewer?: ExpenseViewer) {
    const where = this.buildReportWhere(tenantId, filters, viewer);

    const claims = await this.prisma.expenseClaim.findMany({
      where,
      select: {
        id: true,
        status: true,
        paidAt: true,
        submittedAt: true,
        totalAmount: true,
        departmentId: true,
        paymentChannel: true,
      },
    });

    const byStatusMap = new Map<string, { status: string; count: number; totalAmount: number }>();
    const byDeptMap = new Map<string | null, { departmentId: string | null; count: number; totalAmount: number }>();
    let totalAmount = 0;
    let paidAmount = 0;
    let pendingAmount = 0;
    let approvedUnpaidAmount = 0;
    for (const raw of claims) {
      const status = this.enrichStatus(raw).status as string;
      const amt = Number(raw.totalAmount);
      totalAmount += amt;
      if (status === 'PAID') paidAmount += amt;
      if (status === 'PENDING') pendingAmount += amt;
      if (status === 'APPROVED') approvedUnpaidAmount += amt;
      const s = byStatusMap.get(status) ?? { status, count: 0, totalAmount: 0 };
      s.count += 1;
      s.totalAmount += amt;
      byStatusMap.set(status, s);
      const d = byDeptMap.get(raw.departmentId) ?? {
        departmentId: raw.departmentId,
        count: 0,
        totalAmount: 0,
      };
      d.count += 1;
      d.totalAmount += amt;
      byDeptMap.set(raw.departmentId, d);
    }

    const byCategory: { category: string; count: number; totalAmount: number }[] = [];
    if (claims.length > 0) {
      const grouped = await this.prisma.expenseItem.groupBy({
        by: ['category'],
        where: { claimId: { in: claims.map((c) => c.id) } },
        _count: { _all: true },
        _sum: { amount: true },
      });
      for (const g of grouped) {
        byCategory.push({
          category: g.category,
          count: g._count._all,
          totalAmount: Number(g._sum.amount ?? 0),
        });
      }
      byCategory.sort((a, b) => b.totalAmount - a.totalAmount);
    }

    return {
      totalClaims: claims.length,
      totalAmount,
      paidAmount,
      pendingAmount,
      approvedUnpaidAmount,
      byStatus: Array.from(byStatusMap.values()),
      byCategory,
      byDepartment: Array.from(byDeptMap.values()).sort((a, b) => b.totalAmount - a.totalAmount),
    };
  }

  private async createHistory(
    tenantId: string,
    claimId: string,
    changeBy: string,
    action: string,
    oldStatus: ExpenseClaimStatus | null,
    newStatus: ExpenseClaimStatus | null,
    notes: string | null,
  ) {
    await this.prisma.expenseClaimHistory.create({
      data: {
        claimId,
        changeBy,
        action,
        oldStatus: oldStatus as RequestStatus | null,
        newStatus: newStatus as RequestStatus | null,
        notes,
      },
    });
  }

  public async createReceiptAttachment(
    claimId: string,
    file: { fileName: string; fileType: string; fileSize: number; fileUrl: string; uploadedBy?: string | null },
  ) {
    await this.prisma.receiptAttachment.create({
      data: {
        claimId,
        fileName: file.fileName,
        fileType: file.fileType,
        fileSize: file.fileSize,
        fileUrl: file.fileUrl,
        uploadedBy: file.uploadedBy,
      },
    });
  }

  /** Jalur validasi tunggal untuk create-with-items dan submit. */
  private async validateForSubmission(
    tenantId: string,
    ctx: {
      id: string | null;
      employeeId: string;
      departmentId?: string | null;
      entityId?: string | null;
      policyId?: string | null;
    },
    items: { category: string; description: string; amount: number; date?: string; receiptUrl?: string }[],
  ) {
    // 1. Struk wajib untuk setiap item (kelengkapan bukti).
    const missing = items.filter((i) => !i.receiptUrl);
    if (missing.length > 0) {
      throw new BadRequestException(
        `Semua item wajib melampirkan struk (kurang ${missing.length} struk).`,
      );
    }

    // 2. Anti-fraud dasar: deteksi item klaim duplikat.
    await this.assertNoDuplicateItems(tenantId, ctx.employeeId, items, ctx.id ?? undefined);

    // 3. Plafon kebijakan (scoped + kumulatif per periode).
    await this.validatePolicy(tenantId, ctx, items);
  }

  /** Deteksi klaim duplikat: item identik (kategori + nominal + tanggal + deskripsi)
   *  yang sudah pernah diajukan karyawan yang sama dan masih PENDING/APPROVED. */
  private async assertNoDuplicateItems(
    tenantId: string,
    employeeId: string,
    items: { category: string; description: string; amount: number; date?: string }[],
    excludeClaimId?: string,
  ) {
    for (const item of items) {
      if (!item.date) continue;
      const dup = await this.prisma.expenseItem.findFirst({
        where: {
          category: item.category as ExpenseCategory,
          description: item.description,
          amount: item.amount,
          date: new Date(item.date),
          claim: {
            tenantId,
            employeeId,
            submittedAt: { not: null },
            status: { in: [RequestStatus.PENDING, RequestStatus.APPROVED] },
            ...(excludeClaimId ? { id: { not: excludeClaimId } } : {}),
          },
        },
        include: { claim: { select: { id: true, title: true } } },
      });
      if (dup) {
        throw new BadRequestException(
          `Klaim duplikat terdeteksi: item "${item.description}" (Rp ${item.amount}, ${new Date(item.date).toLocaleDateString('id-ID')}) sudah diajukan pada klaim "${dup.claim.title}".`,
        );
      }
    }
  }

  /** Jendela periode plafon kumulatif: NONE = sepanjang waktu, MONTHLY/YEARLY = periode berjalan. */
  private periodWindow(periodType?: string | null): { start?: Date; end?: Date } {
    const now = new Date();
    if (periodType === 'MONTHLY') {
      return {
        start: new Date(now.getFullYear(), now.getMonth(), 1),
        end: new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999),
      };
    }
    if (periodType === 'YEARLY') {
      return {
        start: new Date(now.getFullYear(), 0, 1),
        end: new Date(now.getFullYear(), 11, 31, 23, 59, 59, 999),
      };
    }
    return {};
  }

  private isPolicyInEffectiveWindow(
    policy: { effectiveFrom?: Date | null; effectiveTo?: Date | null },
    now = new Date(),
  ): boolean {
    if (policy.effectiveFrom && now < policy.effectiveFrom) return false;
    if (policy.effectiveTo && now > policy.effectiveTo) return false;
    return true;
  }

  /** Skor kesesuaian kebijakan; null = kebijakan scoped tidak cocok (tidak berlaku). */
  private policySpecificity(
    policy: { departmentId?: string | null; entityId?: string | null; positionId?: string | null },
    match: { departmentId?: string | null; entityId?: string | null; positionId?: string | null },
  ): number | null {
    let score = 0;
    if (policy.departmentId) {
      if (policy.departmentId !== match.departmentId) return null;
      score += 4;
    }
    if (policy.entityId) {
      if (policy.entityId !== match.entityId) return null;
      score += 4;
    }
    if (policy.positionId) {
      if (policy.positionId !== match.positionId) return null;
      score += 2;
    }
    return score;
  }

  /** Konteks resolusi: divisi/cabang dari klaim (fallback employment), jabatan dari employment aktif. */
  private async resolveClaimContext(
    tenantId: string,
    employeeId: string,
    departmentId?: string | null,
    entityId?: string | null,
  ): Promise<{ departmentId: string | null; entityId: string | null; positionId: string | null }> {
    let positionId: string | null = null;
    let deptId = departmentId ?? null;
    let entId = entityId ?? null;
    try {
      const employment: any = await this.prisma.employment.findFirst({
        where: { employeeId, endDate: null },
        orderBy: { startDate: 'desc' },
        select: { departmentId: true, entityId: true, positionId: true },
      });
      positionId = employment?.positionId ?? null;
      if (!deptId) deptId = employment?.departmentId ?? null;
      if (!entId) entId = employment?.entityId ?? null;
    } catch {
      /* employment tidak wajib */
    }
    return { departmentId: deptId, entityId: entId, positionId };
  }

  /** Pilih kebijakan yang berlaku: eksplisit (policyId) atau resolusi otomatis
   *  dengan skor cakupan tertinggi (jabatan+divisi+cabang > divisi > umum). */
  private async resolveApplicablePolicy(
    tenantId: string,
    employeeId: string,
    opts: { policyId?: string | null; departmentId?: string | null; entityId?: string | null },
  ): Promise<any | null> {
    const match = await this.resolveClaimContext(tenantId, employeeId, opts.departmentId, opts.entityId);
    const now = new Date();
    const candidates = await this.prisma.expensePolicy.findMany({
      where: { tenantId, isActive: true, isValid: true },
      include: { items: true },
    });

    const applicable: { policy: any; score: number }[] = [];
    for (const policy of candidates) {
      if (!this.isPolicyInEffectiveWindow(policy, now)) continue;
      if (policy.eligibleEmployeeIds?.length && !policy.eligibleEmployeeIds.includes(employeeId)) continue;
      const score = this.policySpecificity(policy, match);
      if (score === null) continue;
      applicable.push({ policy, score });
    }

    if (opts.policyId) {
      const chosen = applicable.find((a) => a.policy.id === opts.policyId);
      if (!chosen) {
        const known = candidates.find((c) => c.id === opts.policyId);
        if (!known) throw new BadRequestException('Kebijakan reimbursement tidak ditemukan.');
        throw new BadRequestException(
          `Kebijakan "${known.name}" tidak berlaku untuk pengajuan ini (cakupan divisi/cabang/jabatan/periode/kelayakan tidak cocok).`,
        );
      }
      return chosen.policy;
    }

    if (applicable.length === 0) return null;
    applicable.sort(
      (a, b) =>
        b.score - a.score ||
        new Date(b.policy.effectiveFrom ?? 0).getTime() - new Date(a.policy.effectiveFrom ?? 0).getTime(),
    );
    return applicable[0].policy;
  }

  /** Akumulasi terpakai per kategori dari klaim PENDING/APPROVED (termasuk yang sudah dibayar)
   *  dalam jendela periode — dasar plafon kumulatif maxPerEmployee & saldo. */
  private async usedByCategory(
    tenantId: string,
    employeeId: string,
    window: { start?: Date; end?: Date },
    excludeClaimId?: string,
  ): Promise<Record<string, number>> {
    const claims = await this.prisma.expenseClaim.findMany({
      where: {
        tenantId,
        employeeId,
        submittedAt: { not: null },
        status: { in: [RequestStatus.PENDING, RequestStatus.APPROVED] },
        ...(excludeClaimId ? { id: { not: excludeClaimId } } : {}),
        ...(window.start || window.end
          ? {
              createdAt: {
                ...(window.start ? { gte: window.start } : {}),
                ...(window.end ? { lte: window.end } : {}),
              },
            }
          : {}),
      },
      select: { items: { select: { category: true, amount: true } } },
    });
    const used: Record<string, number> = {};
    for (const claim of claims) {
      for (const item of claim.items) {
        used[item.category] = (used[item.category] || 0) + Number(item.amount);
      }
    }
    return used;
  }

  /** Validasi plafon kebijakan: resolusi kebijakan scoped + perbandingan kumulatif per periode. */
  private async validatePolicy(
    tenantId: string,
    ctx: {
      id?: string | null;
      employeeId: string;
      departmentId?: string | null;
      entityId?: string | null;
      policyId?: string | null;
    },
    items: { category: string; amount: number }[],
  ) {
    const policy = await this.resolveApplicablePolicy(tenantId, ctx.employeeId, {
      policyId: ctx.policyId ?? null,
      departmentId: ctx.departmentId ?? null,
      entityId: ctx.entityId ?? null,
    });
    if (!policy || !policy.items || policy.items.length === 0) return;

    const claimTotals: Record<string, number> = {};
    for (const item of items) {
      const category = (item as any).category ?? 'OTHER';
      claimTotals[category] = (claimTotals[category] || 0) + Number((item as any).amount ?? 0);
    }

    const window = this.periodWindow(policy.periodType);
    const used = await this.usedByCategory(tenantId, ctx.employeeId, window, ctx.id ?? undefined);

    for (const policyItem of policy.items) {
      const category = policyItem.category;
      const maxPerClaim = Number(policyItem.maxPerClaim);
      const maxPerEmployee = Number(policyItem.maxPerEmployee);

      const perClaim = claimTotals[category] || 0;
      if (maxPerClaim > 0 && perClaim > maxPerClaim) {
        throw new BadRequestException(
          `Kategori ${category} melebihi plafon per klaim (${perClaim} > ${maxPerClaim}).`,
        );
      }

      const priorUsed = used[category] || 0;
      const totalUsed = priorUsed + perClaim;
      if (maxPerEmployee > 0 && totalUsed > maxPerEmployee) {
        const periodeLabel =
          policy.periodType === 'NONE' ? 'secara kumulatif' : `periode ${policy.periodType}`;
        throw new BadRequestException(
          `Kategori ${category} melebihi plafon per karyawan ${periodeLabel} (${totalUsed} > ${maxPerEmployee}; sudah terpakai ${priorUsed}).`,
        );
      }
    }
  }

  private async recalculateTotal(claimId: string) {
    const items = await this.prisma.expenseItem.findMany({ where: { claimId } });
    const total = items.reduce((sum, i) => sum + i.amount.toNumber(), 0);
    await this.prisma.expenseClaim.update({ where: { id: claimId }, data: { totalAmount: total } });
  }

  /** Mulai instance persetujuan berjenjang bila tenant punya workflow aktif
   *  dengan code 'expense-approval' / 'EXPENSE_APPROVAL'. Tanpa definisi → satu langkah. */
  private async startApprovalInstanceIfConfigured(tenantId: string, claimId: string, initiatedBy: string) {
    try {
      const def = await this.prisma.workflowDefinition.findFirst({
        where: { tenantId, code: { in: ['expense-approval', 'EXPENSE_APPROVAL'] }, status: 'ACTIVE' },
        include: { steps: { orderBy: { stepOrder: 'asc' } } },
      });
      if (!def || def.steps.length === 0) return null;
      return await this.prisma.workflowInstance.create({
        data: {
          tenantId,
          workflowDefId: def.id,
          entityType: 'EXPENSE_CLAIM',
          entityId: claimId,
          status: 'PENDING',
          currentStep: 1,
          initiatedBy,
        },
      });
    } catch {
      return null; // engine berjenjang bersifat opsional — jangan gagalkan submit
    }
  }

  /** Petakan user → employee id (untuk cakupan kepala divisi). */
  private async resolveUserEmployeeId(userId: string): Promise<string | null> {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { employeeId: true } });
    if (user?.employeeId) return user.employeeId;
    const emp = await this.prisma.employee.findUnique({ where: { id: userId }, select: { id: true } });
    return emp?.id ?? null;
  }

  /** Divisi acuan klaim: departmentId klaim, fallback employment aktif karyawan. */
  private async resolveApproverDepartment(claim: { employeeId: string; departmentId?: string | null }): Promise<string | null> {
    if (claim.departmentId) return claim.departmentId;
    try {
      const employment: any = await this.prisma.employment.findFirst({
        where: { employeeId: claim.employeeId, endDate: null },
        orderBy: { startDate: 'desc' },
        select: { departmentId: true },
      });
      return employment?.departmentId ?? null;
    } catch {
      return null;
    }
  }

  /** Eligibility approver per langkah workflow.
   *  SPECIFIC_USER/ROLE ketat; DEPARTMENT_HEAD/DIRECT_MANAGER lunak bila kepala
   *  divisi tidak dikonfigurasi (fallback ke permission expense-claims:approve). */
  private async isStepApprover(step: any, approverUserId: string, claim: any): Promise<boolean> {
    switch (step.approverType) {
      case 'SPECIFIC_USER':
        return !!step.approverUserId && step.approverUserId === approverUserId;
      case 'ROLE': {
        if (!step.approverRoleId) return true;
        const link = await this.prisma.userRole.findFirst({
          where: { userId: approverUserId, roleId: step.approverRoleId },
        });
        return !!link;
      }
      case 'DEPARTMENT_HEAD':
      case 'DIRECT_MANAGER': {
        const approverEmployeeId = await this.resolveUserEmployeeId(approverUserId);
        if (!approverEmployeeId) return true;
        const departmentId = await this.resolveApproverDepartment(claim);
        if (!departmentId) return true;
        const dept = await this.prisma.department.findUnique({
          where: { id: departmentId },
          select: { headEmployeeId: true },
        });
        if (!dept?.headEmployeeId) return true;
        return dept.headEmployeeId === approverEmployeeId;
      }
      case 'HR':
      default:
        return true; // PermissionGuard sudah mewajibkan expense-claims:approve
    }
  }

  private resolveStatus(claim: {
    status: string;
    paidAt?: Date | null;
    approvedAt?: Date | null;
    submittedAt?: Date | null;
  }): ExpenseClaimStatus {
    if (claim.paidAt) return ExpenseClaimStatus.PAID;
    if (claim.status === RequestStatus.APPROVED) return ExpenseClaimStatus.APPROVED;
    if (claim.status === RequestStatus.REJECTED) return ExpenseClaimStatus.REJECTED;
    if (claim.status === RequestStatus.CANCELLED) return ExpenseClaimStatus.CANCELLED;
    if (claim.status === RequestStatus.PENDING && claim.submittedAt) return ExpenseClaimStatus.PENDING;
    return ExpenseClaimStatus.DRAFT;
  }

  private enrichStatus<T extends { status: string; paidAt?: Date | null; approvedAt?: Date | null; submittedAt?: Date | null }>(claim: T) {
    return { ...claim, status: this.resolveStatus(claim) } as Omit<T, 'status'> & { status: ExpenseClaimStatus };
  }

  private applyStatusFilter(where: Prisma.ExpenseClaimWhereInput, filterStatus: ExpenseClaimStatus) {
    switch (filterStatus) {
      case ExpenseClaimStatus.DRAFT:
        where.status = RequestStatus.PENDING;
        where.submittedAt = null;
        break;
      case ExpenseClaimStatus.PENDING:
        where.status = RequestStatus.PENDING;
        where.submittedAt = { not: null };
        break;
      case ExpenseClaimStatus.APPROVED:
        where.status = RequestStatus.APPROVED;
        where.paidAt = null;
        break;
      case ExpenseClaimStatus.PAID:
        where.status = RequestStatus.APPROVED;
        where.paidAt = { not: null };
        break;
      case ExpenseClaimStatus.REJECTED:
        where.status = RequestStatus.REJECTED;
        break;
      case ExpenseClaimStatus.CANCELLED:
        where.status = RequestStatus.CANCELLED;
        break;
    }
  }

  async getReceipts(tenantId: string, id: string) {
    const claim = await this.prisma.expenseClaim.findFirst({ where: { id, tenantId } });
    if (!claim) throw new NotFoundException('Expense claim not found');
    return this.prisma.receiptAttachment.findMany({ where: { claimId: claim.id } });
  }

  async getPayment(tenantId: string, id: string) {
    const claim = await this.prisma.expenseClaim.findFirst({ where: { id, tenantId } });
    if (!claim) throw new NotFoundException('Expense claim not found');
    return { paymentMethod: claim.paymentMethod, paymentReference: claim.paymentReference, transferToBank: claim.transferToBank, depositorName: claim.depositorName, transferDate: claim.transferDate };
  }

  async updatePayment(tenantId: string, id: string, data: { paymentMethod?: string; paymentReference?: string; transferToBank?: string; depositorName?: string; transferDate?: string }) {
    const claim = await this.prisma.expenseClaim.findFirst({ where: { id, tenantId } });
    if (!claim) throw new NotFoundException('Expense claim not found');
    if (this.resolveStatus(claim) !== ExpenseClaimStatus.DRAFT) {
      throw new BadRequestException('Only draft claims can update payment detail');
    }
    const updateData: any = {};
    if (data.paymentMethod) updateData.paymentMethod = data.paymentMethod;
    if (data.paymentReference) updateData.paymentReference = data.paymentReference;
    if (data.transferToBank) updateData.transferToBank = data.transferToBank;
    if (data.depositorName) updateData.depositorName = data.depositorName;
    if (data.transferDate) updateData.transferDate = data.transferDate ? new Date(data.transferDate) : undefined;
    if (Object.keys(updateData).length === 0) return this.enrichStatus(claim);
    const updated = await this.prisma.expenseClaim.update({ where: { id }, data: updateData });
    return this.enrichStatus(updated);
  }

  async listPolicies(tenantId: string, isActive?: boolean) {
    const where: any = { tenantId };
    if (isActive !== undefined) where.isActive = isActive;
    return this.prisma.expensePolicy.findMany({
      where,
      include: { items: true },
      orderBy: { effectiveFrom: 'desc' },
    });
  }

  async createPolicy(tenantId: string, dto: CreateExpensePolicyDto) {
    const policy = await this.prisma.expensePolicy.create({
      data: {
        tenantId,
        name: dto.name,
        description: dto.description,
        isValid: true,
        isActive: true,
        departmentId: dto.departmentId ?? null,
        entityId: dto.entityId ?? null,
        positionId: dto.positionId ?? null,
        periodType: (dto.periodType as any) ?? 'NONE',
        eligibleEmployeeIds: dto.eligibleEmployeeIds ?? [],
        effectiveFrom: dto.effectiveFrom ? new Date(dto.effectiveFrom) : null,
        effectiveTo: dto.effectiveTo ? new Date(dto.effectiveTo) : null,
      },
    });
    if (dto.items && dto.items.length > 0) {
      await this.prisma.expensePolicyItem.createMany({
        data: dto.items.map((item) => ({
          policyId: policy.id,
          category: item.category as ExpenseCategory,
          maxPerClaim: item.maxPerClaim ?? 0,
          maxPerEmployee: item.maxPerEmployee ?? 0,
          description: item.description ?? null,
        })),
      });
    }
    return this.prisma.expensePolicy.findUnique({ where: { id: policy.id }, include: { items: true } });
  }

  async updatePolicy(tenantId: string, id: string, dto: UpdateExpensePolicyDto) {
    const policy = await this.prisma.expensePolicy.findFirst({ where: { id, tenantId } });
    if (!policy) throw new NotFoundException('Expense policy not found');

    const data: any = {};
    if (dto.name !== undefined) data.name = dto.name;
    if (dto.description !== undefined) data.description = dto.description;
    if (dto.departmentId !== undefined) data.departmentId = dto.departmentId || null;
    if (dto.entityId !== undefined) data.entityId = dto.entityId || null;
    if (dto.positionId !== undefined) data.positionId = dto.positionId || null;
    if (dto.periodType !== undefined) data.periodType = dto.periodType;
    if (dto.eligibleEmployeeIds !== undefined) data.eligibleEmployeeIds = dto.eligibleEmployeeIds;
    if (dto.effectiveFrom !== undefined) data.effectiveFrom = dto.effectiveFrom ? new Date(dto.effectiveFrom) : null;
    if (dto.effectiveTo !== undefined) data.effectiveTo = dto.effectiveTo ? new Date(dto.effectiveTo) : null;

    await this.prisma.expensePolicy.update({ where: { id }, data });

    if (dto.items) {
      await this.prisma.expensePolicyItem.deleteMany({ where: { policyId: id } });
      if (dto.items.length > 0) {
        await this.prisma.expensePolicyItem.createMany({
          data: dto.items.map((item) => ({
            policyId: id,
            category: item.category as ExpenseCategory,
            maxPerClaim: item.maxPerClaim ?? 0,
            maxPerEmployee: item.maxPerEmployee ?? 0,
            description: item.description ?? null,
          })),
        });
      }
    }

    return this.prisma.expensePolicy.findUnique({ where: { id }, include: { items: true } });
  }

  async togglePolicy(tenantId: string, id: string) {
    const policy = await this.prisma.expensePolicy.findFirst({ where: { id, tenantId } });
    if (!policy) throw new NotFoundException('Expense policy not found');
    return this.prisma.expensePolicy.update({
      where: { id },
      data: { isActive: !policy.isActive },
      include: { items: true },
    });
  }
}
