'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useEmployees } from '@/lib/hooks/employees';
import { useLeaveTypes, useAdjustLeaveBalance } from '@/lib/hooks/leave';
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
 * P1(h): Time Off Transaction — penyesuaian saldo cuti per karyawan.
 * Admin memilih karyawan, jenis cuti, tahun, lalu memberi delta signed
 * (positif menambah kuota, negatif mengurangi) beserta alasan.
 */
export default function AdjustLeaveBalancePage() {
  const currentYear = new Date().getFullYear();
  const [employeeId, setEmployeeId] = useState('');
  const [leaveTypeId, setLeaveTypeId] = useState('');
  const [year, setYear] = useState(String(currentYear));
  const [delta, setDelta] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const { data: employeesData, isLoading: loadingEmployees } = useEmployees({ limit: 200 });
  const { data: leaveTypes = [] } = useLeaveTypes();
  const adjust = useAdjustLeaveBalance();

  const employees: Array<{ id: string; fullName?: string; employeeId?: string }> = useMemo(() => {
    const raw = (employeesData as any)?.data ?? employeesData ?? [];
    return Array.isArray(raw) ? raw : [];
  }, [employeesData]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSuccess('');

    const numericDelta = Number(delta);
    if (!employeeId) return setError('Pilih karyawan terlebih dahulu.');
    if (!leaveTypeId) return setError('Pilih jenis cuti terlebih dahulu.');
    if (!Number.isFinite(numericDelta) || numericDelta === 0) {
      return setError('Delta harus berupa angka tidak nol (contoh: 2 atau -1).');
    }

    try {
      const res = await adjust.mutateAsync({
        employeeId,
        leaveTypeId,
        year: Number(year),
        delta: numericDelta,
        reason: reason || undefined,
      });
      setSuccess(`Saldo diperbarui: ${res.transaction.previous} → ${res.transaction.next} hari.`);
      setDelta('');
      setReason('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyesuaikan saldo');
    }
  }

  if (loadingEmployees) return <PageSkeleton />;

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <Link href="/leaves" className="text-sm text-muted-foreground hover:text-foreground">
          &larr; Kembali
        </Link>
      </div>
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Penyesuaian Saldo Cuti</h1>
        <p className="text-sm text-muted-foreground">
          Time Off Transaction — tambah/kurangi kuota cuti per karyawan.
        </p>
      </div>

      <Card className="max-w-lg">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm">Detail Penyesuaian</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={onSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label>Karyawan</Label>
              <Select value={employeeId} onValueChange={setEmployeeId}>
                <SelectTrigger>
                  <SelectValue placeholder="Pilih karyawan" />
                </SelectTrigger>
                <SelectContent>
                  {employees.map((emp) => (
                    <SelectItem key={emp.id} value={emp.id}>
                      {emp.fullName ?? emp.employeeId ?? emp.id}
                      {emp.employeeId ? ` (${emp.employeeId})` : ''}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Jenis Cuti</Label>
              <Select value={leaveTypeId} onValueChange={setLeaveTypeId}>
                <SelectTrigger>
                  <SelectValue placeholder="Pilih jenis cuti" />
                </SelectTrigger>
                <SelectContent>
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
                <Label>Tahun</Label>
                <Input
                  type="number"
                  value={year}
                  onChange={(e) => setYear(e.target.value)}
                  min={2000}
                  max={2100}
                />
              </div>
              <div className="space-y-2">
                <Label>Delta (hari)</Label>
                <Input
                  type="number"
                  step="0.5"
                  value={delta}
                  onChange={(e) => setDelta(e.target.value)}
                  placeholder="contoh: 2 atau -1"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label>Alasan (opsional)</Label>
              <Input
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="mis. koreksi HR, encashment"
              />
            </div>

            {error && <p className="text-xs text-destructive">{error}</p>}
            {success && <p className="text-xs text-green-600">{success}</p>}

            <Button type="submit" disabled={adjust.isPending}>
              {adjust.isPending ? 'Menyimpan…' : 'Simpan Penyesuaian'}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

