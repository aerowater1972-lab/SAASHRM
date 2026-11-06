'use client';

import { useState } from 'react';
import { useTenants } from '@/lib/hooks/admin';
import { useTenantUsage, useCaptureUsage } from '@/lib/hooks/billing';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { TableSkeleton, ErrorState, EmptyState } from '@/components/ui/data-states';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { RefreshCw, Camera } from 'lucide-react';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';

function formatDate(value: string): string {
  return new Date(value).toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export default function PlatformUsagePage() {
  const [tenantId, setTenantId] = useState<string>('');
  const { data: tenants = [] } = useTenants();
  const { data: usage = [], isLoading, error, refetch } = useTenantUsage(
    tenantId || undefined,
    30,
  );
  const captureMutation = useCaptureUsage();

  function capture() {
    if (!tenantId) return;
    captureMutation.mutate(tenantId, { onSuccess: () => refetch() });
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Penggunaan Tenant</h1>
          <p className="text-sm text-muted-foreground">
            Snapshot harian karyawan aktif dan storage terpakai
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Select value={tenantId} onValueChange={setTenantId}>
            <SelectTrigger className="w-56">
              <SelectValue placeholder="Pilih tenant" />
            </SelectTrigger>
            <SelectContent>
              {tenants.map((t: any) => (
                <SelectItem key={t.id} value={t.id}>
                  {t.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            variant="outline"
            size="icon"
            onClick={() => refetch()}
            disabled={!tenantId}
          >
            <RefreshCw className="h-4 w-4" />
          </Button>
          <Button onClick={capture} disabled={!tenantId || captureMutation.isPending}>
            <Camera className="mr-2 h-4 w-4" />
            Ambil Snapshot
          </Button>
        </div>
      </div>

      {!tenantId && (
        <EmptyState
          title="Pilih tenant"
          description="Pilih tenant untuk melihat riwayat penggunaan dan kuota."
        />
      )}

      {tenantId && isLoading && <TableSkeleton rows={6} columns={3} />}
      {tenantId && error && <ErrorState onRetry={() => refetch()} />}

      {tenantId && !isLoading && !error && usage.length === 0 && (
        <EmptyState
          title="Belum ada data penggunaan"
          description="Snapshot harian dibuat otomatis setiap pukul 02:00."
        />
      )}

      {tenantId && !isLoading && !error && usage.length > 0 && (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {/* Summary Card */}
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Ringkasan 30 Hari Terakhir</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Karyawan aktif (terakhir)</span>
                <span className="font-medium">
                  {usage[0]?.activeEmployees ?? 0}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Storage terpakai (terakhir)</span>
                <span className="font-medium">
                  {usage[0]?.storageMb ?? 0} MB
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Jumlah snapshot</span>
                <span className="font-medium">{usage.length}</span>
              </div>
            </CardContent>
          </Card>

          {/* Usage Trend Chart */}
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Trend Penggunaan 30 Hari</CardTitle>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={300}>
                <LineChart data={usage}>
                  <XAxis dataKey="date" strokeDasharray="5 5" />
                  <YAxis />
                  <Tooltip />
                  <Legend />
                  <Line
                    type="monotone"
                    dataKey="activeEmployees"
                    stroke="#8884d8"
                    activeDot={{ r: 8 }}
                    name="Karyawan Aktif"
                  />
                  <Line
                    type="monotone"
                    dataKey="storageMb"
                    stroke="#82ca9d"
                    activeDot={{ r: 8 }}
                    name="Storage (MB)"
                  />
                </LineChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          {/* Usage History Table */}
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Riwayat</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="max-h-64 overflow-y-auto rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Tanggal</TableHead>
                      <TableHead>Karyawan</TableHead>
                      <TableHead>Storage</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {usage.map((u) => (
                      <TableRow key={u.id}>
                        <TableCell>{formatDate(u.date)}</TableCell>
                        <TableCell>{u.activeEmployees}</TableCell>
                        <TableCell>{u.storageMb} MB</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
