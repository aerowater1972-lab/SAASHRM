'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useEncashLeaveBalance } from '@/lib/hooks/leave';
import { useConvertOvertimeToLeave } from '@/lib/hooks/leave';
import { useEmployees } from '@/lib/hooks/employees';
import { useLeaveTypes } from '@/lib/hooks/leave';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select';
import { PageSkeleton, ErrorState } from '@/components/ui/data-states';
import { ArrowLeft, Coins } from 'lucide-react';

/**
 * P2(m): Encashment sisa saldo cuti -> tunjangan payroll (dipakai saat resign).
 * P2(q): Konversi menit lembur terbayar -> hari cuti (time off in lieu).
 */
export default function LeaveEncashmentPage() {
  const { data: employeesData } = useEmployees();
  const { data: leaveTypes = [] } = useLeaveTypes();
  const employees: any[] = Array.isArray(employeesData) ? employeesData : (employeesData as any)?.data ?? [];
  const encash = useEncashLeaveBalance();
  const convertOt = useConvertOvertimeToLeave();

  const [employeeId, setEmployeeId] = useState('');
  const [leaveTypeId, setLeaveTypeId] = useState('AUTO');
  const [days, setDays] = useState('');
  const [reason, setReason] = useState('');
  const [otRecordId, setOtRecordId] = useState('');
  const [otMinutes, setOtMinutes] = useState('');
  const [result, setResult] = useState<string>('');
  const [err, setErr] = useState('');

  async function handleEncash(e: React.FormEvent) {
    e.preventDefault();
    setErr(''); setResult('');
    try {
      const r: any = await encash.mutateAsync({
        employeeId,
        leaveTypeId: leaveTypeId === 'AUTO' ? undefined : leaveTypeId,
        days: Number(days),
        reason: reason || undefined,
      });
      setResult(`Encashment ${r.days} hari berhasil dicatat${r.adjustment ? ' sebagai payroll adjustment' : ''}.`);
    } catch (e2: any) {
      setErr(e2?.message || 'Gagal melakukan encashment');
    }
  }

  async function handleConvert(e: React.FormEvent) {
    e.preventDefault();
    setErr(''); setResult('');
    try {
      const r: any = await convertOt.mutateAsync({
        overtimeRecordId: otRecordId,
        leaveTypeId: leaveTypeId === 'AUTO' ? undefined : leaveTypeId,
        minutes: otMinutes ? Number(otMinutes) : undefined,
      });
      setResult(`Konversi ${r.minutes} menit lembur -> ${r.days} hari cuti berhasil.`);
    } catch (e2: any) {
      setErr(e2?.message || 'Gagal mengonversi lembur');
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <Link href="/leaves">
          <Button variant="ghost" size="icon" aria-label="Kembali"><ArrowLeft className="h-5 w-5" /></Button>
        </Link>
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Encashment & Konversi Lembur</h1>
          <p className="text-sm text-muted-foreground">
            Encash sisa saldo cuti (resign) atau konversi lembur terbayar menjadi hari cuti.
          </p>
        </div>
      </div>

      {err && <div className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">{err}</div>}
      {result && <div className="rounded-md bg-emerald-500/10 p-3 text-sm text-emerald-600">{result}</div>}

      <div className="grid gap-6 lg:grid-cols-2">
        {/* P2(m): Encashment */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm flex items-center gap-2"><Coins className="h-4 w-4" /> Encashment Saldo Cuti</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleEncash} className="space-y-4">
              <div className="space-y-2">
                <Label>Karyawan</Label>
                <Select value={employeeId} onValueChange={setEmployeeId}>
                  <SelectTrigger><SelectValue placeholder="Pilih karyawan" /></SelectTrigger>
                  <SelectContent>
                    {employees.map((e: any) => (
                      <SelectItem key={e.id} value={e.id}>{e.fullName || e.employeeId}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Jenis Cuti</Label>
                <Select value={leaveTypeId} onValueChange={setLeaveTypeId}>
                  <SelectTrigger><SelectValue placeholder="Otomatis (tahunan)" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="AUTO">Otomatis (tahunan)</SelectItem>
                    {leaveTypes.map((t: any) => (
                      <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <Input label="Jumlah Hari" type="number" step="0.5" min="1" value={days} onChange={(e) => setDays(e.target.value)} required />
              <Input label="Alasan (mis. resign)" value={reason} onChange={(e) => setReason(e.target.value)} />
              <Button type="submit" disabled={encash.isPending || !employeeId || !days}>
                {encash.isPending ? 'Memproses…' : 'Lakukan Encashment'}
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* P2(q): Konversi lembur -> cuti */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm">Konversi Lembur &rarr; Cuti</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleConvert} className="space-y-4">
              <Input label="ID Record Lembur (OvertimeRecord)" value={otRecordId} onChange={(e) => setOtRecordId(e.target.value)} required />
              <Input label="Menit (opsional; kosong = seluruh payable)" type="number" min="1" value={otMinutes} onChange={(e) => setOtMinutes(e.target.value)} />
              <div className="space-y-2">
                <Label>Jenis Cuti Tujuan</Label>
                <Select value={leaveTypeId} onValueChange={setLeaveTypeId}>
                  <SelectTrigger><SelectValue placeholder="Otomatis (tahunan)" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="AUTO">Otomatis (tahunan)</SelectItem>
                    {leaveTypes.map((t: any) => (
                      <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <p className="text-xs text-muted-foreground">Rasio: 480 menit (8 jam) = 1 hari cuti.</p>
              <Button type="submit" disabled={convertOt.isPending || !otRecordId}>
                {convertOt.isPending ? 'Memproses…' : 'Konversi ke Cuti'}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}