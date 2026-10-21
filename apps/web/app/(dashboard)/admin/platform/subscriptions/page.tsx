'use client';

import { useState } from 'react';
import { useTenants } from '@/lib/hooks/admin';
import {
  useSubscriptions,
  useBillingPlans,
  useAssignSubscription,
  useChangeSubscriptionStatus,
} from '@/lib/hooks/billing';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { TableSkeleton, ErrorState, EmptyState } from '@/components/ui/data-states';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Plus, RefreshCw } from 'lucide-react';
import {
  AssignSubscriptionDialog,
  type AssignInput,
} from '@/components/platform/assign-subscription-dialog';
import type { SubscriptionStatus } from '@/lib/api/billing';

const statusVariant: Record<string, 'success' | 'warning' | 'destructive' | 'secondary'> = {
  TRIAL: 'warning',
  ACTIVE: 'success',
  PAST_DUE: 'destructive',
  SUSPENDED: 'destructive',
  CANCELLED: 'secondary',
};

function formatDate(value?: string | null): string {
  if (!value) return '-';
  return new Date(value).toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export default function PlatformSubscriptionsPage() {
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [dialogOpen, setDialogOpen] = useState(false);

  const { data: subs = [], isLoading, error, refetch } = useSubscriptions(
    statusFilter === 'all' ? undefined : statusFilter,
  );
  const { data: plans = [] } = useBillingPlans(false);
  const { data: tenants = [] } = useTenants();
  const assignMutation = useAssignSubscription();
  const statusMutation = useChangeSubscriptionStatus();

  function onAssign(data: AssignInput) {
    assignMutation.mutate(
      {
        tenantId: data.tenantId,
        data: {
          planId: data.planId,
          billingCycle: data.billingCycle,
          trialDays: data.trialDays,
        },
      },
      { onSuccess: () => { setDialogOpen(false); refetch(); } },
    );
  }

  function changeStatus(id: string, status: SubscriptionStatus) {
    const needsReason = status === 'SUSPENDED' || status === 'CANCELLED';
    const reason = needsReason
      ? window.prompt('Alasan perubahan status (wajib):') ?? undefined
      : undefined;
    if (needsReason && !reason) return;
    statusMutation.mutate(
      { id, data: { status, reason } },
      { onSuccess: () => refetch() },
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Langganan Tenant</h1>
          <p className="text-sm text-muted-foreground">
            Kelola paket, periode, dan status langganan tiap tenant
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Semua status</SelectItem>
              <SelectItem value="TRIAL">TRIAL</SelectItem>
              <SelectItem value="ACTIVE">ACTIVE</SelectItem>
              <SelectItem value="PAST_DUE">PAST_DUE</SelectItem>
              <SelectItem value="SUSPENDED">SUSPENDED</SelectItem>
              <SelectItem value="CANCELLED">CANCELLED</SelectItem>
            </SelectContent>
          </Select>
          <Button variant="outline" size="icon" onClick={() => refetch()}>
            <RefreshCw className="h-4 w-4" />
          </Button>
          <Button onClick={() => setDialogOpen(true)}>
            <Plus className="mr-2 h-4 w-4" />
            Pasang Paket
          </Button>
        </div>
      </div>

      {isLoading && <TableSkeleton rows={5} columns={5} />}
      {error && <ErrorState onRetry={() => refetch()} />}

      {!isLoading && !error && subs.length === 0 && (
        <EmptyState
          title="Belum ada langganan"
          description="Pasang paket untuk tenant agar penagihan dan kuota aktif."
        />
      )}

      {!isLoading && !error && subs.length > 0 && (
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {subs.map((sub) => (
            <Card key={sub.id}>
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-base">
                    {sub.tenant?.name ?? sub.tenantId}
                  </CardTitle>
                  <Badge variant={(statusVariant[sub.status] || 'secondary') as any}>
                    {sub.status}
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground">
                  {sub.plan?.name ?? sub.planId} · {sub.billingCycle}
                </p>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Periode berakhir</span>
                  <span>{formatDate(sub.currentPeriodEnd)}</span>
                </div>
                {sub.trialEndsAt && (
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Trial berakhir</span>
                    <span>{formatDate(sub.trialEndsAt)}</span>
                  </div>
                )}
                {sub.cancelAt && (
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Dibatalkan</span>
                    <span>{formatDate(sub.cancelAt)}</span>
                  </div>
                )}
                <div className="flex flex-wrap gap-2 pt-2">
                  {sub.status !== 'ACTIVE' && (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={statusMutation.isPending}
                      onClick={() => changeStatus(sub.id, 'ACTIVE')}
                    >
                      Aktifkan
                    </Button>
                  )}
                  {sub.status !== 'SUSPENDED' && (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={statusMutation.isPending}
                      onClick={() => changeStatus(sub.id, 'SUSPENDED')}
                    >
                      Tangguhkan
                    </Button>
                  )}
                  {sub.status !== 'CANCELLED' && (
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={statusMutation.isPending}
                      onClick={() => changeStatus(sub.id, 'CANCELLED')}
                    >
                      Batalkan
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <AssignSubscriptionDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        plans={plans}
        tenants={tenants.map((t: any) => ({ id: t.id, name: t.name }))}
        onSubmit={onAssign}
        pending={assignMutation.isPending}
      />
    </div>
  );
}


