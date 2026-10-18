'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  useProfileChangeRequests,
  useApproveProfileChange,
  useRejectProfileChange,
} from '@/lib/hooks/employees';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table';
import { TableSkeleton, EmptyState, ErrorState } from '@/components/ui/data-states';
import { ChevronLeft, Check, X } from 'lucide-react';

const FIELD_LABELS: Record<string, string> = {
  taxIdNumber: 'NPWP',
  socialSecurityNumber: 'BPJS Ketenagakerjaan/Kesehatan',
  npwp: 'NPWP',
};

const statusVariant: Record<string, 'success' | 'warning' | 'secondary'> = {
  APPROVED: 'success',
  PENDING: 'warning',
  REJECTED: 'secondary',
};

const statusLabel: Record<string, string> = {
  PENDING: 'Menunggu',
  APPROVED: 'Disetujui',
  REJECTED: 'Ditolak',
};

function formatDate(value?: string) {
  if (!value) return '—';
  const d = new Date(value);
  if (isNaN(d.getTime())) return value;
  return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
}

export default function ProfileChangeRequestsPage() {
  const [statusFilter, setStatusFilter] = useState<string>('PENDING');
  const { data, isLoading, error, refetch } = useProfileChangeRequests(
    statusFilter || undefined,
  );
  const approve = useApproveProfileChange();
  const reject = useRejectProfileChange();

  const [notes, setNotes] = useState<Record<string, string>>({});

  const requests = data ?? [];

  const handleDecide = async (id: string, action: 'approve' | 'reject') => {
    const note = notes[id]?.trim() || undefined;
    if (action === 'approve') {
      await approve.mutateAsync({ id, note });
    } else {
      await reject.mutateAsync({ id, note });
    }
    setNotes((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <Link href="/employees" aria-label="Kembali ke Karyawan">
          <Button variant="ghost" size="icon">
            <ChevronLeft className="h-5 w-5" />
          </Button>
        </Link>
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Permintaan Perubahan Profil</h1>
          <p className="text-sm text-muted-foreground">
            Review perubahan data sensitif (NPWP/BPJS) yang diajukan karyawan via ESS
          </p>
        </div>
      </div>

      <div className="flex items-center gap-3">
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="flex h-10 rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        >
          <option value="PENDING">Menunggu Review</option>
          <option value="APPROVED">Disetujui</option>
          <option value="REJECTED">Ditolak</option>
          <option value="">Semua</option>
        </select>
        <p className="text-sm text-muted-foreground whitespace-nowrap">
          {requests.length} permintaan
        </p>
      </div>

      {error && (
        <ErrorState
          message={error instanceof Error ? error.message : 'Gagal memuat permintaan'}
          onRetry={() => refetch()}
        />
      )}

      {isLoading && <TableSkeleton rows={5} columns={5} />}

      {!isLoading && !error && requests.length === 0 && (
        <EmptyState
          title="Tidak ada permintaan"
          description="Belum ada permintaan perubahan profil dengan status ini."
        />
      )}

      {!isLoading && !error && requests.length > 0 && (
        <div className="rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Karyawan</TableHead>
                <TableHead>Bidang &amp; Nilai Baru</TableHead>
                <TableHead>Diajukan</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Catatan Review</TableHead>
                <TableHead>Aksi</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {requests.map((req) => (
                <TableRow key={req.id}>
                  <TableCell>
                    <p className="font-medium">{req.employee?.fullName ?? req.employeeId}</p>
                    <p className="font-mono text-xs text-muted-foreground">
                      {req.employee?.employeeId}
                    </p>
                  </TableCell>
                  <TableCell>
                    <div className="space-y-1">
                      {Object.entries(req.fields ?? {}).map(([key, value]) => (
                        <p key={key} className="text-sm">
                          <span className="text-muted-foreground">
                            {FIELD_LABELS[key] ?? key}:
                          </span>{' '}
                          <span className="font-medium">{String(value)}</span>
                        </p>
                      ))}
                    </div>
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {formatDate(req.requestedAt)}
                  </TableCell>
                  <TableCell>
                    <Badge variant={statusVariant[req.status] || 'secondary'}>
                      {statusLabel[req.status] || req.status}
                    </Badge>
                    {req.note && (
                      <p className="mt-1 max-w-[160px] truncate text-xs text-muted-foreground">
                        {req.note}
                      </p>
                    )}
                  </TableCell>
                  <TableCell>
                    {req.status === 'PENDING' ? (
                      <Input
                        placeholder="Catatan (opsional)"
                        value={notes[req.id] ?? ''}
                        onChange={(e) =>
                          setNotes((prev) => ({ ...prev, [req.id]: e.target.value }))
                        }
                        className="h-9 w-44"
                      />
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </TableCell>
                  <TableCell>
                    {req.status === 'PENDING' ? (
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          onClick={() => handleDecide(req.id, 'approve')}
                          disabled={approve.isPending || reject.isPending}
                        >
                          <Check className="mr-1 h-4 w-4" />
                          Setujui
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleDecide(req.id, 'reject')}
                          disabled={approve.isPending || reject.isPending}
                        >
                          <X className="mr-1 h-4 w-4" />
                          Tolak
                        </Button>
                      </div>
                    ) : (
                      <span className="text-xs text-muted-foreground">
                        {req.reviewedAt ? formatDate(req.reviewedAt) : '—'}
                      </span>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
