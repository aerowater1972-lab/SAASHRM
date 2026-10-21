'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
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
import { AlertTriangle, Plus, RefreshCw } from 'lucide-react';

const severityVariant: Record<string, 'secondary' | 'warning' | 'destructive'> = {
  LOW: 'secondary',
  MEDIUM: 'warning',
  HIGH: 'destructive',
  CRITICAL: 'destructive',
};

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

export default function IncidentsPage() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [type, setType] = useState('HEALTH');
  const [severity, setSeverity] = useState('MEDIUM');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');

  const incidents = useQuery({
    queryKey: ['platform', 'incidents'],
    queryFn: () => api.get<any[]>('/admin/platform/incidents'),
  });
  const createMutation = useMutation({
    mutationFn: () =>
      api.post('/admin/platform/incidents', { type, severity, title, description }),
    onSuccess: () => {
      setOpen(false);
      setTitle('');
      setDescription('');
      qc.invalidateQueries({ queryKey: ['platform', 'incidents'] });
      qc.invalidateQueries({ queryKey: ['platform', 'overview'] });
    },
  });
  const updateMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      api.put(`/admin/platform/incidents/${id}`, { status }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['platform', 'incidents'] });
      qc.invalidateQueries({ queryKey: ['platform', 'overview'] });
    },
  });
  const detectMutation = useMutation({
    mutationFn: () => api.post<any>('/admin/platform/incidents/detect'),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['platform', 'incidents'] });
      qc.invalidateQueries({ queryKey: ['platform', 'overview'] });
    },
  });

  const rows = incidents.data ?? [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <AlertTriangle className="h-6 w-6" /> Incidents
          </h1>
          <p className="text-sm text-muted-foreground">
            Deteksi otomatis dan penanganan insiden platform
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={() => detectMutation.mutate()} disabled={detectMutation.isPending}>
            {detectMutation.isPending ? 'Mendeteksi...' : 'Deteksi Sekarang'}
          </Button>
          <Button variant="outline" size="icon" onClick={() => incidents.refetch()}>
            <RefreshCw className="h-4 w-4" />
          </Button>
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button>
                <Plus className="mr-2 h-4 w-4" /> Incident
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Buat Incident Manual</DialogTitle>
              </DialogHeader>
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <Label>Tipe</Label>
                    <Select value={type} onValueChange={setType}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {['HEALTH', 'BILLING', 'INTEGRATION', 'SECURITY', 'SUPPORT'].map((v) => (
                          <SelectItem key={v} value={v}>{v}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label>Severity</Label>
                    <Select value={severity} onValueChange={setSeverity}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'].map((v) => (
                          <SelectItem key={v} value={v}>{v}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="space-y-2">
                  <Label>Judul</Label>
                  <Input value={title} onChange={(e) => setTitle(e.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label>Deskripsi</Label>
                  <Input value={description} onChange={(e) => setDescription(e.target.value)} />
                </div>
                <Button
                  className="w-full"
                  disabled={!title.trim() || createMutation.isPending}
                  onClick={() => createMutation.mutate()}
                >
                  Simpan
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {incidents.error && <ErrorState onRetry={() => incidents.refetch()} />}
      {!incidents.isLoading && !incidents.error && rows.length === 0 && (
        <EmptyState title="Tidak ada incident" description="Sistem berjalan normal." />
      )}

      {rows.length > 0 && (
        <Card>
          <CardHeader><CardTitle className="text-base">Daftar Incident</CardTitle></CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Waktu</TableHead>
                  <TableHead>Tipe</TableHead>
                  <TableHead>Judul</TableHead>
                  <TableHead>Severity</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Tenant</TableHead>
                  <TableHead>Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell>{formatDate(row.detectedAt)}</TableCell>
                    <TableCell>{row.type}</TableCell>
                    <TableCell>
                      <div className="font-medium">{row.title}</div>
                      {row.description && <div className="text-xs text-muted-foreground">{row.description}</div>}
                    </TableCell>
                    <TableCell>
                      <Badge variant={severityVariant[row.severity] ?? 'secondary'}>{row.severity}</Badge>
                    </TableCell>
                    <TableCell>{row.status}</TableCell>
                    <TableCell>{row.affectedTenants}</TableCell>
                    <TableCell className="space-x-1">
                      {row.status === 'OPEN' && (
                        <Button size="sm" variant="outline" onClick={() => updateMutation.mutate({ id: row.id, status: 'ACKNOWLEDGED' })}>
                          Ack
                        </Button>
                      )}
                      {row.status !== 'RESOLVED' && (
                        <Button size="sm" variant="ghost" onClick={() => updateMutation.mutate({ id: row.id, status: 'RESOLVED' })}>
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
