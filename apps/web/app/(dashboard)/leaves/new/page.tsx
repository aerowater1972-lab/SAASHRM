'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { getToken, hasPermission } from '@/lib/api';
import { useLeaveTypes, useCreateLeaveRequest, useCreateLeaveOnBehalf } from '@/lib/hooks/leave';
import { useEmployees } from '@/lib/hooks/employees';
import { uploadLeaveDocument } from '@/lib/api/leave';
import { leaveRequestSchema, type LeaveRequestInput } from '@/lib/schemas/leave';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select';
import { PageSkeleton } from '@/components/ui/data-states';

interface LeaveType { id: string; name: string; code: string }

export default function NewLeavePage() {
  const router = useRouter();
  const { data: leaveTypes = [], isLoading } = useLeaveTypes();
  const createLeaveRequest = useCreateLeaveRequest();
  const createOnBehalf = useCreateLeaveOnBehalf();
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [docName, setDocName] = useState('');
  const [docUploading, setDocUploading] = useState(false);

  // P2(h): slot setengah hari — aktif hanya pada rentang satu tanggal.
  const [halfDaySlot, setHalfDaySlot] = useState<'' | 'AM' | 'PM'>('');
  // P2(h2): cuti per-jam 1-8 (satu tanggal; totalDays = jam/8). Eksklusif dgn half-day.
  const [hoursRequested, setHoursRequested] = useState<number | ''>('');
  // P2(k): pengajuan atas nama (admin dengan izin leave-balances:update).
  const canOnBehalf = hasPermission('leave-balances:update');
  const [onBehalfEmployeeId, setOnBehalfEmployeeId] = useState('');
  const { data: employeesData } = useEmployees(undefined, canOnBehalf);
  const employees: any[] = Array.isArray(employeesData) ? employeesData : (employeesData as any)?.data ?? [];

  const form = useForm<LeaveRequestInput>({
    resolver: zodResolver(leaveRequestSchema),
    defaultValues: { leaveTypeId: '', startDate: '', endDate: '', reason: '', documentUrl: '' },
  });

  // Sinkronkan startDate=endDate & totalDays saat half-day dipilih.
  function handleHalfDayChange(slot: '' | 'AM' | 'PM') {
    setHalfDaySlot(slot);
    if (slot) setHoursRequested('');
    const start = form.getValues('startDate');
    if (slot && start) {
      form.setValue('endDate', start, { shouldValidate: true });
      form.setValue('totalDays', 0.5, { shouldValidate: true });
      form.setValue('hoursRequested', undefined, { shouldValidate: true });
    } else if (!slot) {
      form.setValue('totalDays', undefined, { shouldValidate: true });
    }
  }

  // P2(h2): pilih jam 1-8 — kunci satu tanggal, totalDays = jam/8.
  function handleHoursChange(v: string) {
    const n = v === '' ? '' : Number(v);
    setHoursRequested(n as number | '');
    setHalfDaySlot('');
    form.setValue('halfDaySlot', undefined, { shouldValidate: true });
    const start = form.getValues('startDate');
    if (typeof n === 'number' && Number.isFinite(n) && start) {
      form.setValue('endDate', start, { shouldValidate: true });
      form.setValue('totalDays', Math.round((n / 8) * 100) / 100, { shouldValidate: true });
      form.setValue('hoursRequested', n, { shouldValidate: true });
    } else if (v === '') {
      form.setValue('hoursRequested', undefined, { shouldValidate: true });
      form.setValue('totalDays', undefined, { shouldValidate: true });
    }
  }

  function handleStartDateChange(e: React.ChangeEvent<HTMLInputElement>) {
    form.setValue('startDate', e.target.value, { shouldValidate: true });
    if (halfDaySlot) {
      form.setValue('endDate', e.target.value, { shouldValidate: true });
      form.setValue('totalDays', 0.5, { shouldValidate: true });
    } else if (typeof hoursRequested === 'number') {
      form.setValue('endDate', e.target.value, { shouldValidate: true });
      form.setValue('totalDays', Math.round((hoursRequested / 8) * 100) / 100, { shouldValidate: true });
      form.setValue('hoursRequested', hoursRequested, { shouldValidate: true });
    }
  }

  async function handleDocChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setDocUploading(true); setError('');
    try {
      const res = await uploadLeaveDocument(file);
      form.setValue('documentUrl', res.documentUrl, { shouldValidate: true });
      setDocName(res.fileName || file.name);
    } catch (err: any) { setError(err.message || 'Gagal mengunggah lampiran'); }
    finally { setDocUploading(false); }
  }

  const employeeId = (() => { try { const t = getToken(); if (!t) return null; return JSON.parse(atob(t.split('.')[1])).employeeId; } catch { return null; } })();

  if (isLoading) return <PageSkeleton />;

  if (!employeeId) {
    return (
      <div className="space-y-4">
        <Link href="/leaves" className="text-sm text-muted-foreground hover:text-foreground">&larr; Kembali</Link>
        <Card><CardContent className="p-6"><p className="text-muted-foreground">Akun Anda tidak memiliki profil karyawan.</p></CardContent></Card>
      </div>
    );
  }

  async function onSubmit(data: LeaveRequestInput) {
    if (new Date(data.endDate) < new Date(data.startDate)) {
      form.setError('endDate', { message: 'Tanggal selesai harus setelah tanggal mulai' });
      return;
    }
    setSaving(true); setError('');
    try {
      // P2(h): pastikan halfDaySlot & totalDays dari state lokal ikut terkirim.
      const payload: LeaveRequestInput = {
        ...data,
        ...(halfDaySlot ? { halfDaySlot, totalDays: 0.5 } : {}),
      };
      // P2(k): bila admin memilih karyawan target, ajukan atas nama dia.
      if (canOnBehalf && onBehalfEmployeeId) {
        const req = await createOnBehalf.mutateAsync({ ...payload, employeeId: onBehalfEmployeeId });
        router.push(`/leaves/${req.id}`);
        return;
      }
      const req = await createLeaveRequest.mutateAsync(payload);
      router.push(`/leaves/${req.id}`);
    } catch (e: any) { setError(e.message); }
    finally { setSaving(false); }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <Link href="/leaves" className="text-sm text-muted-foreground hover:text-foreground">&larr; Kembali</Link>
      </div>
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Pengajuan Cuti Baru</h1>
        <p className="text-sm text-muted-foreground">Ajukan cuti atau izin baru</p>
      </div>

      {error && <div className="bg-destructive/10 text-destructive p-3 rounded-lg text-sm">{error}</div>}

      <form onSubmit={form.handleSubmit(onSubmit)}>
        <Card className="max-w-md">
          <CardHeader className="pb-3"><CardTitle className="text-sm">Detail Cuti</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            {/* P2(k): pengajuan atas nama — hanya untuk admin/HR */}
            {canOnBehalf && (
              <div className="space-y-2">
                <Label>Atas Nama (opsional)</Label>
                <Select value={onBehalfEmployeeId} onValueChange={setOnBehalfEmployeeId}>
                  <SelectTrigger><SelectValue placeholder="Diri sendiri" /></SelectTrigger>
                  <SelectContent>
                    {employees.map((emp: any) => (
                      <SelectItem key={emp.id} value={emp.id}>
                        {emp.fullName || emp.employeeId}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">Kosongkan untuk mengajukan atas nama Anda sendiri.</p>
              </div>
            )}

            <div className="space-y-2">
              <Label>Jenis Cuti</Label>
              <Controller
                control={form.control}
                name="leaveTypeId"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger><SelectValue placeholder="Pilih jenis cuti" /></SelectTrigger>
                    <SelectContent>
                      {leaveTypes.map((lt: LeaveType) => (
                        <SelectItem key={lt.id} value={lt.id}>{lt.name} ({lt.code})</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
              {form.formState.errors.leaveTypeId && <p className="text-xs text-destructive">{form.formState.errors.leaveTypeId.message}</p>}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <Input label="Tanggal Mulai" type="date" {...form.register('startDate', { onChange: handleStartDateChange })} />
              <Input label="Tanggal Selesai" type="date" disabled={!!halfDaySlot} {...form.register('endDate')} />
            </div>
            {form.formState.errors.startDate && <p className="text-xs text-destructive">{form.formState.errors.startDate.message}</p>}
            {form.formState.errors.endDate && <p className="text-xs text-destructive">{form.formState.errors.endDate.message}</p>}

            {/* P2(h): opsi setengah hari (pagi/siang) */}
            <div className="space-y-2">
              <Label>Durasi</Label>
              <Select value={halfDaySlot || 'FULL'} onValueChange={(v) => handleHalfDayChange(v === 'FULL' ? '' : (v as 'AM' | 'PM'))}>
                <SelectTrigger><SelectValue placeholder="Hari penuh" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="FULL">Hari penuh</SelectItem>
                  <SelectItem value="AM">Setengah hari — Pagi (AM)</SelectItem>
                  <SelectItem value="PM">Setengah hari — Siang (PM)</SelectItem>
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">Setengah hari = 0,5 hari, hanya berlaku pada satu tanggal.</p>
            </div>

            <div className="space-y-2">
              <Label>Alasan</Label>
              <textarea aria-label="Alasan"
                rows={3}
                className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                {...form.register('reason')}
              />
              {form.formState.errors.reason && <p className="text-xs text-destructive">{form.formState.errors.reason.message}</p>}
            </div>

            {/* P0(b): lampiran pendukung — wajib bila jenis cuti requiresDocument */}
            <div className="space-y-2">
              <Label htmlFor="leave-doc">Lampiran (PDF/JPG/PNG/WEBP, maks 5MB)</Label>
              <Input id="leave-doc" type="file" accept=".pdf,.jpg,.jpeg,.png,.webp" onChange={handleDocChange} disabled={docUploading} />
              {docUploading && <p className="text-xs text-muted-foreground">Mengunggah…</p>}
              {docName && !docUploading && <p className="text-xs text-muted-foreground">Terlampir: {docName}</p>}
              <input type="hidden" {...form.register('documentUrl')} />
            </div>

            <Button type="submit" disabled={saving || docUploading}>{saving ? 'Mengirim…' : 'Ajukan'}</Button>
          </CardContent>
        </Card>
      </form>
    </div>
  );
}
