import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '@common/prisma/prisma.service';
import { assertNotSelfApproval } from '@common/util/approval.util';
import { WorkflowEngineService } from '@modules/shared/workflow/workflow-engine.service';
import { EventBusService } from '@modules/shared/events/event-bus.service';
import { DomainEventType } from '@modules/shared/events/event-registry';
import { paginate, Paginated } from '@common/prisma/pagination.util';
import { Prisma, RequestStatus, Loan } from '@prisma/client';
import { CreateLoanDto } from '../dto/create-loan.dto';
import { LoanFilterDto } from '../dto/loan-filter.dto';

@Injectable()
export class LoanService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly workflow: WorkflowEngineService,
    private readonly eventBus: EventBusService,
  ) {}

  async create(tenantId: string, employeeId: string, dto: CreateLoanDto) {
    if (dto.installmentCount < 1) {
      throw new BadRequestException('Installment count must be at least 1');
    }

    // Kelayakan pengajuan: maksimal 1 pinjaman PENDING per karyawan ...
    const pending = await this.prisma.loan.findFirst({
      where: { tenantId, employeeId, status: RequestStatus.PENDING },
      select: { id: true },
    });
    if (pending) {
      throw new BadRequestException('Karyawan masih memiliki pengajuan pinjaman yang menunggu persetujuan.');
    }

    // ... dan plafon 3x gaji pokok bulanan (bila grade diketahui).
    // Batas 3x adalah kebijakan default yang terdokumentasi; sesuaikan
    // via konfigurasi bila PKB perusahaan berbeda.
    const employment = await this.prisma.employment.findFirst({
      where: { employeeId, isActive: true },
      include: { grade: true },
    });
    const baseSalary = Number((employment?.grade as any)?.level || 0) * 1000000 || 0;
    if (baseSalary > 0 && dto.amount > 3 * baseSalary) {
      throw new BadRequestException(
        `Plafon pinjaman maksimal 3x gaji pokok (Rp ${(3 * baseSalary).toLocaleString('id-ID')}).`,
      );
    }

    const installmentAmount = Math.round((dto.amount / dto.installmentCount) * 100) / 100;

    const loan = await this.prisma.loan.create({
      data: {
        tenantId,
        employeeId,
        amount: dto.amount,
        installmentCount: dto.installmentCount,
        installmentAmount,
        purpose: dto.purpose,
        remainingBalance: dto.amount,
        startDeductionFrom: dto.startDeductionFrom,
        status: RequestStatus.PENDING,
        notes: dto.notes,
      },
      include: { employee: { select: { id: true, employeeId: true, fullName: true } } },
    });

    return loan;
  }

  async findAll(tenantId: string, filters: LoanFilterDto): Promise<Loan[] | Paginated<Loan>> {
    const where: Prisma.LoanWhereInput = { tenantId };

    if (filters.employeeId) {
      where.employeeId = filters.employeeId;
    }

    if (filters.status) {
      where.status = filters.status;
    }

    const term = filters.q ?? (filters as any).search;
    if (term) {
      where.OR = [
        { employee: { fullName: { contains: term, mode: 'insensitive' } } },
        { employee: { employeeId: { contains: term, mode: 'insensitive' } } },
      ];
    }

    return paginate(
      this.prisma.loan,
      {
        where,
        include: {
          employee: { select: { id: true, employeeId: true, fullName: true } },
          _count: { select: { installments: true } },
        },
        orderBy: { createdAt: 'desc' },
      },
      filters.page,
      filters.limit,
    );
  }

  async findOne(tenantId: string, id: string) {
    const loan = await this.prisma.loan.findFirst({
      where: { id, tenantId },
      include: {
        employee: { select: { id: true, employeeId: true, fullName: true } },
        installments: { orderBy: { createdAt: 'asc' } },
      },
    });

    if (!loan) {
      throw new NotFoundException('Loan not found');
    }

    return loan;
  }

  async approve(tenantId: string, id: string, approverId: string, notes?: string) {
    const loan = await this.findOne(tenantId, id);

    await assertNotSelfApproval(this.prisma, approverId, loan.employeeId);

    const transition = this.workflow.transition('loan', loan.status, 'APPROVE');

    // FR-05 / BR-02: validate installment capacity against net salary before approval.
    const latestPayslip = await this.prisma.payslip.findFirst({
      where: { employeeId: loan.employeeId, tenantId },
      orderBy: { createdAt: 'desc' },
    });
    if (latestPayslip) {
      const netPay = latestPayslip.netPay.toNumber();
      const maxInstallment = Math.round(netPay * 0.3 * 100) / 100;

      // Sum existing active loan installments for this employee.
      const activeLoans = await this.prisma.loan.findMany({
        where: { employeeId: loan.employeeId, tenantId, status: 'APPROVED' },
      });
      let existingTotal = 0;
      for (const al of activeLoans) {
        existingTotal += al.installmentAmount.toNumber();
      }

      if (loan.installmentAmount.toNumber() > maxInstallment) {
        throw new BadRequestException(
          `Installment amount exceeds 30% of net salary (BR-02). Max allowed: ${maxInstallment}`,
        );
      }

      if (existingTotal + loan.installmentAmount.toNumber() > maxInstallment) {
        throw new BadRequestException(
          `Total installment amount (existing + new) exceeds 30% of net salary (BR-02)`,
        );
      }
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const upd = await tx.loan.update({
        where: { id },
        data: {
          status: transition.to as RequestStatus,
          approvedBy: approverId,
          approvedAt: new Date(),
          notes: notes || loan.notes,
        },
        include: {
          employee: { select: { id: true, employeeId: true, fullName: true } },
        },
      });

      await this.generateInstallments(tenantId, id, upd.installmentCount, upd.installmentAmount.toNumber());

      // Publish LOAN_DISBURSED (contract event) — inside transaction via Outbox.
      await this.eventBus.publishTypedViaOutbox(DomainEventType.LOAN_DISBURSED, {
        loanId: id,
        employeeId: loan.employeeId,
        amount: loan.amount.toNumber(),
        tenantId,
      }, { aggregateId: id, tenantId, userId: approverId }, tx);

      const installments = await tx.loanInstallment.findMany({ where: { loanId: id }, orderBy: { periodName: 'asc' } });
      for (const inst of installments) {
        await this.eventBus.publishTypedViaOutbox(DomainEventType.LOAN_INSTALLMENT_DUE, {
          employeeId: loan.employeeId,
          loanId: id,
          period: inst.periodName,
          installmentAmount: inst.amount.toNumber(),
          remainingBalance: upd.remainingBalance.toNumber(),
          tenantId,
        }, { aggregateId: inst.id, tenantId, userId: approverId }, tx);
      }

      // Re-fetch with installments for the return.
      return tx.loan.findUnique({
        where: { id },
        include: {
          employee: { select: { id: true, employeeId: true, fullName: true } },
          installments: { orderBy: { createdAt: 'asc' } },
        },
      });
    });

    return updated;
  }

  async reject(tenantId: string, id: string, approverId: string, reason: string) {
    const loan = await this.findOne(tenantId, id);

    await assertNotSelfApproval(this.prisma, approverId, loan.employeeId);

    if (!reason) {
      throw new BadRequestException('Rejection reason is required');
    }

    const transition = this.workflow.transition('loan', loan.status, 'REJECT');

    return this.prisma.loan.update({
      where: { id },
      data: {
        status: transition.to as RequestStatus,
        approvedBy: approverId,
        approvedAt: new Date(),
        notes: reason,
      },
      include: {
        employee: { select: { id: true, employeeId: true, fullName: true } },
      },
    });
  }

  async getInstallments(tenantId: string, id: string) {
    const loan = await this.findOne(tenantId, id);
    return loan.installments;
  }

  async getAmortizationSchedule(tenantId: string, id: string) {
    const loan = await this.findOne(tenantId, id);

    const totalAmount = loan.amount.toNumber();
    const installmentAmount = loan.installmentAmount.toNumber();
    const count = loan.installmentCount;

    const schedule = [];
    let remaining = totalAmount;

    for (let i = 1; i <= count; i++) {
      const isLast = i === count;
      const amt = isLast ? remaining : installmentAmount;
      remaining = isLast ? 0 : Math.round((remaining - installmentAmount) * 100) / 100;

      const installment = loan.installments.find((inst) => {
        const match = inst.periodName === `Installment #${i}`;
        return match;
      });

      schedule.push({
        installmentNumber: i,
        amount: amt,
        remainingBalance: remaining,
        status: installment?.status || 'PENDING',
        paidAt: installment?.paidAt || null,
        periodName: installment?.periodName || `Installment #${i}`,
      });
    }

    return { loan, schedule };
  }

  /**
   * Laporan pinjaman (mirroring Talenta "monitor pinjaman"):
   * daftar pinjaman + progres cicilan + sisa kewajiban, plus total agregat.
   */
  async getReport(tenantId: string) {
    const loans = await this.prisma.loan.findMany({
      where: { tenantId },
      include: {
        employee: { select: { id: true, employeeId: true, fullName: true } },
        installments: { orderBy: { createdAt: 'asc' } },
      },
      orderBy: { createdAt: 'desc' },
    });

    const rows = loans.map((l) => {
      const paidCount = l.installments.filter((i) => i.status === 'PAID').length;
      const next = l.installments.find((i) => i.status === 'PENDING');
      return {
        id: l.id,
        employeeId: l.employee?.employeeId ?? l.employeeId,
        employeeName: l.employee?.fullName ?? '',
        purpose: l.purpose ?? '',
        amount: Number(l.amount),
        installmentCount: l.installmentCount,
        installmentAmount: Number(l.installmentAmount),
        paidInstallments: paidCount,
        pendingInstallments: l.installmentCount - paidCount,
        remainingBalance: Number(l.remainingBalance),
        status: String(l.status),
        startDeductionFrom: l.startDeductionFrom ?? '',
        nextInstallmentPeriod: next?.periodName ?? '',
        nextInstallmentAmount: next ? Number(next.amount) : 0,
        approvedAt: l.approvedAt ?? null,
        createdAt: l.createdAt,
      };
    });

    const active = rows.filter((r) => r.status === 'APPROVED');
    return {
      generatedAt: new Date().toISOString(),
      totals: {
        totalLoans: rows.length,
        activeCount: active.length,
        totalDisbursed: active.reduce((s, r) => s + r.amount, 0),
        totalOutstanding: active.reduce((s, r) => s + r.remainingBalance, 0),
        pendingInstallments: rows.reduce((s, r) => s + r.pendingInstallments, 0),
      },
      loans: rows,
    };
  }

  /** Ekspor laporan pinjaman ke CSV (Excel-compatible). */
  async exportReportCsv(tenantId: string): Promise<string> {
    const report = await this.getReport(tenantId);
    const escape = (v: unknown): string => {
      const s = v == null ? '' : String(v);
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };

    const header = [
      'NIK',
      'Nama Karyawan',
      'Tujuan',
      'Jumlah Pinjaman',
      'Tenor (x cicilan)',
      'Per Cicilan',
      'Cicilan Dibayar',
      'Sisa Kewajiban',
      'Status',
      'Mulai Potong',
      'Cicilan Berikutnya',
      'Jumlah Cicilan Berikutnya',
      'Disetujui Pada',
    ];
    const lines = [header.join(',')];
    for (const r of report.loans) {
      lines.push(
        [
          r.employeeId,
          r.employeeName,
          r.purpose,
          r.amount,
          r.installmentCount,
          r.installmentAmount,
          r.paidInstallments,
          r.remainingBalance,
          r.status,
          r.startDeductionFrom,
          r.nextInstallmentPeriod,
          r.nextInstallmentAmount,
          r.approvedAt ? new Date(r.approvedAt).toISOString().slice(0, 10) : '',
        ]
          .map((v) => escape(v))
          .join(','),
      );
    }
    return lines.join('\n');
  }

  private async generateInstallments(tenantId: string, loanId: string, count: number, baseAmount: number) {
    const existing = await this.prisma.loanInstallment.findMany({ where: { loanId, loan: { tenantId } } });
    if (existing.length > 0) return;

    const loan = await this.prisma.loan.findUnique({ where: { id: loanId, tenantId } });
    if (!loan) return;

    const totalAmount = loan.amount.toNumber();
    let remaining = totalAmount;

    for (let i = 1; i <= count; i++) {
      const isLast = i === count;
      const amount = isLast ? remaining : baseAmount;
      remaining = isLast ? 0 : Math.round((remaining - baseAmount) * 100) / 100;

      await this.prisma.loanInstallment.create({
        data: {
          loanId,
          periodName: `Installment #${i}`,
          amount,
          status: 'PENDING',
        },
      });
    }
  }
}
