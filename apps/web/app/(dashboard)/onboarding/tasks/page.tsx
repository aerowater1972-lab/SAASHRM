
'use client';

import { useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useOnboardingTasks, useOnboardingTasksByEmployee, useCreateOnboardingTask, useCompleteOnboardingTask, useDeleteOnboardingTask } from '@/lib/hooks/onboarding-tasks';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/input';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select';
import { PageSkeleton, ErrorState } from '@/components/ui/data-states';
import { Plus, CheckCircle, Edit3, Trash2, User, Calendar } from 'lucide-react';
import { useToast } from '@/lib/toast';
import { fetchEmployee } from '@/lib/api/employees';

type TaskStatus = 'PENDING' | 'DONE';

const ownerTeamLabels: Record<string, string> = { HR: 'HR', IT: 'IT', FINANCE: 'Finance' };

export default function OnboardingTasksPage() {
  const params = useParams();
  const { toast } = useToast();
  const [employeeId, setEmployeeId] = useState(params.employeeId as string || '');
  const [showCreate, setShowCreate] = useState(false);
  const [editingTask, setEditingTask] = useState<any>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [ownerTeam, setOwnerTeam] = useState<'HR' | 'IT' | 'FINANCE'>('HR');
  const [ownerEmployeeId, setOwnerEmployeeId] = useState('');
  const [dueDate, setDueDate] = useState('');

  const { data: tasksQuery, isLoading, error, refetch } = useOnboardingTasks(
    ['onboarding-tasks'], { tenantId: params.tenantId as string, employeeId: employeeId || undefined, page: 1 }
  );
  const { data: completion } = useOnboardingTasksByEmployee(params.tenantId as string, employeeId);

  const createMutation = useCreateOnboardingTask();
  const completeMutation = useCompleteOnboardingTask();
  const deleteMutation = useDeleteOnboardingTask();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await createMutation.mutateAsync({ tenantId: params.tenantId as string, employeeId, payload: { title, description, ownerTeam, ownerEmployeeId: ownerEmployeeId || undefined, dueDate: dueDate || undefined } });
      refetch();
      toast('Sukses', 'Task onboarding berhasil ditambahkan');
      setTitle(''); setDescription(''); setOwnerTeam('HR'); setOwnerEmployeeId(''); setDueDate('');
      setShowCreate(false); setEditingTask(null);
    } catch (err: any) { toast(err?.message || 'Gagal menambahkan task', 'error'); }
  };

  const handleComplete = async (task: any) => {
    try {
      await completeMutation.mutateAsync({ tenantId: params.tenantId as string, id: task.id, payload: { completedBy: 'HR' } });
      refetch(); toast('Sukses', 'Task diselesaikan');
    } catch (err: any) { toast(err?.message || 'Gagal menyelesaikan task', 'error'); }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Hapus task ini?')) return;
    try { await deleteMutation.mutateAsync({ tenantId: params.tenantId as string, id }); refetch(); toast('Sukses', 'Task dihapus'); }
    catch (err: any) { toast(err?.message || 'Gagal menghapus task', 'error'); }
  };

  return (
    <div>
      <div className='flex items-center justify-between mb-6'>
        <div>
          <h1 className='text-2xl font-bold'>Onboarding Task Management</h1>
          <p className='text-sm text-muted-foreground'>Kelola checklist onboarding untuk karyawan baru</p>
        </div>
        <Button onClick={() => setShowCreate(!showCreate)}><Plus className='h-4 w-4 mr-2' />{showCreate ? 'Batal' : 'Buat Task'}</Button>
      </div>

      <Card className='mb-4'>
        <CardContent className='p-4'>
          <div className='flex gap-4'>
            <div className='flex-1'>
              <Label>Pilih Karyawan</Label>
              <Input placeholder='Cari...' value={employeeId} onChange={(e) => setEmployeeId(e.target.value)} />
            </div>
            {completion?.data && (
              <div className='flex-1'>
                <Label>Progress</Label>
                <div className='text-2xl font-bold'>{completion.data.completionRate || 0}%</div>
                <div className='text-xs text-muted-foreground'>{completion.data.done || 0}/{completion.data.total || 0} tugas</div>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {(showCreate || editingTask) && (
        <Card className='mb-6'>
          <CardContent className='p-6'>
            <h2 className='text-lg font-semibold mb-4'>{editingTask ? 'Edit Task' : 'Buat Task Onboarding'}</h2>
            <form onSubmit={handleSubmit} className='grid grid-cols-1 md:grid-cols-2 gap-4'>
              <div className='md:col-span-2'><Label>Judul</Label><Input value={title} onChange={(e) => setTitle(e.target.value)} required /></div>
              <div className='md:col-span-2'><Label>Deskripsi</Label><Textarea value={description} onChange={(e) => setDescription(e.target.value)} /></div>
              <div><Label>Owner Team</Label><Select value={ownerTeam} onValueChange={(v) => setOwnerTeam(v as any)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value='HR'>HR</SelectItem><SelectItem value='IT'>IT</SelectItem><SelectItem value='FINANCE'>Finance</SelectItem></SelectContent></Select></div>
              <div><Label>Assignee (opsional)</Label><Input value={ownerEmployeeId} onChange={(e) => setOwnerEmployeeId(e.target.value)} placeholder='Employee ID' /></div>
              <div><Label>Jatuh Tempo</Label><Input type='date' value={dueDate} onChange={(e) => setDueDate(e.target.value)} /></div>
              <div className='md:col-span-2'><Button type='submit'>{editingTask ? 'Update' : 'Buat'}</Button><Button variant='ghost' onClick={() => { setShowCreate(false); setEditingTask(null); }}>Batal</Button></div>
            </form>
          </CardContent>
        </Card>
      )}

      {isLoading ? <PageSkeleton /> : error ? <ErrorState message={error?.message} /> : (
        <Card><CardContent className='p-0'>
          <Table><TableHeader><TableRow><TableHead>Task</TableHead><TableHead>Team</TableHead><TableHead>Assignee</TableHead><TableHead>Due</TableHead><TableHead>Status</TableHead><TableHead>Aksi</TableHead></TableRow></TableHeader><TableBody>
            {tasksQuery?.data?.data?.map((task: any) => (
              <TableRow key={task.id}>
                <TableCell><div className='font-medium'>{task.title}</div>{task.description && <div className='text-xs text-muted-foreground'>{task.description}</div>}</TableCell>
                <TableCell><Badge variant='outline'>{ownerTeamLabels[task.ownerTeam]}</Badge></TableCell>
                <TableCell>{task.ownerEmployeeId ? <div className='flex items-center gap-1'><User className='h-3 w-3' />{task.employee?.employeeId}</div> : <span className='text-xs text-muted-foreground'>-</span>}</TableCell>
                <TableCell>{task.dueDate ? <div className='flex items-center gap-1 text-xs text-muted-foreground'><Calendar className='h-3 w-3' />{new Date(task.dueDate).toLocaleDateString('id-ID')}</div> : <span className='text-xs text-muted-foreground'>-</span>}</TableCell>
                <TableCell><Badge variant={task.status === 'DONE' ? 'success' : 'warning'}>{task.status === 'DONE' ? 'Selesai' : 'Pending'}</Badge></TableCell>
                <TableCell>
                  <div className='flex gap-2'>
                    {task.status === 'PENDING' && <Button size='sm' variant='ghost' onClick={() => handleComplete(task)}><CheckCircle className='h-3 w-3' /></Button>}
                    <Button size='sm' variant='ghost' onClick={() => { setEditingTask(task); setShowCreate(true); }}><Edit3 className='h-3 w-3' /></Button>
                    <Button size='sm' variant='ghost' onClick={() => handleDelete(task.id)}><Trash2 className='h-3 w-3' /></Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
            {(!tasksQuery?.data?.data || tasksQuery.data.data.length === 0) && <TableRow><TableCell colSpan={6} className='text-center py-8 text-muted-foreground'>Belum ada task onboarding. Klik Buat Task untuk menambahkan.</TableCell></TableRow>}
          </TableBody></Table>
        </CardContent></Card>
      )}
    </div>
  );
}
