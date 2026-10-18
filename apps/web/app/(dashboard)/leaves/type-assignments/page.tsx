'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useQueryClient } from '@tanstack/react-query';
import { useLeaveTypes } from '@/lib/hooks/leave';
import { fetchLeaveTypeAssignments, setLeaveTypeAssignments } from '@/lib/api/leave';
import { useDepartments } from '@/lib/hooks/organization';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select';
import { PageSkeleton, ErrorState } from '@/components/ui/data-states';
import { ArrowLeft, Building2 } from 'lucide-react';

/**
 * P2(p): assignment jenis cuti per unit organisasi (department).
 * Kosongkan = jenis cuti berlaku global (semua department).
 */
export default function LeaveTypeAssignmentsPage() {
  const qc = useQueryClient();
  const { data: leaveTypes = [], isLoading, error, refetch } = useLeaveTypes();
  const { data: departments = [] } = useDepartments();

  const [leaveTypeId, setLeaveTypeId] = useState('');
  const [assigned, setAssigned] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');

  async function loadAssignments(id: string) {
    setLeaveTypeId(id);
    setMsg('');
    try {
      const rows = await fetchLeaveTypeAssignments(id);
      setAssigned(rows.map((r) => r.departmentId));
    } catch {
      setAssigned([]);
    }
  }

  function toggleDept(deptId: string) {
    setAssigned((prev) =>
      prev.includes(deptId) ? prev.filter((x) => x !== deptId) : [...prev, deptId],
    );
  }

  async function save() {
    if (!leaveTypeId) return;
    setSaving(true); setMsg('');
    try {
      await setLeaveTypeAssignments(leaveTypeId, assigned);
      setMsg(assigned.length === 0
        ? 'Tersimpan — jenis cuti berlaku global (semua department).'
        : `Tersimpan — berlaku untuk ${assigned.length} department.`);
      qc.invalidateQueries({ queryKey: ['leave-type-assignments', leaveTypeId] });
    } catch (e: any) {
      setMsg(e?.message || 'Gagal menyimpan assignment');
    } finally {
      setSaving(false);
    }
  }

  if (isLoading) return <PageSkeleton />;
  if (error) return <ErrorState message={error instanceof Error ? error.message : 'Gagal memuat jenis cuti'} onRetry={() => refetch()} />;

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <Link href="/leaves"><Button variant="ghost" size="icon" aria-label="Kembali"><ArrowLeft className="h-5 w-5" /></Button></Link>
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Assignment Jenis Cuti per Unit</h1>
          <p className="text-sm text-muted-foreground">Batasi jenis cuti hanya untuk department tertentu (kosongkan = global)</p>
        </div>
      </div>

      <Card className="max-w-2xl">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm flex items-center gap-2"><Building2 className="h-4 w-4" /> Pilih Jenis Cuti</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <Select value={leaveTypeId} onValueChange={loadAssignments}>
            <SelectTrigger><SelectValue placeholder="Pilih jenis cuti" /></SelectTrigger>
            <SelectContent>
              {leaveTypes.map((t: any) => (
                <SelectItem key={t.id} value={t.id}>{t.name} ({t.code})</SelectItem>
              ))}
            </SelectContent>
          </Select>

          {msg && <div className="rounded-md bg-muted p-3 text-sm">{msg}</div>}

          {leaveTypeId && (
            <div className="space-y-3">
              <Label>Department yang diizinkan (kosongkan = global)</Label>
              {departments.length === 0 ? (
                <p className="text-sm text-muted-foreground">Belum ada department terdaftar.</p>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  {departments.map((d: any) => (
                    <label key={d.id} className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        className="h-4 w-4 accent-primary"
                        checked={assigned.includes(d.id)}
                        onChange={() => toggleDept(d.id)}
                      />
                      {d.name}
                    </label>
                  ))}
                </div>
              )}
              <Button onClick={save} disabled={saving}>{saving ? 'Menyimpan…' : 'Simpan Assignment'}</Button>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}