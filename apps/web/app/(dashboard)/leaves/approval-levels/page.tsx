'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useLeaveTypes, useApprovalLevels, useCreateApprovalLevel, useDeleteApprovalLevel } from '@/lib/hooks/leave';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { PageSkeleton } from '@/components/ui/data-states';

/**
 * P1(d): konfigurasi jenjang approval berjenjang (Manager -> Director -> ...).
 * Level dengan `order` lebih kecil diproses lebih dulu. leaveTypeId "ALL" =
 * berlaku untuk semua jenis cuti tenant.
 */
const ALL_TYPES = '__ALL__';

export default function LeaveApprovalLevelsPage() {
  const { data: leaveTypes = [] } = useLeaveTypes();
  const { data: levels = [], isLoading } = useApprovalLevels();
  const createLevel = useCreateApprovalLevel();
  const deleteLevel = useDeleteApprovalLevel();

  const [name, setName] = useState('');
  const [leaveTypeId, setLeaveTypeId] = useState<string>(ALL_TYPES);
  const [order, setOrder] = useState('10');
  const [approverRole, setApproverRole] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSuccess('');
    if (!name.trim()) return setError('Nama jenjang wajib diisi.');
    try {
      await createLevel.mutateAsync({
        name: name.trim(),
        leaveTypeId: leaveTypeId === ALL_TYPES ? undefined : leaveTypeId,
        order: Number(order) || 10,
        approverRole: approverRole.trim() || undefined,
      });
      setSuccess(`Jenjang "${name}" ditambahkan.`);
      setName('');
      setApproverRole('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menambah jenjang');
    }
  }

  if (isLoading) return <PageSkeleton />;

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <Link href="/leaves" className="text-sm text-muted-foreground hover:text-foreground">
          &larr; Kembali
        </Link>
      </div>
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Jenjang Approval Cuti</h1>
        <p className="text-sm text-muted-foreground">
          Definisikan rantai approval berjenjang. Aktifkan per jenis cuti lewat flag
          <code className="mx-1 rounded bg-muted px-1">multiLevelApproval</code>.
        </p>
      </div>

      <Card className="max-w-lg">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm">Tambah Jenjang</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={onSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label>Nama Jenjang</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Manager / Director / HR Director" />
            </div>
            <div className="space-y-2">
              <Label>Berlaku untuk Jenis Cuti</Label>
              <Select value={leaveTypeId} onValueChange={setLeaveTypeId}>
                <SelectTrigger>
                  <SelectValue placeholder="Semua jenis cuti" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL_TYPES}>Semua jenis cuti</SelectItem>
                  {leaveTypes.map((lt) => (
                    <SelectItem key={lt.id} value={lt.id}>
                      {lt.name} ({lt.code})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label>Urutan</Label>
                <Input type="number" value={order} onChange={(e) => setOrder(e.target.value)} min={1} />
              </div>
              <div className="space-y-2">
                <Label>Role Approver (opsional)</Label>
                <Input value={approverRole} onChange={(e) => setApproverRole(e.target.value)} placeholder="mis. MANAGER" />
              </div>
            </div>
            {error && <p className="text-xs text-destructive">{error}</p>}
            {success && <p className="text-xs text-green-600">{success}</p>}
            <Button type="submit" disabled={createLevel.isPending}>
              {createLevel.isPending ? 'Menyimpan…' : 'Tambah Jenjang'}
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card className="max-w-2xl">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm">Daftar Jenjang (urut)</CardTitle>
        </CardHeader>
        <CardContent>
          {levels.length === 0 ? (
            <p className="text-sm text-muted-foreground">Belum ada jenjang approval.</p>
          ) : (
            <ul className="divide-y">
              {levels.map((lv) => (
                <li key={lv.id} className="flex items-center justify-between py-2">
                  <div>
                    <span className="text-sm font-medium">{lv.name}</span>
                    <span className="ml-2 text-xs text-muted-foreground">
                      urutan {lv.order}
                      {lv.leaveTypeId ? '' : ' · semua jenis'}
                      {lv.approverRole ? ` · role ${lv.approverRole}` : ''}
                    </span>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => deleteLevel.mutate(lv.id)}
                    disabled={deleteLevel.isPending}
                  >
                    Hapus
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

