'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useForms, useDeleteForm, usePublishForm, useCloseForm, useDuplicateForm, useDistributeForm } from '@/lib/hooks/use-forms';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { PageSkeleton, ErrorState, EmptyState } from '@/components/ui/data-states';
import { Plus, ClipboardList, BarChart3, Trash2, Eye, Copy, Send, Lock, Pencil } from 'lucide-react';

const statusVariant: Record<string, 'success' | 'warning' | 'info' | 'secondary' | 'destructive'> = {
  DRAFT: 'secondary',
  ACTIVE: 'success',
  CLOSED: 'info',
  ARCHIVED: 'destructive',
};

const typeLabel: Record<string, string> = {
  FORM: 'Form',
  SURVEY: 'Survey',
  POLL: 'Polling',
};

export default function FormsListPage() {
  const router = useRouter();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  const params: Record<string, unknown> = { page, limit: 20 };
  if (search.trim()) params.search = search.trim();
  if (typeFilter !== 'all') params.type = typeFilter;
  if (statusFilter !== 'all') params.status = statusFilter;

  const { data, isLoading, error, refetch } = useForms(params as any);
  const deleteMutation = useDeleteForm();
  const publishMutation = usePublishForm();
  const closeMutation = useCloseForm();
  const duplicateMutation = useDuplicateForm();
  const distributeMutation = useDistributeForm();

  if (isLoading) return <PageSkeleton />;
  if (error) return <ErrorState message={(error as any)?.message || 'Gagal memuat data'} onRetry={() => refetch()} />;

  const forms = data?.data ?? [];
  const totalPages = data?.meta?.totalPages ?? 1;

  async function handleDelete(id: string) {
    if (!confirm('Hapus form ini?')) return;
    try { await deleteMutation.mutateAsync(id); } catch {}
  }

  async function handlePublish(id: string) {
    if (!confirm('Publikasikan form ini? Form akan terbuka untuk diisi.')) return;
    try { await publishMutation.mutateAsync(id); } catch (e: any) { alert(e?.message || 'Gagal mempublikasikan'); }
  }

  async function handleClose(id: string) {
    if (!confirm('Tutup form ini? Pengisian baru tidak akan diterima.')) return;
    try { await closeMutation.mutateAsync(id); } catch {}
  }

  async function handleDuplicate(id: string) {
    try { await duplicateMutation.mutateAsync(id); } catch {}
  }

  async function handleDistribute(id: string) {
    const message = prompt('Pesan notifikasi untuk karyawan (opsional):');
    if (message === null) return;
    try {
      const res = await distributeMutation.mutateAsync({ id, message: message || undefined });
      alert(`Form didistribusikan ke ${res.sent} karyawan.`);
    } catch (e: any) {
      alert(e?.message || 'Gagal mendistribusikan form');
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Forms, Surveys & Polling</h1>
          <p className="text-sm text-muted-foreground">Buat form, survey, dan polling untuk karyawan</p>
        </div>
        <Button onClick={() => router.push('/forms/new')}>
          <Plus className="mr-2 h-4 w-4" /> Form Baru
        </Button>
      </div>

      <Card>
        <CardHeader className="pb-3"><CardTitle className="text-sm">Daftar Form</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <Input
              placeholder="Cari judul form..."
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              className="max-w-xs"
            />
            <Select value={typeFilter} onValueChange={(v) => { setTypeFilter(v); setPage(1); }}>
              <SelectTrigger className="w-[140px]"><SelectValue placeholder="Tipe" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Semua Tipe</SelectItem>
                <SelectItem value="FORM">Form</SelectItem>
                <SelectItem value="SURVEY">Survey</SelectItem>
                <SelectItem value="POLL">Polling</SelectItem>
              </SelectContent>
            </Select>
            <Select value={statusFilter} onValueChange={(v) => { setStatusFilter(v); setPage(1); }}>
              <SelectTrigger className="w-[150px]"><SelectValue placeholder="Status" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Semua Status</SelectItem>
                <SelectItem value="DRAFT">Draft</SelectItem>
                <SelectItem value="ACTIVE">Aktif</SelectItem>
                <SelectItem value="CLOSED">Ditutup</SelectItem>
                <SelectItem value="ARCHIVED">Diarsipkan</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {forms.length === 0 ? (
            <EmptyState description="Belum ada form. Klik Form Baru untuk membuat." />
          ) : (
            <>

              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Judul</TableHead>
                    <TableHead>Tipe</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Anonim</TableHead>
                    <TableHead>Jadwal</TableHead>
                    <TableHead className="text-right">Respon</TableHead>
                    <TableHead className="text-right">Aksi</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {forms.map((f: any) => (
                    <TableRow key={f.id}>
                      <TableCell className="font-medium">{f.title}</TableCell>
                      <TableCell><Badge variant="outline">{typeLabel[f.type] || f.type}</Badge></TableCell>
                      <TableCell><Badge variant={statusVariant[f.status] || 'secondary'}>{f.status}</Badge></TableCell>
                      <TableCell>{f.isAnonymous ? 'Ya' : 'Tidak'}</TableCell>
                      <TableCell className="text-xs">
                        {f.startDate ? new Date(f.startDate).toLocaleDateString('id-ID') : '—'}
                        {' s/d '}
                        {f.endDate ? new Date(f.endDate).toLocaleDateString('id-ID') : 'Tanpa batas'}
                      </TableCell>
                      <TableCell className="text-right">{f._count?.responses ?? 0}</TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-1">
                          <Button variant="ghost" size="icon" aria-label="Respon" onClick={() => router.push(`/forms/${f.id}/responses`)} title="Respon"><Eye className="h-4 w-4" /></Button>
                          <Button variant="ghost" size="icon" aria-label="Analitik" onClick={() => router.push(`/forms/${f.id}/analytics`)} title="Analitik"><BarChart3 className="h-4 w-4" /></Button>
                          {f.status === 'DRAFT' && (
                            <Button variant="ghost" size="icon" aria-label="Edit" onClick={() => router.push(`/forms/new?id=${f.id}`)} title="Edit"><Pencil className="h-4 w-4" /></Button>
                          )}
                          {f.status === 'DRAFT' && (
                            <Button variant="ghost" size="icon" aria-label="Publikasikan" onClick={() => handlePublish(f.id)} title="Publikasikan"><Send className="h-4 w-4" /></Button>
                          )}
                          {f.status === 'ACTIVE' && (
                            <Button variant="ghost" size="icon" aria-label="Distribusikan" onClick={() => handleDistribute(f.id)} title="Distribusikan ke karyawan"><ClipboardList className="h-4 w-4" /></Button>
                          )}
                          {f.status === 'ACTIVE' && (
                            <Button variant="ghost" size="icon" aria-label="Tutup" onClick={() => handleClose(f.id)} title="Tutup form"><Lock className="h-4 w-4" /></Button>
                          )}
                          <Button variant="ghost" size="icon" aria-label="Duplikat" onClick={() => handleDuplicate(f.id)} title="Duplikat"><Copy className="h-4 w-4" /></Button>
                          <Button variant="ghost" size="icon" aria-label="Hapus" onClick={() => handleDelete(f.id)} title="Hapus"><Trash2 className="h-4 w-4 text-destructive" /></Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>


              <div className="mt-4 flex items-center justify-between">
                <span className="text-xs text-muted-foreground">Halaman {page} dari {totalPages}</span>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Sebelumnya</Button>
                  <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>Selanjutnya</Button>
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

