'use client';

import { useState } from 'react';
import {
  useBillingPlans,
  useCreateBillingPlan,
  useUpdateBillingPlan,
} from '@/lib/hooks/billing';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { TableSkeleton, ErrorState, EmptyState } from '@/components/ui/data-states';
import { Plus, Package } from 'lucide-react';
import { PlanFormDialog, type PlanInput } from '@/components/platform/plan-form-dialog';
import type { SubscriptionPlan } from '@/lib/api/billing';

function formatIDR(value: number | string): string {
  const n = typeof value === 'string' ? parseFloat(value) : value;
  if (!Number.isFinite(n)) return '-';
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(n);
}

export default function PlatformPlansPage() {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<SubscriptionPlan | null>(null);

  const { data: plans = [], isLoading, error, refetch } = useBillingPlans(true);
  const createMutation = useCreateBillingPlan();
  const updateMutation = useUpdateBillingPlan();

  function openCreate() {
    setEditing(null);
    setDialogOpen(true);
  }

  function openEdit(plan: SubscriptionPlan) {
    setEditing(plan);
    setDialogOpen(true);
  }

  function onSubmit(data: PlanInput) {
    if (editing) {
      updateMutation.mutate(
        { id: editing.id, data },
        { onSuccess: () => { setDialogOpen(false); refetch(); } },
      );
    } else {
      createMutation.mutate(data, {
        onSuccess: () => { setDialogOpen(false); refetch(); },
      });
    }
  }

  function toggleActive(plan: SubscriptionPlan, isActive: boolean) {
    updateMutation.mutate(
      { id: plan.id, data: { isActive } },
      { onSuccess: () => refetch() },
    );
  }

  const pending = createMutation.isPending || updateMutation.isPending;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Paket Langganan</h1>
          <p className="text-sm text-muted-foreground">
            Kelola paket, harga, dan kuota tiap tenant
          </p>
        </div>
        <Button onClick={openCreate}>
          <Plus className="mr-2 h-4 w-4" />
          Paket Baru
        </Button>
      </div>

      {isLoading && <TableSkeleton rows={4} columns={4} />}
      {error && <ErrorState onRetry={() => refetch()} />}

      {!isLoading && !error && plans.length === 0 && (
        <EmptyState
          title="Belum ada paket"
          description="Buat paket langganan pertama untuk mulai menaiki tenant."
        />
      )}

      {!isLoading && !error && plans.length > 0 && (
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {plans.map((plan) => (
            <Card key={plan.id}>
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Package className="h-5 w-5 text-primary" />
                    <CardTitle className="text-base">{plan.name}</CardTitle>
                  </div>
                  <Badge variant={plan.isActive ? 'success' : 'secondary'}>
                    {plan.isActive ? 'Aktif' : 'Nonaktif'}
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground">{plan.code}</p>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Bulanan</span>
                  <span className="font-medium">{formatIDR(plan.priceMonthly)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Tahunan</span>
                  <span className="font-medium">{formatIDR(plan.priceAnnual)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Maks karyawan</span>
                  <span>{plan.maxEmployees === 0 ? '∞' : plan.maxEmployees}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Maks storage</span>
                  <span>{plan.maxStorageMb === 0 ? '∞' : `${plan.maxStorageMb} MB`}</span>
                </div>
                <div className="flex gap-2 pt-2">
                  <Button variant="outline" size="sm" onClick={() => openEdit(plan)}>
                    Ubah
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => toggleActive(plan, !plan.isActive)}
                    disabled={updateMutation.isPending}
                  >
                    {plan.isActive ? 'Nonaktifkan' : 'Aktifkan'}
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <PlanFormDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        plan={editing}
        onSubmit={onSubmit}
        pending={pending}
      />
    </div>
  );
}
