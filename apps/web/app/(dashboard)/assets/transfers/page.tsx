'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useAssetTransfers, useCreateAssetTransfer, useApproveAssetTransfer, useRejectAssetTransfer, useCancelAssetTransfer } from '@/lib/hooks/benefits';
import { createAssetTransferSchema, type CreateAssetTransferInput } from '@/lib/schemas/benefits';
import { usePermission } from '@/lib/hooks/use-permission';
import { AccessDenied } from '@/components/access-denied';
import { AssetSearch } from '@/components/asset-search';
import { EmployeeSearch } from '@/components/employee-search';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { TableSkeleton, ErrorState, EmptyState, PageSkeleton } from '@/components/ui/data-states';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Pagination } from '@/components/ui/pagination';
import { useToast } from '@/lib/toast';
import { Plus, Search } from 'lucide-react';

const statusVariant: Record<string, 'success' | 'warning' | 'destructive' | 'secondary'> = {
  PENDING: 'warning',
  APPROVED: 'success',
  REJECTED: 'destructive',
  CANCELLED: 'secondary',
  COMPLETED: 'success',
};

const STATUS_OPTIONS = ['ALL', 'PENDING', 'APPROVED', 'REJECTED', 'CANCELLED', 'COMPLETED'];

const TEXTAREA_CLASS =
  'flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2';

export default function AssetTransfersPage() {
  const { allowed: canRead, ready } = usePermission('assets:transfer:read');
  const { allowed: canCreate } = usePermission('assets:transfer:create');
  const { allowed: canApprove } = usePermission('assets:transfer:approve');

  const list = useAssetTransfers(canRead && ready);
  const createMutation = useCreateAssetTransfer();
  const approveMutation = useApproveAssetTransfer();
  const rejectMutation = useRejectAssetTransfer();
  const cancelMutation = useCancelAssetTransfer();
  const { toast } = useToast();

  const [createOpen, setCreateOpen] = useState(false);

  const form = useForm<CreateAssetTransferInput>({
    resolver: zodResolver(createAssetTransferSchema),
    defaultValues: { assetId: '', toEmployeeId: '', reason: '', notes: '' },
  });

  function onCreateSubmit(data: CreateAssetTransferInput) {
    createMutation.mutate(
      { ...data, toEmployeeId: data.toEmployeeId || undefined },
      {
        onSuccess: () => {
          setCreateOpen(false);
          form.reset();
          toast('Mutasi aset berhasil diajukan', 'success');
        },
      },
    );
  }

  if (!ready) return <PageSkeleton />;
  if (!canRead) return <AccessDenied permission="assets:transfer:read" />;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Mutasi / Transfer Aset</h1>
          <p className="text-sm text-muted-foreground">Pindahkan aset antar karyawan atau kembalikan ke stok</p>
        </div>
        {canCreate && (
          <Dialog open={createOpen} onOpenChange={setCreateOpen}>
            <DialogTrigger asChild>
              <Button>
                <Plus className="mr-2 h-4 w-4" />
                Mutasi Baru
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Ajukan Mutasi Aset</DialogTitle>
              </DialogHeader>
              <form onSubmit={form.handleSubmit(onCreateSubmit)} className="space-y-4">
                <AssetSearch
                  value={form.watch('assetId') || ''}
                  onChange={(id) => form.setValue('assetId', id)}
                  label="Aset"
                />
                {form.formState.errors.assetId && (
                  <p className="text-xs text-destructive">{form.formState.errors.assetId.message}</p>
                )}
                <EmployeeSearch
                  value={form.watch('toEmployeeId') || ''}
                  onChange={(id) => form.setValue('toEmployeeId', id)}
                  label="Pemegang Baru (opsional — kosongkan untuk kembali ke stok)"
                />
                <div className="space-y-2">
                  <Label htmlFor="at-reason">Alasan</Label>
                  <textarea
                    id="at-reason"
                    aria-label="Alasan"
                    rows={2}
                    className={TEXTAREA_CLASS}
                    placeholder="mis. Penyesuaian divisi"
                    {...form.register('reason')}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="at-notes">Catatan</Label>
                  <Input id="at-notes" {...form.register('notes')} />
                </div>
                <Button type="submit" disabled={createMutation.isPending} className="w-full">
                  {createMutation.isPending ? 'Mengajukan…' : 'Ajukan Mutasi'}
                </Button>
              </form>
            </DialogContent>
          </Dialog>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-64">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Cari aset, alasan…"
            value={list.search}
            onChange={(e) => list.setSearch(e.target.value)}
            className="pl-8"
          />
        </div>
        <Select value={list.status || 'ALL'} onValueChange={(v) => list.setStatus(v === 'ALL' ? '' : v)}>
          <SelectTrigger className="w-44">
            <SelectValue placeholder="Semua Status" />
          </SelectTrigger>
          <SelectContent>
            {STATUS_OPTIONS.map((s) => (
              <SelectItem key={s} value={s}>
                {s === 'ALL' ? 'Semua Status' : s}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {list.isLoading && <TableSkeleton rows={5} columns={7} />}
      {list.error && <ErrorState onRetry={() => list.refetch()} />}

      {!list.isLoading && !list.error && list.rows.length === 0 && (
        <EmptyState title="Belum ada mutasi" description="Mutasi aset akan muncul setelah diajukan." />
      )}

      {!list.isLoading && !list.error && list.rows.length > 0 && (
        <Card>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-xs text-muted-foreground">
                    <th className="px-4 py-3 font-medium">Tanggal</th>
                    <th className="px-4 py-3 font-medium">Aset</th>
                    <th className="px-4 py-3 font-medium">Dari</th>
                    <th className="px-4 py-3 font-medium">Ke</th>
                    <th className="px-4 py-3 font-medium">Alasan</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {list.rows.map((t: any) => (
                    <tr key={t.id} className="hover:bg-muted/50">
                      <td className="px-4 py-3 text-xs text-muted-foreground">
                        {new Date(t.createdAt).toLocaleDateString('id-ID')}
                      </td>
                      <td className="max-w-[200px] px-4 py-3">
                        <p className="truncate font-medium">{t.asset?.name || '—'}</p>
                        <p className="truncate font-mono text-xs text-muted-foreground">{t.asset?.code}</p>
                      </td>
                      <td className="px-4 py-3">{t.fromEmployee?.fullName || '—'}</td>
                      <td className="px-4 py-3">
                        {t.toEmployee ? (
                          t.toEmployee.fullName
                        ) : (
                          <Badge variant="secondary" className="text-[10px]">
                            Stok
                          </Badge>
                        )}
                      </td>
                      <td className="max-w-[200px] truncate px-4 py-3 text-muted-foreground">{t.reason || '—'}</td>
                      <td className="px-4 py-3">
                        <Badge variant={(statusVariant[t.status] || 'secondary') as any}>{t.status}</Badge>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1">
                          {canApprove && t.status === 'PENDING' && (
                            <>
                              <Button size="sm" variant="outline" disabled={approveMutation.isPending} onClick={() => approveMutation.mutate(t.id)}>
                                Setujui
                              </Button>
                              <Button size="sm" variant="destructive" disabled={rejectMutation.isPending} onClick={() => rejectMutation.mutate(t.id)}>
                                Tolak
                              </Button>
                            </>
                          )}
                          {canCreate && t.status === 'PENDING' && (
                            <Button size="sm" variant="ghost" disabled={cancelMutation.isPending} onClick={() => cancelMutation.mutate(t.id)}>
                              Batalkan
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      <Pagination page={list.page} pageSize={20} total={list.total} onPageChange={list.setPage} />
    </div>
  );
}