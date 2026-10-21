
'use client';

import { useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useOffboardingMilestones, useGenerateDefaultMilestones } from '@/lib/hooks/offboarding-milestones';
import { useOffboardingMilestonesByResignation, useCompleteOffboardingMilestone, useDeleteOffboardingMilestone } from '@/lib/hooks/offboarding-milestones';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table';
import { ArrowLeft, Calendar, CheckCircle } from 'lucide-react';
import { useToast } from '@/lib/toast';

export default function OffboardingSchedulePage() {
  const params = useParams();
  const router = useRouter();
  const { toast } = useToast();
  const [resignationId, setResignationId] = useState('');
  const [showGenerate, setShowGenerate] = useState(false);

  const { data: allMilestones, isLoading, error, refetch } = useOffboardingMilestones(['offboarding-milestones'], { tenantId: params.tenantId as string });
  const generateDefaultMutation = useGenerateDefaultMilestones();
  const completeMutation = useCompleteOffboardingMilestone();
  const deleteMutation = useDeleteOffboardingMilestone();

  const handleGenerateDefaults = async () => {
    try { await generateDefaultMutation.mutateAsync({ tenantId: params.tenantId as string, resignationId }); refetch(); toast('Sukses', 'Default milestones dibuat'); setShowGenerate(false); }
    catch (err: any) { toast(err?.message || 'Gagal membuat milestones', 'error'); }
  };

  const handleComplete = async (milestone: any) => {
    try { await completeMutation.mutateAsync({ tenantId: params.tenantId as string, id: milestone.id, payload: { completedBy: 'HR' } }); refetch(); toast('Sukses', 'Milestone selesai'); }
    catch (err: any) { toast(err?.message || 'Gagal menandai selesai', 'error'); }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Hapus milestone ini?')) return;
    try { await deleteMutation.mutateAsync({ tenantId: params.tenantId as string, id }); refetch(); toast('Sukses', 'Milestone dihapus'); }
    catch (err: any) { toast(err?.message || 'Gagal menghapus milestone', 'error'); }
  };

  const statusLabels: Record<string, string> = { PENDING: 'Pending', COMPLETED: 'Selesai', CANCELLED: 'Dibatalkan' };

  return (
    <div>
      <div className='flex items-center justify-between mb-6'>
        <div>
          <h1 className='text-2xl font-bold'>Offboarding Schedule</h1>
          <p className='text-sm text-muted-foreground'>Kalender tugas offboarding untuk karyawan keluar</p>
        </div>
        <Button variant='outline' onClick={() => router.back()}><ArrowLeft className='h-4 w-4 mr-2' />Kembali</Button>
      </div>

      <Card>
        <CardContent className='p-4'>
          <div className='flex gap-4'>
            <div className='flex-1'>
              <Label>Pilih Resignation Request</Label>
              <Input placeholder='Masukkan ID resignation request...' value={resignationId} onChange={(e) => setResignationId(e.target.value)} />
            </div>
            <Button onClick={() => setShowGenerate(!showGenerate)}>Buat Default Milestones</Button>
          </div>
          {showGenerate && resignationId && (
            <div className='mt-4 p-4 bg-blue-50 rounded-md'>
              <p className='text-sm text-blue-700'>Membuat 6 default milestones (Hapus Akses, Kembalikan Aset, Settlement, Exit Interview, dll.)</p>
              <Button size='sm' variant='outline' className='mt-2' onClick={handleGenerateDefaults}>Konfirmasi</Button>
            </div>
          )}
        </CardContent>
      </Card>

      {isLoading ? <div className='text-center py-8 text-muted-foreground'>Memuat...</div> : error ? <div className='text-center py-8 text-destructive'>{error?.message}</div> : (
        <Card><CardContent className='p-0'>
          <Table>
            <TableHeader><TableRow><TableHead>Tanggal</TableHead><TableHead>Task</TableHead><TableHead>Kategori</TableHead><TableHead>Assignee</TableHead><TableHead>Status</TableHead><TableHead>Aksi</TableHead></TableRow></TableHeader><TableBody>
              {allMilestones?.data?.data?.map((m: any) => (
                <TableRow key={m.id}>
                  <TableCell>
                    <div className='flex items-center gap-2'>
                      <Calendar className='h-4 w-4' />
                      <span className='font-medium'>{new Date(m.milestoneDate).toLocaleDateString('id-ID')}</span>
                      <span className='text-xs text-muted-foreground'>{new Date(m.milestoneDate).toLocaleDateString('id-ID', { weekday: 'long' })}</span>
                    </div>
                  </TableCell>
                  <TableCell><div className='font-medium'>{m.taskName}</div>{m.details && <div className='text-xs text-muted-foreground'>{m.details}</div>}</TableCell>
                  <TableCell><Badge variant='outline'>{m.category}</Badge></TableCell>
                  <TableCell>{m.assignedTo || '-'}</TableCell>
                  <TableCell><Badge variant={m.status === 'COMPLETED' ? 'success' : 'warning'}>{statusLabels[m.status] || m.status}</Badge></TableCell>
                  <TableCell>
                    <Button size='sm' variant='ghost' onClick={() => handleComplete(m)}><CheckCircle className='h-3 w-3' /></Button>
                    <Button size='sm' variant='ghost' onClick={() => handleDelete(m.id)}>Hapus</Button>
                  </TableCell>
                </TableRow>
              ))}
              {(!allMilestones?.data?.data || allMilestones.data.data.length === 0) && <TableRow><TableCell colSpan={6} className='text-center py-8 text-muted-foreground'>Belum ada milestone. Pilih resignation request terlebih dahulu.</TableCell></TableRow>}
            </TableBody>
          </Table>
        </CardContent></Card>
      )}
    </div>
  );
}
