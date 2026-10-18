'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  useAssetRequests,
  useCreateAssetRequest,
  useApproveAssetRequest,
  useRejectAssetRequest,
  useFulfillAssetRequest,
  useCancelAssetRequest,
  useDeleteAssetRequest,
} from '@/lib/hooks/benefits';
import {
  ASSET_CATEGORIES,
  createAssetRequestSchema,
  fulfillAssetRequestSchema,
  type CreateAssetRequestInput,
  type FulfillAssetRequestInput,
} from '@/lib/schemas/benefits';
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

const categoryLabels: Record<string, string> = {
  LAPTOP: 'Laptop',
  PHONE: 'Ponsel',
  VEHICLE: 'Kendaraan',
  CARD: 'Kartu',
  UNIFORM: 'Seragam',
  TOOL: 'Peralatan',
  OTHER: 'Lainnya',
};

const STATUS_OPTIONS = ['ALL', 'PENDING', 'APPROVED', 'REJECTED', 'CANCELLED', 'COMPLETED'];

const TEXTAREA_CLASS =
  'flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2';

export default function AssetRequestsPage() {
  const { allowed: canRead, ready } = usePermission('assets:request:read');
  const { allowed: canCreate } = usePermission('assets:request:create');
  const { allowed: canApprove } = usePermission('assets:request:approve');
  const { allowed: canDelete } = usePermission('assets:request:delete');

  const list = useAssetRequests(canRead && ready);
  const createMutation = useCreateAssetRequest();
  const approveMutation = useApproveAssetRequest();
  const rejectMutation = useRejectAssetRequest();
  const fulfillMutation = useFulfillAssetRequest();
  const cancelMutation = useCancelAssetRequest();
  const deleteMutation = useDeleteAssetRequest();
  const { toast } = useToast();

  const [createOpen, setCreateOpen] = useState(false);
  const [fulfillTarget, setFulfillTarget] = useState<any | null>(null);

  const createForm = useForm<CreateAssetRequestInput>({
    resolver: zodResolver(createAssetRequestSchema),
    defaultValues: { assetCategory: 'LAPTOP', title: '', description: '', reason: '', quantity: 1, notes: '' },
  });

  const fulfillForm = useForm<FulfillAssetRequestInput>({
    resolver: zodResolver(fulfillAssetRequestSchema),
    defaultValues: { assetId: '', notes: '' },
  });

  function onCreateSubmit(data: CreateAssetRequestInput) {
    createMutation.mutate(data, {
      onSuccess: () => {
        setCreateOpen(false);
        createForm.reset();
        toast('Permintaan aset berhasil diajukan', 'success');
      },
    });
  }

  function onFulfillSubmit(data: FulfillAssetRequestInput) {
    if (!fulfillTarget) return;
    fulfillMutation.mutate(
      { id: fulfillTarget.id, input: data },
      {
        onSuccess: () => {
          setFulfillTarget(null);
          fulfillForm.reset({ assetId: '', notes: '' });
          toast('Permintaan dipenuhi dan aset dialokasikan', 'success');
        },
      },
    );
  }

  if (!ready) return <PageSkeleton />;
  if (!canRead) return <AccessDenied permission="assets:request:read" />;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Permintaan Aset</h1>
          <p className="text-sm text-muted-foreground">Ajukan, setujui, dan penuhi permintaan aset karyawan</p>
        </div>
        {canCreate && (
          <Dialog open={createOpen} onOpenChange={setCreateOpen}>
            <DialogTrigger asChild>
              <Button>
                <Plus className="mr-2 h-4 w-4" />
                Ajukan Permintaan
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Ajukan Permintaan Aset</DialogTitle>
              </DialogHeader>
              <form onSubmit={createForm.handleSubmit(onCreateSubmit)} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="ar-category">Kategori Aset</Label>
                  <select
                    id="ar-category"
                    {...createForm.register('assetCategory')}
                    className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm"
                  >
                    {ASSET_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {categoryLabels[c] || c}
                      </option>
                    ))}
                  </select>
                  {createForm.formState.errors.assetCategory && (
                    <p className="text-xs text-destructive">{createForm.formState.errors.assetCategory.message}</p>
                  )}
                </div>
                <div className="space-y-2">
                  <Label htmlFor="ar-title">Judul</Label>
                  <Input
                    id="ar-title"
                    placeholder="mis. Laptop untuk karyawan baru"
                    {...createForm.register('title')}
                  />
                  {createForm.formState.errors.title && (
                    <p className="text-xs text-destructive">{createForm.formState.errors.title.message}</p>
                  )}
                </div>
                <div className="space-y-2">
                  <Label htmlFor="ar-description">Deskripsi</Label>
                  <textarea
                    id="ar-description"
                    aria-label="Deskripsi"
                    rows={2}
                    className={TEXTAREA_CLASS}
                    placeholder="Spesifikasi / rincian kebutuhan…"
                    {...createForm.register('description')}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="ar-reason">Alasan</Label>
                  <textarea
                    id="ar-reason"
                    aria-label="Alasan"
                    rows={2}
                    className={TEXTAREA_CLASS}
                    placeholder="Mengapa aset ini dibutuhkan?"
                    {...createForm.register('reason')}
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <Label htmlFor="ar-quantity">Jumlah</Label>
                    <Input
                      id="ar-quantity"
                      type="number"
                      min={1}
                      {...createForm.register('quantity', {
                        setValueAs: (v) => (v === '' || v === undefined ? undefined : Number(v)),
                      })}
                    />
                    {createForm.formState.errors.quantity && (
                      <p className="text-xs text-destructive">{createForm.formState.errors.quantity.message}</p>
                    )}
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="ar-notes">Catatan</Label>
                    <Input id="ar-notes" {...createForm.register('notes')} />
                  </div>
                </div>
                <Button type="submit" disabled={createMutation.isPending} className="w-full">
                  {createMutation.isPending ? 'Mengajukan…' : 'Ajukan Permintaan'}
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
            placeholder="Cari judul, deskripsi, alasan…"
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
          title="Belum ada permintaan"
          description="Permintaan aset akan muncul setelah diajukan oleh karyawan."
        />
      )}

      {!list.isLoading && !list.error && list.rows.length > 0 && (
        <Card>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-xs text-muted-foreground">
                    <th className="px-4 py-3 font-medium">Tanggal</th>
                    <th className="px-4 py-3 font-medium">Pemohon</th>
                    <th className="px-4 py-3 font-medium">Kategori</th>
                    <th className="px-4 py-3 font-medium">Judul</th>
                    <th className="px-4 py-3 text-center font-medium">Qty</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {list.rows.map((r: any) => (
                    <tr key={r.id} className="hover:bg-muted/50">
                      <td className="px-4 py-3 text-xs text-muted-foreground">
                        {new Date(r.createdAt).toLocaleDateString('id-ID')}
                      </td>
                      <td className="px-4 py-3 font-medium">{r.requester?.fullName || '—'}</td>
                      <td className="px-4 py-3">
                        <Badge variant="secondary" className="text-[10px]">
                          {categoryLabels[r.assetCategory] || r.assetCategory}
                        </Badge>
                      </td>
                      <td className="max-w-[260px] px-4 py-3">
                        <p className="truncate font-medium">{r.title}</p>
                        {r.assignedAsset ? (
                          <p className="truncate text-xs text-muted-foreground">
                            Aset: {r.assignedAsset.code} — {r.assignedAsset.name}
                          </p>
                        ) : r.description || r.reason ? (
                          <p className="truncate text-xs text-muted-foreground">{r.description || r.reason}</p>
                        ) : null}
                      </td>
                      <td className="px-4 py-3 text-center">{r.quantity ?? 1}</td>
                      <td className="px-4 py-3">
                        <Badge variant={(statusVariant[r.status] || 'secondary') as any}>{r.status}</Badge>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1">
                          {canApprove && r.status === 'PENDING' && (
                            <>
                              <Button size="sm" variant="outline" disabled={approveMutation.isPending} onClick={() => approveMutation.mutate(r.id)}>
                                Setujui
                              </Button>
                              <Button size="sm" variant="destructive" disabled={rejectMutation.isPending} onClick={() => rejectMutation.mutate(r.id)}>
                                Tolak
                              </Button>
                            </>
                          )}
                          {canApprove && (r.status === 'PENDING' || r.status === 'APPROVED') && (
                            <Button size="sm" onClick={() => setFulfillTarget(r)}>
                              Penuhi
                            </Button>
                          )}
                          {canCreate && r.status === 'PENDING' && (
                            <Button size="sm" variant="ghost" disabled={cancelMutation.isPending} onClick={() => cancelMutation.mutate(r.id)}>
                              Batalkan
                            </Button>
                          )}
                          {canDelete && r.status === 'PENDING' && (
                            <Button
                              size="sm"
                              variant="ghost"
                              className="text-destructive"
                              disabled={deleteMutation.isPending}
                              onClick={() => {
                                if (window.confirm('Hapus permintaan ini?')) deleteMutation.mutate(r.id);
                              }}
                            >
                              Hapus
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

      <Dialog open={!!fulfillTarget} onOpenChange={(open) => !open && setFulfillTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Penuhi Permintaan Aset</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            Alokasikan aset berstatus
            <Badge variant="success" className="mx-1 text-[10px]">
              AVAILABLE
            </Badge>
            kepada {fulfillTarget?.requester?.fullName || 'pemohon'}. Aset akan ditugaskan dan permintaan ditutup
            (COMPLETED).
          </p>
          <form onSubmit={fulfillForm.handleSubmit(onFulfillSubmit)} className="space-y-4">
            <AssetSearch
              value={fulfillForm.watch('assetId') || ''}
              onChange={(id) => fulfillForm.setValue('assetId', id)}
              label="Aset Tersedia"
              status="AVAILABLE"
            />
            {fulfillForm.formState.errors.assetId && (
              <p className="text-xs text-destructive">{fulfillForm.formState.errors.assetId.message}</p>
            )}
            <div className="space-y-2">
              <Label htmlFor="ff-notes">Catatan Alokasi</Label>
              <Input id="ff-notes" {...fulfillForm.register('notes')} />
            </div>
            <Button type="submit" disabled={fulfillMutation.isPending} className="w-full">
              {fulfillMutation.isPending ? 'Menyimpan…' : 'Penuhi Permintaan'}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}