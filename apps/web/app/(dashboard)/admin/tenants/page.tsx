'use client';

import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  useTenants,
  useCreateTenant,
  useSuspendTenant,
  useReactivateTenant,
} from '@/lib/hooks/admin';
import { createTenantSchema, type CreateTenantInput } from '@/lib/schemas/admin';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { TableSkeleton, ErrorState, EmptyState } from '@/components/ui/data-states';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Plus, Building2 } from 'lucide-react';

const statusVariant: Record<string, 'success' | 'warning' | 'destructive' | 'secondary'> = {
  ACTIVE: 'success',
  SUSPENDED: 'destructive',
  TRIAL: 'warning',
  EXPIRED: 'secondary',
};

export default function TenantsPage() {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [status, setStatus] = useState('all');

  const { data: tenants = [], isLoading, error, refetch } = useTenants(
    status === 'all' ? undefined : { status },
  );
  const createMutation = useCreateTenant();
  const suspendMutation = useSuspendTenant();
  const reactivateMutation = useReactivateTenant();

  const form = useForm<CreateTenantInput>({
    resolver: zodResolver(createTenantSchema),
    defaultValues: { trialDays: 14 },
  });

  async function onSubmit(data: CreateTenantInput) {
    createMutation.mutate(data, {
      onSuccess: (result) => {
        setDialogOpen(false);
        form.reset({ trialDays: 14 });
        if (result.temporaryPassword) {
          window.alert(
            `Tenant berhasil dibuat.\n\nAdmin: ${result.adminEmail ?? data.admin?.email}\nPassword sementara: ${result.temporaryPassword}\n\nSimpan password ini; hanya ditampilkan sekali.`,
          );
        }
        refetch();
      },
    });
  }

  function suspend(id: string) {
    const reason = window.prompt('Alasan suspend (wajib):') ?? '';
    if (!reason.trim()) return;
    suspendMutation.mutate({ id, reason }, { onSuccess: () => refetch() });
  }

  function reactivate(id: string) {
    reactivateMutation.mutate(id, { onSuccess: () => refetch() });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Tenant</h1>
          <p className="text-sm text-muted-foreground">Provisioning, lifecycle, dan akses workspace</p>
        </div>
        <div className="flex items-center gap-2">
          <Select value={status} onValueChange={setStatus}>
            <SelectTrigger className="w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Semua status</SelectItem>
              <SelectItem value="ACTIVE">ACTIVE</SelectItem>
              <SelectItem value="TRIAL">TRIAL</SelectItem>
              <SelectItem value="SUSPENDED">SUSPENDED</SelectItem>
              <SelectItem value="EXPIRED">EXPIRED</SelectItem>
            </SelectContent>
          </Select>
          <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogTrigger asChild>
              <Button>
                <Plus className="mr-2 h-4 w-4" />
                Tenant Baru
              </Button>
            </DialogTrigger>
            <DialogContent className="max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>Buat Tenant Baru</DialogTitle>
              </DialogHeader>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="tenant-name">Nama Tenant</Label>
                  <Input id="tenant-name" placeholder="e.g. PT Maju Jaya" {...form.register('name')} />
                  {form.formState.errors.name && <p className="text-xs text-destructive">{form.formState.errors.name.message}</p>}
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <Label htmlFor="tenant-domain">Domain (opsional)</Label>
                    <Input id="tenant-domain" placeholder="majujaya.com" {...form.register('domain')} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="tenant-entity">Nama Entitas</Label>
                    <Input id="tenant-entity" placeholder="Head Office" {...form.register('entityName')} />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="tenant-package">Paket</Label>
                  <Controller
                    control={form.control}
                    name="package"
                    render={({ field }) => (
                      <Select value={field.value} onValueChange={field.onChange}>
                        <SelectTrigger id="tenant-package">
                          <SelectValue placeholder="Pilih paket" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="STANDARD">STANDARD</SelectItem>
                          <SelectItem value="PROFESSIONAL">PROFESSIONAL</SelectItem>
                          <SelectItem value="ENTERPRISE">ENTERPRISE</SelectItem>
                        </SelectContent>
                      </Select>
                    )}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="tenant-trial">Masa trial (hari, 0 = langsung aktif)</Label>
                  <Input id="tenant-trial" type="number" min={0} {...form.register('trialDays', { valueAsNumber: true })} />
                </div>
                <div className="rounded-lg border p-3 space-y-3">
                  <p className="text-sm font-medium">Admin Pertama</p>
                  <div className="space-y-2">
                    <Label htmlFor="admin-email">Email admin</Label>
                    <Input id="admin-email" type="email" placeholder="admin@majujaya.com" {...form.register('admin.email')} />
                    {form.formState.errors.admin?.email && (
                      <p className="text-xs text-destructive">{form.formState.errors.admin.email.message}</p>
                    )}
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="admin-name">Nama admin</Label>
                    <Input id="admin-name" placeholder="Admin Maju Jaya" {...form.register('admin.fullName')} />
                    {form.formState.errors.admin?.fullName && (
                      <p className="text-xs text-destructive">{form.formState.errors.admin.fullName.message}</p>
                    )}
                  </div>
                </div>
                {createMutation.error && (
                  <p className="text-xs text-destructive">{(createMutation.error as Error).message}</p>
                )}
                <Button type="submit" disabled={createMutation.isPending} className="w-full">
                  {createMutation.isPending ? 'Menyimpan...' : 'Provision Tenant'}
                </Button>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {isLoading && <TableSkeleton rows={5} columns={3} />}
      {error && <ErrorState onRetry={() => refetch()} />}

      {!isLoading && !error && tenants.length === 0 && (
        <EmptyState title="Belum ada tenant" description="Buat tenant pertama untuk memulai." />
      )}

      {!isLoading && !error && tenants.length > 0 && (
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {tenants.map((t: any) => (
            <Card key={t.id}>
              <CardHeader className="pb-3">
                <div className="flex items-center gap-2">
                  <Building2 className="h-5 w-5 text-primary" />
                  <CardTitle className="text-base">{t.name}</CardTitle>
                </div>
              </CardHeader>
              <CardContent>
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Domain</span>
                    <span>{t.domain || '-'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Package</span>
                    <Badge variant="secondary">{t.package}</Badge>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Status</span>
                    <Badge variant={(statusVariant[t.status] || 'secondary') as any}>{t.status}</Badge>
                  </div>
                  <div className="flex flex-wrap gap-2 pt-2">
                    {t.status === 'SUSPENDED' ? (
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={reactivateMutation.isPending}
                        onClick={() => reactivate(t.id)}
                      >
                        Aktifkan
                      </Button>
                    ) : (
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={suspendMutation.isPending}
                        onClick={() => suspend(t.id)}
                      >
                        Suspend
                      </Button>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
