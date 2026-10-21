'use client';

import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ErrorState, EmptyState } from '@/components/ui/data-states';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { FileText } from 'lucide-react';

function formatDate(value?: string | null) {
  if (!value) return '-';
  return new Date(value).toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function PlatformAccessLogsPage() {
  const logs = useQuery({
    queryKey: ['platform', 'access-logs'],
    queryFn: () => api.get<any>('/admin/platform/access-logs', { params: { limit: 100 } }),
  });
  const rows = logs.data?.data ?? [];

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
          <FileText className="h-6 w-6" /> Platform Access Logs
        </h1>
        <p className="text-sm text-muted-foreground">
          Jejak audit setiap akses platform admin, termasuk operasi baca
        </p>
      </div>

      {logs.error && <ErrorState onRetry={() => logs.refetch()} />}
      {!logs.isLoading && !logs.error && rows.length === 0 && (
        <EmptyState title="Belum ada akses" description="Aktivitas platform akan tercatat di sini." />
      )}

      {rows.length > 0 && (
        <Card>
          <CardHeader><CardTitle className="text-base">Aktivitas Terbaru</CardTitle></CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Waktu</TableHead>
                  <TableHead>Aktor</TableHead>
                  <TableHead>Aksi</TableHead>
                  <TableHead>Resource</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>IP</TableHead>
                  <TableHead>Durasi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row: any) => (
                  <TableRow key={row.id}>
                    <TableCell>{formatDate(row.createdAt)}</TableCell>
                    <TableCell>{row.actorEmail ?? row.actorId}</TableCell>
                    <TableCell className="font-mono text-xs">{row.method}</TableCell>
                    <TableCell className="font-mono text-xs">
                      {row.resource}{row.resourceId ? `/${row.resourceId}` : ''}
                    </TableCell>
                    <TableCell>{row.statusCode}</TableCell>
                    <TableCell className="font-mono text-xs">{row.ipAddress ?? '-'}</TableCell>
                    <TableCell>{row.metadata?.durationMs != null ? `${row.metadata.durationMs}ms` : '-'}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
