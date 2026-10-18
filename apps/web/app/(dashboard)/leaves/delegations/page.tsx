'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useLeaveDelegations, useCreateLeaveDelegation, useRevokeLeaveDelegation } from '@/lib/hooks/leave';
import { useEmployees } from '@/lib/hooks/employees';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table';
import { PageSkeleton, ErrorState, EmptyState } from '@/components/ui/data-states';
import { ArrowLeft, UserPlus } from 'lucide-react';

/**
 * P2(l): manajemen delegasi approval cuti. Saat atasan cuti, ia mendelegasikan
 * approval pengajuan bawahan ke delegate selama periode tertentu.
 */
export default function LeaveDelegationsPage() {
  const { data: delegations = [], isLoading, error, refetch } = useLeaveDelegations();
  const createDelegation = useCreateLeaveDelegation();
  const revokeDelegation = useRevokeLeaveDelegation();
  const { data: employeesData } = useEmployees();
  const employees: any[] = Array.isArray(employeesData) ? employeesData : (employeesData as any)?.data ?? [];

  const [delegatorId, setDelegatorId] = useState('');
  const [delegateId, setDelegateId] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [reason, setReason] = useState('');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  async function handleCreate() {
    setFormError('');
    if (!delegatorId || !delegateId || !startDate || !endDate) {
      setFormError('Delegator, delegate, tanggal mulai, dan selesai wajib diisi.');
      return;
    }
    if (delegatorId === delegateId) {
      setFormError('Delegator dan delegate tidak boleh orang yang sama.');
      return;
    }
    setSaving(true);
    try {
      await createDelegation.mutateAsync({ delegatorId, delegateId, startDate, endDate, reason: reason || undefined });
      setDelegatorId(''); setDelegateId(''); setStartDate(''); setEndDate(''); setReason('');
      refetch();
    } catch (e: any) {
      setFormError(e?.message || 'Gagal membuat delegasi');
    } finally {
      setSaving(false);
    }
  }

  if (isLoading) return <PageSkeleton />;
  if (error) return <ErrorState message={error instanceof Error ? error.message : 'Gagal memuat delegasi'} onRetry={() => refetch()} />;

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <Link href="/leaves"><Button variant="ghost" size="icon" aria-label="Kembali"><ArrowLeft className="h-5 w-5" /></Button></Link>
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Delegasi Approval Cuti</h1>
          <p className="text-sm text-muted-foreground">Saat atasan cuti, approval pengajuan bawahan didelegasikan</p>
        </div>
      </div>

      <Card className="max-w-2xl">
        <CardHeader className="pb-3"><CardTitle className="text-sm flex items-center gap-2"><UserPlus className="h-4 w-4" /> Delegasi Baru</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          {formError && <div className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">{formError}</div>}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label>Atasan (Delegator)</Label>
              <Select value={delegatorId} onValueChange={setDelegatorId}>
                <SelectTrigger><SelectValue placeholder="Pilih atasan" /></SelectTrigger>
                <SelectContent>
                  {employees.map((e: any) => <SelectItem key={e.id} value={e.id}>{e.fullName || e.employeeId}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Delegate</Label>
              <Select value={delegateId} onValueChange={setDelegateId}>
                <SelectTrigger><SelectValue placeholder="Pilih delegate" /></SelectTrigger>
                <SelectContent>
                  {employees.map((e: any) => <SelectItem key={e.id} value={e.id}>{e.fullName || e.employeeId}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input label="Mulai" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
            <Input label="Selesai" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
          </div>
          <Input label="Alasan (opsional)" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="mis. cuti tahunan" />
          <Button onClick={handleCreate} disabled={saving}>{saving ? 'Menyimpan…' : 'Buat Delegasi'}</Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3"><CardTitle className="text-sm">Daftar Delegasi</CardTitle></CardHeader>
        <CardContent>
          {delegations.length === 0 ? (
            <EmptyState title="Belum ada delegasi" description="Buat delegasi baru di atas." />
          ) : (
            <div className="rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Delegator</TableHead>
                    <TableHead>Delegate</TableHead>
                    <TableHead>Periode</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Aksi</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {delegations.map((d: any) => (
                    <TableRow key={d.id}>
                      <TableCell className="text-sm">{d.delegatorId}</TableCell>
                      <TableCell className="text-sm">{d.delegateId}</TableCell>
                      <TableCell className="text-sm">
                        {new Date(d.startDate).toLocaleDateString('id-ID')} – {new Date(d.endDate).toLocaleDateString('id-ID')}
                      </TableCell>
                      <TableCell>
                        <Badge variant={d.isActive ? 'success' : 'secondary'}>{d.isActive ? 'Aktif' : 'Dicabut'}</Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        {d.isActive && (
                          <Button variant="outline" size="sm" onClick={() => revokeDelegation.mutate(d.id, { onSuccess: () => refetch() })}>
                            Cabut
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}