'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useTenants } from '@/lib/hooks/admin';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ErrorState, EmptyState } from '@/components/ui/data-states';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { LifeBuoy, Plus, RefreshCw } from 'lucide-react';

const priorityVariant: Record<string, 'secondary' | 'warning' | 'destructive'> = {
  LOW: 'secondary',
  NORMAL: 'secondary',
  HIGH: 'warning',
  URGENT: 'destructive',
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

export default function SupportTicketsPage() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [tenantId, setTenantId] = useState('');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState('NORMAL');
  const [status, setStatus] = useState('all');

  const { data: tenants = [] } = useTenants();
  const tickets = useQuery({
    queryKey: ['platform', 'support', status],
    queryFn: () =>
      api.get<any>('/admin/platform/support/tickets', {
        params: status === 'all' ? undefined : { status },
      }),
  });
  const stats = useQuery({
    queryKey: ['platform', 'support', 'stats'],
    queryFn: () => api.get<any>('/admin/platform/support/tickets/stats'),
  });
  const createMutation = useMutation({
    mutationFn: () =>
      api.post('/admin/platform/support/tickets', { tenantId, subject, description, priority }),
    onSuccess: () => {
      setOpen(false);
      setSubject('');
      setDescription('');
      qc.invalidateQueries({ queryKey: ['platform', 'support'] });
      qc.invalidateQueries({ queryKey: ['platform', 'overview'] });
    },
  });
  const updateMutation = useMutation({
    mutationFn: ({ id, next }: { id: string; next: string }) =>
      api.put(`/admin/platform/support/tickets/${id}`, { status: next }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['platform', 'support'] });
      qc.invalidateQueries({ queryKey: ['platform', 'overview'] });
    },
  });

  const rows = tickets.data?.data ?? [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <LifeBuoy className="h-6 w-6" /> Support Tickets
          </h1>
          <p className="text-sm text-muted-foreground">Kelola permintaan bantuan tenant dan SLA</p>
        </div>
        <div className="flex items-center gap-2">
          <Select value={status} onValueChange={setStatus}>
            <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Semua status</SelectItem>
              {['OPEN', 'IN_PROGRESS', 'WAITING_CUSTOMER', 'RESOLVED', 'CLOSED'].map((v) => (
                <SelectItem key={v} value={v}>{v}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button variant="outline" size="icon" onClick={() => tickets.refetch()}>
            <RefreshCw className="h-4 w-4" />
          </Button>
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button><Plus className="mr-2 h-4 w-4" /> Ticket</Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>Buat Support Ticket</DialogTitle></DialogHeader>
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label>Tenant</Label>
                  <Select value={tenantId} onValueChange={setTenantId}>
                    <SelectTrigger><SelectValue placeholder="Pilih tenant" /></SelectTrigger>
                    <SelectContent>
                      {(tenants as any[]).map((t) => (
                        <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Subjek</Label>
                  <Input value={subject} onChange={(e) => setSubject(e.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label>Deskripsi</Label>
                  <Input value={description} onChange={(e) => setDescription(e.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label>Prioritas</Label>
                  <Select value={priority} onValueChange={setPriority}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {['LOW', 'NORMAL', 'HIGH', 'URGENT'].map((v) => (
                        <SelectItem key={v} value={v}>{v}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <Button
                  className="w-full"
                  disabled={!tenantId || !subject.trim() || !description.trim() || createMutation.isPending}
                  onClick={() => createMutation.mutate()}
                >
                  Simpan
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card><CardContent className="pt-4"><div className="text-2xl font-bold">{stats.data?.open ?? '-'}</div><p className="text-xs text-muted-foreground">Open</p></CardContent></Card>
        <Card><CardContent className="pt-4"><div className="text-2xl font-bold">{stats.data?.unassigned ?? '-'}</div><p className="text-xs text-muted-foreground">Belum di-assign</p></CardContent></Card>
        <Card><CardContent className="pt-4"><div className="text-2xl font-bold">{stats.data?.slaBreached ?? '-'}</div><p className="text-xs text-muted-foreground">SLA breached</p></CardContent></Card>
        <Card><CardContent className="pt-4"><div className="text-2xl font-bold">{stats.data?.byPriority?.URGENT ?? 0}</div><p className="text-xs text-muted-foreground">Urgent</p></CardContent></Card>
      </div>

      {tickets.error && <ErrorState onRetry={() => tickets.refetch()} />}
      {!tickets.isLoading && !tickets.error && rows.length === 0 && (
        <EmptyState title="Belum ada ticket" description="Ticket dari tenant akan tampil di sini." />
      )}

      {rows.length > 0 && (
        <Card>
          <CardHeader><CardTitle className="text-base">Daftar Ticket</CardTitle></CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nomor</TableHead>
                  <TableHead>Tenant</TableHead>
                  <TableHead>Subjek</TableHead>
                  <TableHead>Prioritas</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>SLA</TableHead>
                  <TableHead>Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row: any) => (
                  <TableRow key={row.id}>
                    <TableCell className="font-mono text-xs">{row.number}</TableCell>
                    <TableCell>{row.tenantName ?? row.tenantId}</TableCell>
                    <TableCell>
                      <div className="font-medium">{row.subject}</div>
                      <div className="text-xs text-muted-foreground">{row.category ?? '-'}</div>
                    </TableCell>
                    <TableCell>
                      <Badge variant={priorityVariant[row.priority] ?? 'secondary'}>{row.priority}</Badge>
                    </TableCell>
                    <TableCell>{row.status}</TableCell>
                    <TableCell>
                      <span className={row.slaBreached ? 'text-destructive' : ''}>
                        {row.slaBreached ? 'BREACHED' : formatDate(row.slaDueAt)}
                      </span>
                    </TableCell>
                    <TableCell className="space-x-1">
                      {row.status === 'OPEN' && (
                        <Button size="sm" variant="outline" onClick={() => updateMutation.mutate({ id: row.id, next: 'IN_PROGRESS' })}>
                          Proses
                        </Button>
                      )}
                      {row.status !== 'RESOLVED' && (
                        <Button size="sm" variant="ghost" onClick={() => updateMutation.mutate({ id: row.id, next: 'RESOLVED' })}>
                          Resolve
                        </Button>
                      )}
                    </TableCell>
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
