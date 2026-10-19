'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useRuns, usePayrollOverview } from '@/lib/hooks/payroll';
import { exportRunPayrollCsv } from '@/lib/api/payroll';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table';
import { TableSkeleton, ErrorState, EmptyState } from '@/components/ui/data-states';
import { Download, DollarSign, Users, TrendingDown, Wallet } from 'lucide-react';

const subPages = [
  { href: '/payroll', label: 'Payroll Periods' },
  { href: '/payroll/components', label: 'Components' },
  { href: '/payroll/tax', label: 'Tax Config' },
  { href: '/payroll/bpjs', label: 'BPJS Config' },
  { href: '/payroll/salary-components', label: 'Salary Components' },
  { href: '/payroll/bank-transfers', label: 'Bank Transfers' },
  { href: '/payroll/reports', label: 'Reports', exact: true },
];

const statusVariant: Record<string, 'success' | 'warning' | 'info' | 'secondary' | 'destructive'> = {
  DRAFT: 'secondary',
  PROCESSING: 'warning',
  COMPLETED: 'success',
  APPROVED: 'info',
  LOCKED: 'info',
  CANCELLED: 'destructive',
};

const rp = (n: unknown) => `Rp ${Number(n || 0).toLocaleString('id-ID')}`;

/**
 * Payroll Report — dasbor laporan payroll (gap vs Talenta):
 * total pengeluaran, breakdown komponen biaya gaji, tren 12 periode,
 * gaji per jabatan, reimbursement/lembur/pinjaman, dan ekspor CSV.
 */
export default function PayrollReportsPage() {
  const pathname = usePathname();
  const [runId, setRunId] = useState<string>('');
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState('');

  const { data: runsData } = useRuns({ page: 1, limit: 24 } as any);
  const runs = (runsData?.data ?? []) as any[];

  const { data, isLoading, error, refetch } = usePayrollOverview(runId ? { runId } : undefined);
  const overview = data;

  async function handleExport() {
    const targetRunId = runId || overview?.run?.id;
    if (!targetRunId) return;
    setExporting(true);
    setExportError('');
    try {
      const blob = await exportRunPayrollCsv(targetRunId);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `payroll-report-${(overview?.run?.name ?? targetRunId).replace(/[^a-zA-Z0-9_-]+/g, '-').toLowerCase()}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e: any) {
      setExportError(e?.message || 'Gagal mengekspor laporan payroll');
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* Sub-navigation */}
      <div className="flex gap-1 border-b pb-2 overflow-x-auto">
        {subPages.map((p) => {
          const isActive = p.exact ? pathname === p.href : pathname.startsWith(p.href);
          return (
            <Link
              key={p.href}
              href={p.href}
              className={`whitespace-nowrap px-3 py-1.5 text-sm font-medium rounded-t-md no-underline transition-colors ${
                isActive
                  ? 'bg-card text-foreground border border-b-0 border-border'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {p.label}
            </Link>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Payroll Report</h1>
          <p className="text-sm text-muted-foreground">
            Laporan & analisis payroll: pengeluaran, komponen biaya gaji, tren, dan ekspor
          </p>
        </div>
        <div className="flex items-center gap-2">
          <select
            className="border rounded-md px-2 py-1.5 text-sm bg-background"
            value={runId}
            onChange={(e) => setRunId(e.target.value)}
            aria-label="Pilih payroll run"
          >
            <option value="">Run terakhir</option>
            {runs.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name} {r.status ? `(${r.status})` : ''}
              </option>
            ))}
          </select>
          <Button size="sm" onClick={handleExport} disabled={exporting || !overview}>
            <Download className="mr-2 h-4 w-4" />
            {exporting ? 'Mengekspor…' : 'Ekspor Detail (CSV)'}
          </Button>
        </div>
      </div>

      {exportError && <div className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">{exportError}</div>}

      {isLoading && <TableSkeleton rows={5} columns={6} />}
      {error && (
        <ErrorState
          message={error instanceof Error ? error.message : 'Gagal memuat laporan payroll'}
          onRetry={() => refetch()}
        />
      )}

      {!isLoading && !error && !overview && (
        <EmptyState
          title="Belum ada data payroll"
          description="Jalankan payroll terlebih dahulu untuk melihat laporan."
        />
      )}

      {overview && (
        <>
          {/* Ringkasan run terpilih */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardContent className="p-4">
                <div className="flex items-center gap-2">
                  <Wallet className="h-4 w-4 text-muted-foreground" />
                  <p className="text-xs text-muted-foreground">Take Home Pay (Net)</p>
                </div>
                <p className="mt-1 text-xl font-bold">{rp(overview.totals.netTotal)}</p>
                <p className="text-xs text-muted-foreground mt-1">
                  {overview.run.name} · {overview.run.periodName || '-'}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="flex items-center gap-2">
                  <DollarSign className="h-4 w-4 text-muted-foreground" />
                  <p className="text-xs text-muted-foreground">Total Gross</p>
                </div>
                <p className="mt-1 text-xl font-bold">{rp(overview.totals.grossTotal)}</p>
                <p className="text-xs text-muted-foreground mt-1">
                  Gaji pokok {rp(overview.totals.baseSalaryTotal)}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="flex items-center gap-2">
                  <TrendingDown className="h-4 w-4 text-muted-foreground" />
                  <p className="text-xs text-muted-foreground">Total Potongan</p>
                </div>
                <p className="mt-1 text-xl font-bold">{rp(overview.totals.deductionTotal)}</p>
                <p className="text-xs text-muted-foreground mt-1">
                  BPJS {rp(overview.totals.bpjsTotal)} · PPh21 {rp(overview.totals.pph21Total)}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="flex items-center gap-2">
                  <Users className="h-4 w-4 text-muted-foreground" />
                  <p className="text-xs text-muted-foreground">Karyawan Digaji</p>
                </div>
                <p className="mt-1 text-xl font-bold">{overview.totals.headcount}</p>
                <p className="text-xs text-muted-foreground mt-1">
                  Status:{' '}
                  <Badge variant={statusVariant[overview.run.status] || 'secondary'}>
                    {overview.run.status}
                  </Badge>
                </p>
              </CardContent>
            </Card>
          </div>

          {/* Pengeluaran terkait: reimbursement, lembur, pinjaman */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground">Reimbursement Dibayar ({overview.reimbursement.year})</p>
                <p className="mt-1 text-lg font-bold">{rp(overview.reimbursement.paidTotal)}</p>
                <p className="text-xs text-muted-foreground mt-1">{overview.reimbursement.paidCount} klaim</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground">Lembur Dibayarkan ({overview.overtime.year})</p>
                <p className="mt-1 text-lg font-bold">{overview.overtime.payableHours} jam</p>
                <p className="text-xs text-muted-foreground mt-1">{overview.overtime.recordCount} rekaman</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground">Pinjaman Aktif</p>
                <p className="mt-1 text-lg font-bold">{overview.loans.activeCount}</p>
                <p className="text-xs text-muted-foreground mt-1">
                  {overview.loans.pendingInstallments} cicilan menunggu potong
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground">Sisa Kewajiban Pinjaman</p>
                <p className="mt-1 text-lg font-bold">{rp(overview.loans.totalOutstanding)}</p>
                <p className="text-xs text-muted-foreground mt-1">
                  Total dicairkan {rp(overview.loans.totalDisbursed)}
                </p>
              </CardContent>
            </Card>
          </div>

          {/* Breakdown komponen biaya gaji + gaji per jabatan */}
          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base">Komponen Biaya Gaji ({overview.run.name})</CardTitle>
              </CardHeader>
              <CardContent>
                {overview.components.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Belum ada komponen pada run ini.</p>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Komponen</TableHead>
                        <TableHead>Jenis</TableHead>
                        <TableHead className="text-right">Total</TableHead>
                        <TableHead className="text-right">% Gross</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {overview.components.map((c) => (
                        <TableRow key={`${c.name}-${c.type}`}>
                          <TableCell className="font-medium">{c.name}</TableCell>
                          <TableCell>
                            <Badge variant={c.isDeduction ? 'destructive' : 'secondary'}>{c.type}</Badge>
                          </TableCell>
                          <TableCell className="text-right">{rp(c.total)}</TableCell>
                          <TableCell className="text-right">{c.shareOfGross}%</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base">Gaji Berdasarkan Jabatan</CardTitle>
              </CardHeader>
              <CardContent>
                {overview.positions.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Belum ada data jabatan.</p>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Jabatan</TableHead>
                        <TableHead className="text-right">Karyawan</TableHead>
                        <TableHead className="text-right">Rata-rata Gross</TableHead>
                        <TableHead className="text-right">Total Gross</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {overview.positions.map((p) => (
                        <TableRow key={p.position}>
                          <TableCell className="font-medium">{p.position}</TableCell>
                          <TableCell className="text-right">{p.headcount}</TableCell>
                          <TableCell className="text-right">{rp(p.avgGross)}</TableCell>
                          <TableCell className="text-right">{rp(p.totalGross)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Tren payroll 12 run terakhir */}
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Tren Payroll (12 Periode Terakhir)</CardTitle>
            </CardHeader>
            <CardContent>
              {overview.trend.length === 0 ? (
                <p className="text-sm text-muted-foreground">Belum ada payroll run.</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Run</TableHead>
                      <TableHead>Periode</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Karyawan</TableHead>
                      <TableHead className="text-right">Gross</TableHead>
                      <TableHead className="text-right">Potongan</TableHead>
                      <TableHead className="text-right">Net</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {overview.trend.map((r) => (
                      <TableRow key={r.id}>
                        <TableCell className="font-medium">
                          <Link href={`/payroll/${r.id}`} className="text-foreground underline underline-offset-4">
                            {r.name}
                          </Link>
                        </TableCell>
                        <TableCell>{r.periodName}</TableCell>
                        <TableCell>
                          <Badge variant={statusVariant[r.status] || 'secondary'}>{r.status}</Badge>
                        </TableCell>
                        <TableCell className="text-right">{r.headcount}</TableCell>
                        <TableCell className="text-right">{rp(r.gross)}</TableCell>
                        <TableCell className="text-right">{rp(r.deductions)}</TableCell>
                        <TableCell className="text-right">{rp(r.net)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
