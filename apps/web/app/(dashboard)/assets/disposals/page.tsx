'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useAssetDisposals, useCreateAssetDisposal, useApproveAssetDisposal, useRejectAssetDisposal, useCancelAssetDisposal } from '@/lib/hooks/benefits';
import { createAssetDisposalSchema, type CreateAssetDisposalInput } from '@/lib/schemas/benefits';
import { usePermission } from '@/lib/hooks/use-permission';
import { AccessDenied } from '@/components/access-denied';
import { AssetSearch } from '@/components/asset-search';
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

export default function AssetDisposalsPage() {
  const { allowed: canRead, ready } = usePermission('assets:disposal:read');
  const { allowed: canCreate } = usePermission('assets:disposal:create');
  const { allowed: canApprove } = usePermission('assets:disposal:approve');

  const list = useAssetDisposals(canRead && ready);
  const createMutation = useCreateAssetDisposal();
  const approveMutation = useApproveAssetDisposal();
  const rejectMutation = useRejectAssetDisposal();
  const cancelMutation = useCancelAssetDisposal();
  const { toast } = useToast();

  const [createOpen, setCreateOpen] = useState(false);

  const form = useForm<CreateAssetDisposalInput>({
    resolver: zodResolver(createAssetDisposalSchema),
    defaultValues: { assetId: '', disposalDate: '', reason: '', notes: '' },
  });

  function onCreateSubmit(data: CreateAssetDisposalInput) {
    createMutation.mutate(data, {
      onSuccess: () => {
        setCreateOpen(false);
        form.reset();
        toast('Permintaan penghapusan aset diajukan', 'success');
      },
    });
  }

  if (!ready) return <PageSkeleton />;
  if (!canRead) return <AccessDenied permission="assets:disposal:read" />;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Penghapusan Aset</h1>
          <p className="text-sm text-muted-foreground">
            Putuskan aset dengan alasan &amp; nilai penjualan — disetujui HR
          </p>
        </div>
        {canCreate && (
          <Dialog open={createOpen} onOpenChange={setCreateOpen}>
            <DialogTrigger asChild>
              <Button>
                <Plus className="mr-2 h-4 w-4" />
                Penghapusan Baru
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Ajukan Penghapusan Aset</DialogTitle>
              </DialogHeader>
              <p className="text-sm text-muted-foreground">
                Persetujuan akan menutup penugasan aktif dan menandai aset sebagai RETIRED.
              </p>
              <form onSubmit={form.handleSubmit(onCreateSubmit)} className="space-y-4">
                <AssetSearch
                  value={form.watch('assetId') || ''}
                  onChange={(id) => form.setValue('assetId', id)}
                  label="Aset"
                />
                {form.formState.errors.assetId && (
                  <p className="text-xs text-destructive">{form.formState.errors.assetId.message}</p>
                )}
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <Label htmlFor="ad-date">Tanggal Pemutusan</Label>
                    <Input id="ad-date" type="date" {...form.register('disposalDate')} />
                    {form.formState.errors.disposalDate && (
                      <p className="text-xs text-destructive">{form.formState.errors.disposalDate.message}</p>
                    )}
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="ad-sale">Nilai Penjualan (Rp)</Label>
                    <Input
                      id="ad-sale"
                      type="number"
                      min={0}
                      {...form.register('saleAmount', {
                        setValueAs: (v) => (v === '' || v === undefined ? undefined : Number(v)),
                      })}
                    />
                    {form.formState.errors.saleAmount && (
                      <p className="text-xs text-destructive">{form.formState.errors.saleAmount.message}</p>
                    )}
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="ad-reason">Alasan Pemutusan</Label>
                  <textarea
                    id="ad-reason"
                    aria-label="Alasan Pemutusan"
                    rows={2}
                    className={TEXTAREA_CLASS}
                    placeholder="mis. Rusak berat / tidak layak pakai"
                    {...form.register('reason')}
                  />
                  {form.formState.errors.reason && (
                    <p className="text-xs text-destructive">{form.formState.errors.reason.message}</p>
                  )}
                </div>
                <div className="space-y-2">
                  <Label htmlFor="ad-notes">Catatan</Label>
                  <Input id="ad-notes" {...form.register('notes')} />
                </div>
                <Button type="submit" disabled={createMutation.isPending} className="w-full">
                  {createMutation.isPending ? 'Mengajukan…' : 'Ajukan Penghapusan'}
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
        <EmptyState
          title="Belum ada penghapusan"
          description="Penghapusan aset akan muncul setelah diajukan."
        />
      )}

      {!list.isLoading && !list.error && list.rows.length > 0 && (
        <Card>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-xs text-muted-foreground">
                    <th className="px-4 py-3 font-medium">Diajukan</th>
                    <th className="px-4 py-3 font-medium">Pemutusan</th>
                    <th className="px-4 py-3 font-medium">Aset</th>
                    <th className="px-4 py-3 font-medium">Alasan</th>
                    <th className="px-4 py-3 font-medium">Penjualan</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {list.rows.map((d: any) => (
                    <tr key={d.id} className="hover:bg-muted/50">
                      <td className="px-4 py-3 text-xs text-muted-foreground">
                        {new Date(d.createdAt).toLocaleDateString('id-ID')}
                      </td>
                      <td className="px-4 py-3 text-xs text-muted-foreground">
                        {d.disposalDate ? new Date(d.disposalDate).toLocaleDateString('id-ID') : '—'}
                      </td>
                      <td className="max-w-[200px] px-4 py-3">
                        <p className="truncate font-medium">{d.asset?.name || '—'}</p>
                        <p className="truncate font-mono text-xs text-muted-foreground">{d.asset?.code}</p>
                      </td>
                      <td className="max-w-[220px] truncate px-4 py-3 text-muted-foreground">{d.reason || '—'}</td>
                      <td className="px-4 py-3">
                        {d.saleAmount != null
                          ? `Rp ${Number(d.saleAmount).toLocaleString('id-ID')}`
                          : '—'}
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={(statusVariant[d.status] || 'secondary') as any}>{d.status}</Badge>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1">
                          {canApprove && d.status === 'PENDING' && (
                            <>
                              <Button size="sm" variant="outline" disabled={approveMutation.isPending} onClick={() => approveMutation.mutate(d.id)}>
                                Setujui
                              </Button>
                              <Button size="sm" variant="destructive" disabled={rejectMutation.isPending} onClick={() => rejectMutation.mutate(d.id)}>
                                Tolak
                              </Button>
                            </>
                          )}
                          {canCreate && d.status === 'PENDING' && (
                            <Button size="sm" variant="ghost" disabled={cancelMutation.isPending} onClick={() => cancelMutation.mutate(d.id)}>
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