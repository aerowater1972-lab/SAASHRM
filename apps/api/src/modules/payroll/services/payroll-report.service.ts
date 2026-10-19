import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '@common/prisma/prisma.service';

// Tipe komponen yang masuk kategori POTONGAN (mirror payslip.service).
const DEDUCTION_TYPES = ['DEDUCTION', 'BPJS_KES', 'BPJS_KET', 'PPH21', 'LOAN'] as const;

export interface PayrollOverviewOptions {
  runId?: string;
  year?: number;
}

interface ComponentColumn {
  componentId: string;
  name: string;
  code: string;
  type: string;
}

/**
 * Payroll Report — laporan & analisis payroll (mirroring Talenta payroll report):
 * - dasbor komprehensif: total pengeluaran, breakdown komponen biaya gaji,
 *   tren lintas periode, gaji per jabatan, reimbursement/lembur/pinjaman;
 * - ekspor detail payroll per run ke CSV (Excel-compatible).
 */
@Injectable()
export class PayrollReportService {
  constructor(private readonly prisma: PrismaService) {}

  private csvEscape(v: unknown): string {
    const s = v == null ? '' : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }

  /** Kolom dinamis komponen yang dipakai pada satu run. */
  private async resolveComponentColumns(tenantId: string, runId: string): Promise<ComponentColumn[]> {
    const items = await this.prisma.payrollItem.findMany({
      where: { payslip: { runId, tenantId } },
      select: { componentId: true },
      distinct: ['componentId'],
    });
    const ids = items.map((i) => i.componentId);
    const components = await this.prisma.payrollComponent.findMany({
      where: { id: { in: ids }, tenantId },
      select: { id: true, name: true, code: true, type: true },
    });
    return components
      .map((c) => ({ componentId: c.id, name: c.name, code: c.code, type: String(c.type) }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  /**
   * Detail payroll per karyawan untuk satu run — dipakai ekspor CSV.
   * Satu baris per payslip: identitas, gaji pokok, kolom per komponen
   * (pendapatan & potongan), gross/potongan/net.
   */
  async exportRunCsv(tenantId: string, runId: string): Promise<{ csv: string; runName: string }> {
    const run = await this.prisma.payrollRun.findFirst({
      where: { id: runId, tenantId },
      include: { period: { select: { name: true } } },
    });
    if (!run) throw new NotFoundException('Payroll run not found');

    const columns = await this.resolveComponentColumns(tenantId, runId);
    const earningCols = columns.filter((c) => !(DEDUCTION_TYPES as readonly string[]).includes(c.type));
    const deductionCols = columns.filter((c) => (DEDUCTION_TYPES as readonly string[]).includes(c.type));

    const payslips = await this.prisma.payslip.findMany({
      where: { runId, tenantId },
      include: {
        employee: {
          select: {
            employeeId: true,
            fullName: true,
            employments: {
              where: { isActive: true },
              orderBy: { startDate: 'desc' },
              take: 1,
              select: {
                position: { select: { name: true } },
                department: { select: { name: true } },
              },
            },
          },
        },
        items: { select: { componentId: true, amount: true } },
      },
      orderBy: { createdAt: 'asc' },
    });

    const header = [
      'NIK',
      'Nama Karyawan',
      'Jabatan',
      'Divisi',
      'Gaji Pokok',
      ...earningCols.map((c) => c.name),
      'Total Pendapatan (Gross)',
      ...deductionCols.map((c) => c.name),
      'Total Potongan',
      'Take Home Pay (Net)',
      'Status Slip',
    ];

    const lines = [header.join(',')];
    for (const p of payslips) {
      const byComponent = new Map<string, number>();
      for (const item of p.items) {
        byComponent.set(item.componentId, Number(item.amount));
      }
      const emp = p.employee as any;
      const employment = emp?.employments?.[0];
      lines.push(
        [
          emp?.employeeId,
          emp?.fullName,
          employment?.position?.name ?? '',
          employment?.department?.name ?? '',
          Number(p.baseSalary),
          ...earningCols.map((c) => byComponent.get(c.componentId) ?? 0),
          Number(p.grossPay),
          ...deductionCols.map((c) => byComponent.get(c.componentId) ?? 0),
          Number(p.totalDeductions),
          Number(p.netPay),
          p.status,
        ]
          .map((v) => this.csvEscape(v))
          .join(','),
      );
    }

    return { csv: lines.join('\n'), runName: run.name };
  }

  /**
   * Overview komprehensif untuk dasbor payroll report:
   * ringkasan run terpilih, breakdown komponen, gaji per jabatan,
   * tren run, plus pengeluaran terkait: reimbursement, lembur, pinjaman.
   */
  async getOverview(tenantId: string, opts: PayrollOverviewOptions) {
    const year = opts.year && opts.year > 0 ? opts.year : new Date().getFullYear();
    const yearStart = new Date(Date.UTC(year, 0, 1));
    const yearEnd = new Date(Date.UTC(year + 1, 0, 1));

    // ---- Run terpilih: runId eksplisit, atau run terakhir yang masih relevan ----
    const run = await this.prisma.payrollRun.findFirst({
      where: opts.runId ? { id: opts.runId, tenantId } : { tenantId },
      orderBy: opts.runId ? undefined : { updatedAt: 'desc' },
      include: { period: { select: { name: true, startDate: true, endDate: true } } },
    });
    if (!run) throw new NotFoundException('Belum ada payroll run untuk tenant ini');

    // ---- Tren run (12 terakhir) ----
    const recentRuns = await this.prisma.payrollRun.findMany({
      where: { tenantId },
      orderBy: { createdAt: 'desc' },
      take: 12,
      include: {
        period: { select: { name: true } },
        payslips: { select: { grossPay: true, totalDeductions: true, netPay: true } },
      },
    });
    const trend = recentRuns.map((r: any) => ({
      id: r.id,
      name: r.name,
      status: String(r.status),
      periodName: r.period?.name ?? '',
      headcount: r.payslips.length,
      gross: r.payslips.reduce((s: number, p: any) => s + Number(p.grossPay), 0),
      deductions: r.payslips.reduce((s: number, p: any) => s + Number(p.totalDeductions), 0),
      net: r.payslips.reduce((s: number, p: any) => s + Number(p.netPay), 0),
    }));

    // ---- Ringkasan run terpilih + breakdown komponen ----
    const payslips = await this.prisma.payslip.findMany({
      where: { runId: run.id, tenantId },
      select: {
        baseSalary: true,
        grossPay: true,
        totalDeductions: true,
        netPay: true,
        employee: {
          select: {
            fullName: true,
            employments: {
              where: { isActive: true },
              orderBy: { startDate: 'desc' },
              take: 1,
              select: { position: { select: { name: true } } },
            },
          },
        },
        items: { select: { componentId: true, amount: true } },
      },
    });

    const componentIds = Array.from(new Set(payslips.flatMap((p) => p.items.map((i) => i.componentId))));
    const componentDefs = await this.prisma.payrollComponent.findMany({
      where: { id: { in: componentIds }, tenantId },
      select: { id: true, name: true, type: true },
    });
    const compById = new Map(componentDefs.map((c) => [c.id, c]));

    const componentTotals = new Map<string, { name: string; type: string; total: number }>();
    for (const p of payslips) {
      for (const item of p.items) {
        const def = compById.get(item.componentId);
        const cur = componentTotals.get(item.componentId) ?? {
          name: def?.name ?? item.componentId,
          type: String(def?.type ?? 'EARNING'),
          total: 0,
        };
        cur.total += Number(item.amount);
        componentTotals.set(item.componentId, cur);
      }
    }

    const grossTotal = payslips.reduce((s, p) => s + Number(p.grossPay), 0);
    const deductionTotal = payslips.reduce((s, p) => s + Number(p.totalDeductions), 0);
    const bpjsTotal = payslips.reduce(
      (s, p) =>
        s +
        p.items
          .filter((i) => ['BPJS_KES', 'BPJS_KET'].includes(String(compById.get(i.componentId)?.type)))
          .reduce((t, i) => t + Number(i.amount), 0),
      0,
    );
    const pph21Total = payslips.reduce(
      (s, p) =>
        s +
        p.items
          .filter((i) => String(compById.get(i.componentId)?.type) === 'PPH21')
          .reduce((t, i) => t + Number(i.amount), 0),
      0,
    );

    const components = Array.from(componentTotals.values())
      .map((c) => ({
        name: c.name,
        type: c.type,
        total: c.total,
        shareOfGross: grossTotal > 0 ? Number(((c.total / grossTotal) * 100).toFixed(2)) : 0,
        isDeduction: (DEDUCTION_TYPES as readonly string[]).includes(c.type),
      }))
      .sort((a, b) => b.total - a.total);

    // ---- Gaji berdasarkan jabatan ----
    const positionMap = new Map<string, { position: string; headcount: number; totalGross: number }>();
    for (const p of payslips) {
      const positionName = (p.employee as any)?.employments?.[0]?.position?.name ?? 'Tanpa Jabatan';
      const cur = positionMap.get(positionName) ?? { position: positionName, headcount: 0, totalGross: 0 };
      cur.headcount += 1;
      cur.totalGross += Number(p.grossPay);
      positionMap.set(positionName, cur);
    }
    const positions = Array.from(positionMap.values())
      .map((p) => ({ ...p, avgGross: p.headcount > 0 ? Math.round(p.totalGross / p.headcount) : 0 }))
      .sort((a, b) => b.totalGross - a.totalGross);

    // ---- Reimbursement (klaim yang sudah dibayar pada tahun berjalan) ----
    // Catatan: "PAID" adalah status enrich (paidAt terisi), bukan nilai kolom
    // status DB (RequestStatus) — agregasi langsung ke paidAt per tahun.
    const reimbursementAgg = await this.prisma.expenseClaim.aggregate({
      where: {
        tenantId,
        paidAt: { gte: yearStart, lt: yearEnd },
      },
      _sum: { totalAmount: true },
      _count: { id: true },
    });

    // ---- Lembur (menit payable pada tahun berjalan) ----
    const overtimeAgg = await this.prisma.overtimeRecord.aggregate({
      where: { tenantId, date: { gte: yearStart, lt: yearEnd } },
      _sum: { payableMinutes: true },
      _count: { id: true },
    });

    // ---- Pinjaman aktif & sisa cicilan ----
    const [activeLoanCount, loanAgg, pendingInstallments] = await Promise.all([
      this.prisma.loan.count({ where: { tenantId, status: 'APPROVED' as any } }),
      this.prisma.loan.aggregate({
        where: { tenantId, status: 'APPROVED' as any },
        _sum: { remainingBalance: true, amount: true },
      }),
      this.prisma.loanInstallment.count({
        where: { status: 'PENDING', loan: { tenantId } },
      }),
    ]);

    return {
      generatedAt: new Date().toISOString(),
      year,
      run: {
        id: run.id,
        name: run.name,
        status: String(run.status),
        periodName: run.period?.name ?? '',
        periodStart: run.period?.startDate ?? null,
        periodEnd: run.period?.endDate ?? null,
      },
      totals: {
        headcount: payslips.length,
        baseSalaryTotal: payslips.reduce((s, p) => s + Number(p.baseSalary), 0),
        grossTotal,
        deductionTotal,
        netTotal: payslips.reduce((s, p) => s + Number(p.netPay), 0),
        bpjsTotal,
        pph21Total,
      },
      components,
      positions,
      trend,
      reimbursement: {
        year,
        paidCount: reimbursementAgg._count.id ?? 0,
        paidTotal: Number(reimbursementAgg._sum.totalAmount ?? 0),
      },
      overtime: {
        year,
        recordCount: overtimeAgg._count.id ?? 0,
        payableMinutes: overtimeAgg._sum.payableMinutes ?? 0,
        payableHours: Number(((overtimeAgg._sum.payableMinutes ?? 0) / 60).toFixed(1)),
      },
      loans: {
        activeCount: activeLoanCount,
        totalOutstanding: Number(loanAgg._sum.remainingBalance ?? 0),
        totalDisbursed: Number(loanAgg._sum.amount ?? 0),
        pendingInstallments,
      },
    };
  }
}
