'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ErrorState, EmptyState } from '@/components/ui/data-states';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Activity, Cpu, HardDrive, Clock, Users, Building2, AlertTriangle } from 'lucide-react';

const riskVariant: Record<string, 'success' | 'warning' | 'destructive'> = {
  OK: 'success',
  WARNING: 'warning',
  CRITICAL: 'destructive',
};

function formatDate(value?: string | null) {
  if (!value) return '-';
  return new Date(value).toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function SystemHealthPage() {
  const qc = useQueryClient();
  const overview = useQuery({
    queryKey: ['platform', 'overview'],
    queryFn: () => api.get<any>('/admin/platform/overview'),
  });
  const health = useQuery({
    queryKey: ['platform', 'health'],
    queryFn: () => api.get<any[]>('/admin/platform/health'),
  });
  const pingMutation = useMutation({
    mutationFn: () => api.post('/admin/platform/health/ping', {}),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['platform', 'health'] });
      qc.invalidateQueries({ queryKey: ['platform', 'overview'] });
    },
  });

  const process = overview.data?.platform;
  const revenue = overview.data?.revenue;
  const operations = overview.data?.operations;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Activity className="h-6 w-6" /> Platform Health
          </h1>
          <p className="text-sm text-muted-foreground">
            Monitoring proses API, tenant, revenue, dan incident
          </p>
        </div>
        <Button onClick={() => pingMutation.mutate()} disabled={pingMutation.isPending}>
          {pingMutation.isPending ? 'Merekam...' : 'Ambil Snapshot'}
        </Button>
      </div>

      {overview.error && <ErrorState onRetry={() => overview.refetch()} />}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">CPU Proses</CardTitle>
            <Cpu className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{process ? `${process.cpuUsagePct}%` : '-'}</div>
            <p className="text-xs text-muted-foreground">
              {process ? `${process.cpuCount} core, load ${process.loadAverage1m}` : '-'}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Memory</CardTitle>
            <HardDrive className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {process ? `${(process.memoryUsedMb / 1024).toFixed(1)} GB` : '-'}
            </div>
            <p className="text-xs text-muted-foreground">
              {process ? `of ${(process.memoryTotalMb / 1024).toFixed(1)} GB` : '-'}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Uptime</CardTitle>
            <Clock className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {process ? `${Math.floor(process.uptimeSeconds / 3600)}h` : '-'}
            </div>
            <p className="text-xs text-muted-foreground">Node {process?.nodeVersion ?? '-'}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">User Aktif 24 Jam</CardTitle>
            <Users className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{operations?.activeUsers24h ?? '-'}</div>
            <p className="text-xs text-muted-foreground">
              {operations?.openSupportTickets ?? 0} support, {operations?.openIncidents ?? 0} incident
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <Building2 className="h-4 w-4" /> Tenant
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{overview.data?.tenants?.total ?? '-'}</div>
            <p className="text-xs text-muted-foreground">
              {overview.data?.tenants?.byStatus?.ACTIVE ?? 0} aktif,{' '}
              {overview.data?.tenants?.byStatus?.TRIAL ?? 0} trial,{' '}
              {overview.data?.tenants?.byStatus?.SUSPENDED ?? 0} suspended
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Revenue</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {revenue ? new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(revenue.mrr) : '-'}
            </div>
            <p className="text-xs text-muted-foreground">
              MRR, ARR {revenue ? Math.round(revenue.arr / 1_000_000) : 0}jt, churn {revenue?.churnRate ?? 0}%
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <AlertTriangle className="h-4 w-4" /> Tagihan
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{operations?.overdueInvoiceCount ?? 0}</div>
            <p className="text-xs text-muted-foreground">
              Overdue, outstanding {revenue?.outstandingAmount ?? 0}
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Health per Tenant</CardTitle>
        </CardHeader>
        <CardContent>
          {health.isLoading && <p className="text-sm text-muted-foreground">Memuat...</p>}
          {health.error && <ErrorState onRetry={() => health.refetch()} />}
          {!health.isLoading && !health.error && (health.data?.length ?? 0) === 0 && (
            <EmptyState title="Belum ada tenant" description="Health akan tampil setelah tenant dibuat." />
          )}
          {!health.isLoading && !health.error && (health.data?.length ?? 0) > 0 && (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Tenant</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Langganan</TableHead>
                  <TableHead>User</TableHead>
                  <TableHead>Karyawan</TableHead>
                  <TableHead>CPU</TableHead>
                  <TableHead>Snapshot</TableHead>
                  <TableHead>Risk</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {health.data!.map((row) => (
                  <TableRow key={row.tenantId}>
                    <TableCell className="font-medium">{row.name}</TableCell>
                    <TableCell>{row.status}</TableCell>
                    <TableCell>{row.subscriptionStatus}{row.plan ? ` / ${row.plan.name}` : ''}</TableCell>
                    <TableCell>{row.users}</TableCell>
                    <TableCell>{row.employees}</TableCell>
                    <TableCell>{row.health?.cpuUsage != null ? `${row.health.cpuUsage}%` : '-'}</TableCell>
                    <TableCell>{formatDate(row.health?.snapshotAt)}</TableCell>
                    <TableCell>
                      <Badge variant={riskVariant[row.risk] ?? 'secondary'}>{row.risk}</Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
