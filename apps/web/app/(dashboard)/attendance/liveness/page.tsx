'use client';

import { useState } from 'react';
import { ScanFace, Loader2, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { TableSkeleton, EmptyState, ErrorState } from '@/components/ui/data-states';
import { useFaceSessions } from '@/lib/hooks/biometric';
import type { FaceSession, FaceSessionStatus } from '@/lib/api/biometric';

type Filter = 'ALL' | FaceSessionStatus;

function formatDateTime(iso?: string | null) {
  if (!iso) return '-';
  const d = new Date(iso);
  return `${d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })} ${d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}`;
}

function statusBadge(s: FaceSession) {
  if (s.status === 'VERIFIED') {
    return (
      <Badge variant="secondary" className="shrink-0">
        <CheckCircle2 className="mr-1 h-3 w-3" /> Terverifikasi
      </Badge>
    );
  }
  if (s.status === 'FAILED') {
    return (
      <Badge variant="destructive" className="shrink-0">
        <AlertTriangle className="mr-1 h-3 w-3" /> Gagal / Spoof
      </Badge>
    );
  }
  return <Badge variant="outline" className="shrink-0">Pending</Badge>;
}

function SessionCard({ session }: { session: FaceSession }) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-2 space-y-0">
        <div>
          <CardTitle className="text-base">
            {session.employee?.fullName ?? session.employeeId}
          </CardTitle>
          <p className="text-xs text-muted-foreground">
            {session.employee?.employeeId} &middot; {formatDateTime(session.createdAt)} &middot; {session.purpose} &middot; {session.provider}
          </p>
        </div>
        {statusBadge(session)}
      </CardHeader>
      <CardContent className="space-y-2">
        <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
          <span>Skor liveness: {session.liveScore != null ? Number(session.liveScore).toFixed(2) : '-'}</span>
          <span>&middot;</span>
          <span>Frame: {session.frameCount ?? '-'}</span>
          {session.verifiedAt && (
            <>
              <span>&middot;</span>
              <span>Terverifikasi: {formatDateTime(session.verifiedAt)}</span>
            </>
          )}
        </div>
        {session.status === 'FAILED' && session.failureReason && (
          <p className="rounded-md bg-destructive/10 px-2 py-1 text-sm text-destructive">
            {session.failureReason}
          </p>
        )}
      </CardContent>
    </Card>
  );
}

export default function FaceLivenessPage() {
  const [filter, setFilter] = useState<Filter>('ALL');
  const { data, isLoading, isError, refetch } = useFaceSessions({
    status: filter,
    limit: 50,
  });

  const filters: Array<{ key: Filter; label: string }> = [
    { key: 'ALL', label: 'Semua' },
    { key: 'FAILED', label: 'Gagal / Spoof' },
    { key: 'VERIFIED', label: 'Terverifikasi' },
    { key: 'PENDING', label: 'Pending' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold">
            <ScanFace className="h-6 w-6" /> Verifikasi Liveness Wajah
          </h1>
          <p className="text-sm text-muted-foreground">
            Riwayat verifikasi liveness wajah (anti foto/spoof) — pantau proses verifikasi dan potensi anomali.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {filters.map((f) => (
            <Button
              key={f.key}
              variant={filter === f.key ? 'default' : 'outline'}
              size="sm"
              onClick={() => setFilter(f.key)}
            >
              {f.label}
            </Button>
          ))}
        </div>
      </div>

      {isLoading ? (
        <TableSkeleton rows={4} columns={1} />
      ) : isError ? (
        <ErrorState onRetry={() => refetch()} />
      ) : !data || data.data.length === 0 ? (
        <EmptyState
          title="Belum ada sesi verifikasi"
          description="Sesi verifikasi liveness wajah akan tercatat di sini setelah karyawan melakukan absensi wajah."
        />
      ) : (
        <div className="grid gap-4">
          {data.data.map((s) => (
            <SessionCard key={s.id} session={s} />
          ))}
          {data.hasMore && (
            <p className="text-center text-xs text-muted-foreground">
              Menampilkan {data.data.length} sesi terbaru — gunakan filter untuk mempersempit.
            </p>
          )}
        </div>
      )}
      {isLoading && (
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          <Loader2 className="h-3 w-3 animate-spin" /> Memuat riwayat verifikasi…
        </p>
      )}
    </div>
  );
}
