'use client';

import { useState, useMemo } from 'react';
import Link from 'next/link';
import {
  useLeaveRequests,
  useLeaveBalances,
  useApproveLeaveRequest,
  useRejectLeaveRequest,
  useBulkApproveLeaveRequests,
  useLeaveTypes,
} from '@/lib/hooks/leave';
import { exportLeaveRequestsCsv } from '@/lib/api/leave';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table';
import { TableSkeleton, ErrorState, EmptyState } from '@/components/ui/data-states';
import { Plus, Search, CalendarDays, Download, CheckSquare, UserPlus, Coins, Building2 } from 'lucide-react';

const statusVariant: Record<string, 'success' | 'warning' | 'destructive' | 'secondary'> = {
  PENDING: 'warning',
  APPROVED: 'success',
  REJECTED: 'destructive',
  CANCELLED: 'secondary',
};

export default function LeavesPage() {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  // P2(o): filter status, jenis cuti, dan rentang tanggal.
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [typeFilter, setTypeFilter] = useState<string>('ALL');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  // P2(i): seleksi bulk approve.
  const [selected, setSelected] = useState<string[]>([]);
  const [exporting, setExporting] = useState(false);
  const [actionError, setActionError] = useState('');

  const { data: leaveTypes = [] } = useLeaveTypes();

  const listParams = useMemo(
    () => ({
      page,
      limit: 20,
      q: search || undefined,
      status: statusFilter !== 'ALL' ? statusFilter : undefined,
      leaveTypeId: typeFilter !== 'ALL' ? typeFilter : undefined,
      startDate: dateFrom || undefined,
      endDate: dateTo || undefined,
    }),
    [page, search, statusFilter, typeFilter, dateFrom, dateTo],
  );

  const { data: requestsData, isLoading, error, refetch } = useLeaveRequests(listParams);
  const { data: balances = [], error: balError } = useLeaveBalances();

  const approveMutation = useApproveLeaveRequest();
  const rejectMutation = useRejectLeaveRequest();
  const bulkApproveMutation = useBulkApproveLeaveRequests();

  const requests = requestsData?.data ?? [];
  const total = requestsData?.meta?.total ?? 0;
  const errorMessage = error instanceof Error ? error.message : (balError instanceof Error ? balError.message : '');

  // Baris PENDING yang bisa dicentang untuk bulk approve.
  const pendingIds = useMemo(
    () => requests.filter((r: any) => r.status === 'PENDING').map((r: any) => r.id),
    [requests],
  );
  const allSelected = pendingIds.length > 0 && pendingIds.every((id) => selected.includes(id));

  function toggleSelect(id: string) {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }
  function toggleSelectAll() {
    setSelected(allSelected ? [] : pendingIds);
  }
  function resetFilters() {
    setSearch(''); setStatusFilter('ALL'); setTypeFilter('ALL'); setDateFrom(''); setDateTo(''); setPage(1);
  }

  async function handleExport() {
    setExporting(true); setActionError('');
    try {
      const blob = await exportLeaveRequestsCsv({
        q: search || undefined,
        status: statusFilter !== 'ALL' ? statusFilter : undefined,
        startDate: dateFrom || undefined,
        endDate: dateTo || undefined,
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `leave-requests-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (e: any) {
      setActionError(e?.message || 'Gagal mengekspor CSV');
    } finally {
      setExporting(false);
    }
  }

  function handleBulkApprove() {
    if (selected.length === 0) return;
    setActionError('');
    bulkApproveMutation.mutate(
      { ids: selected },
      {
        onSuccess: (res) => {
          setSelected([]);
          if (res.failed.length > 0) {
            setActionError(`${res.approved.length} disetujui, ${res.failed.length} gagal: ${res.failed.map((f) => f.error).join('; ')}`);
          }
          refetch();
        },
        onError: (e: any) => setActionError(e?.message || 'Gagal melakukan bulk approve'),
      },
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Cuti</h1>
          <p className="text-sm text-muted-foreground">Kelola pengajuan cuti dan saldo cuti karyawan</p>
        </div>
        <div className="flex gap-2">
          <Link href="/leaves/delegations">
            <Button variant="outline">
              <UserPlus className="mr-2 h-4 w-4" />
              Delegasi
            </Button>
          </Link>
          <Link href="/leaves/encashment">
            <Button variant="outline">
              <Coins className="mr-2 h-4 w-4" />
              Encashment
            </Button>
          </Link>
          <Link href="/leaves/type-assignments">
            <Button variant="outline">
              <Building2 className="mr-2 h-4 w-4" />
              Assignment Unit
            </Button>
          </Link>
          <Link href="/leaves/team-calendar">
            <Button variant="outline">
              <CalendarDays className="mr-2 h-4 w-4" />
              Kalender Tim
            </Button>
          </Link>
          <Button variant="outline" onClick={handleExport} disabled={exporting}>
            <Download className="mr-2 h-4 w-4" />
            {exporting ? 'Mengekspor…' : 'Export CSV'}
          </Button>
          <Link href="/leaves/new">
            <Button>
              <Plus className="mr-2 h-4 w-4" />
              Ajukan Cuti
            </Button>
          </Link>
        </div>
      </div>

      {errorMessage && (
        <div className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">{errorMessage}</div>
      )}
      {actionError && (
        <div className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">{actionError}</div>
      )}

      {/* Leave Balances */}
      <div>
        <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
          <CalendarDays className="h-4 w-4 text-primary" />
          Saldo Cuti
        </h3>
        {balances.length === 0 ? (
          <p className="text-sm text-muted-foreground">Belum ada saldo cuti.</p>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3">
            {balances.map((b: any) => (
              <Card key={b.id}>
                <CardContent className="p-4 text-center">
                  <p className="text-xs text-muted-foreground">{b.leaveType?.name || b.leaveTypeId}</p>
                  <p className="text-3xl font-bold text-primary">
                    {(b.totalEntitled || 0) - (b.totalUsed || 0) - (b.totalPending || 0) + (b.carryForward || 0)}
                  </p>
                  <p className="text-[10px] text-muted-foreground">
                    {b.totalUsed || 0} terpakai &middot; {b.totalPending || 0} pending
                  </p>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>

      {/* Leave Requests */}
      <div>
        <h3 className="text-sm font-semibold mb-3">Pengajuan Cuti</h3>
        <div className="flex flex-wrap items-end gap-2 mb-3">
          <div className="relative min-w-[200px] flex-1 max-w-sm">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Cari karyawan…"
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              className="pl-9"
            />
          </div>
          <Select value={statusFilter} onValueChange={(v) => { setStatusFilter(v); setPage(1); }}>
            <SelectTrigger className="w-[150px]"><SelectValue placeholder="Status" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">Semua Status</SelectItem>
              <SelectItem value="PENDING">Menunggu</SelectItem>
              <SelectItem value="APPROVED">Disetujui</SelectItem>
              <SelectItem value="REJECTED">Ditolak</SelectItem>
              <SelectItem value="CANCELLED">Dibatalkan</SelectItem>
            </SelectContent>
          </Select>
          <Select value={typeFilter} onValueChange={(v) => { setTypeFilter(v); setPage(1); }}>
            <SelectTrigger className="w-[170px]"><SelectValue placeholder="Jenis Cuti" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">Semua Jenis</SelectItem>
              {leaveTypes.map((lt: any) => (
                <SelectItem key={lt.id} value={lt.id}>{lt.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Input type="date" value={dateFrom} onChange={(e) => { setDateFrom(e.target.value); setPage(1); }} className="w-[150px]" aria-label="Dari tanggal" />
          <Input type="date" value={dateTo} onChange={(e) => { setDateTo(e.target.value); setPage(1); }} className="w-[150px]" aria-label="Sampai tanggal" />
          <Button variant="ghost" size="sm" onClick={resetFilters}>Reset</Button>
        </div>

        {/* P2(i): toolbar bulk approve */}
        {pendingIds.length > 0 && (
          <div className="flex items-center gap-3 mb-3 rounded-md border bg-muted/30 px-3 py-2">
            <Button variant="outline" size="sm" onClick={toggleSelectAll}>
              <CheckSquare className="mr-2 h-4 w-4" />
              {allSelected ? 'Batal Pilih Semua' : 'Pilih Semua Pending'}
            </Button>
            <span className="text-sm text-muted-foreground">{selected.length} dipilih</span>
            <Button size="sm" disabled={selected.length === 0 || bulkApproveMutation.isPending} onClick={handleBulkApprove}>
              {bulkApproveMutation.isPending ? 'Memproses…' : `Setujui Terpilih (${selected.length})`}
            </Button>
          </div>
        )}

        {isLoading && <TableSkeleton rows={5} columns={5} />}
        {error && !isLoading && <ErrorState onRetry={() => refetch()} />}

        {!isLoading && !error && requests.length === 0 && (
          <EmptyState
            title={search ? 'Tidak ada hasil' : 'Belum ada pengajuan cuti'}
            description={search ? 'Tidak ada cuti yang sesuai filter.' : 'Belum ada pengajuan cuti. Ajukan cuti untuk memulai.'}
          />
        )}

        {!isLoading && !error && requests.length > 0 && (
          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  {pendingIds.length > 0 && <TableHead className="w-10" />}
                  <TableHead>Tipe</TableHead>
                  <TableHead>Tanggal</TableHead>
                  <TableHead>Hari</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Karyawan</TableHead>
                  <TableHead className="text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {requests.map((r: any) => (
                  <TableRow key={r.id}>
                    {pendingIds.length > 0 && (
                      <TableCell>
                        {r.status === 'PENDING' ? (
                          <input
                            type="checkbox"
                            aria-label={`Pilih pengajuan ${r.employee?.fullName || r.id}`}
                            className="h-4 w-4 accent-primary"
                            checked={selected.includes(r.id)}
                            onChange={() => toggleSelect(r.id)}
                          />
                        ) : null}
                      </TableCell>
                    )}
                    <TableCell>
                      <Link href={`/leaves/${r.id}`} className="font-medium text-primary hover:underline">
                        {r.leaveType?.name || r.leaveTypeId}
                      </Link>
                    </TableCell>
                    <TableCell className="text-sm">
                      {new Date(r.startDate).toLocaleDateString('id-ID')} – {new Date(r.endDate).toLocaleDateString('id-ID')}
                    </TableCell>
                    <TableCell>{r.totalDays}</TableCell>
                    <TableCell>
                      <Badge variant={(statusVariant[r.status] || 'secondary') as any}>{r.status}</Badge>
                    </TableCell>
                    <TableCell className="text-muted-foreground">{r.employee?.fullName || '—'}</TableCell>
                    <TableCell className="text-right">
                      {r.status === 'PENDING' && (
                        <div className="flex justify-end gap-1">
                          <Button variant="outline" size="sm" onClick={() => approveMutation.mutate(r.id, { onSuccess: () => refetch() })}>
                            Setujui
                          </Button>
                          <Button variant="destructive" size="sm" onClick={() => rejectMutation.mutate({ id: r.id, reason: '' }, { onSuccess: () => refetch() })}>
                            Tolak
                          </Button>
                        </div>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {requestsData?.meta && requestsData.meta.totalPages > 1 && (
              <div className="flex items-center justify-between border-t px-4 py-3">
                <p className="text-sm text-muted-foreground">
                  Halaman {requestsData.meta.page} dari {requestsData.meta.totalPages}
                </p>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>
                    Sebelumnya
                  </Button>
                  <Button variant="outline" size="sm" disabled={page >= (requestsData.meta.totalPages || 1)} onClick={() => setPage(page + 1)}>
                    Selanjutnya
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
