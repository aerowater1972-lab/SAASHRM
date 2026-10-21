'use client';

import { useState } from 'react';
import { useInvoices, useUpdateInvoice } from '@/lib/hooks/billing';
import { Button } from '@/components/ui/button';
import { TableSkeleton, ErrorState, EmptyState } from '@/components/ui/data-states';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { RefreshCw, Play } from 'lucide-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { InvoiceTable } from '@/components/platform/invoice-table';
import type { InvoiceStatus } from '@/lib/api/billing';

export default function PlatformInvoicesPage() {
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const { data: invoices = [], isLoading, error, refetch } = useInvoices(
    statusFilter === 'all' ? undefined : { status: statusFilter },
  );
  const updateMutation = useUpdateInvoice();
  const qc = useQueryClient();
  const lifecycleMutation = useMutation({
    mutationFn: () => api.post<any>('/admin/platform/billing/lifecycle/run'),
    onSuccess: (result) => {
      window.alert(
        `Lifecycle selesai: ${result.pastDue} past due, ${result.suspended} suspended, ${result.invoices} invoice baru.`,
      );
      qc.invalidateQueries({ queryKey: ['platform', 'billing'] });
      refetch();
    },
  });

  function markPaid(id: string) {
    const paymentRef = window.prompt('Referensi pembayaran (wajib):') ?? undefined;
    if (!paymentRef) return;
    updateMutation.mutate(
      { id, data: { status: 'PAID' as InvoiceStatus, paymentRef } },
      { onSuccess: () => refetch() },
    );
  }

  function markOverdue(id: string) {
    updateMutation.mutate(
      { id, data: { status: 'OVERDUE' as InvoiceStatus } },
      { onSuccess: () => refetch() },
    );
  }

  function voidInvoice(id: string) {
    updateMutation.mutate(
      { id, data: { status: 'VOID' as InvoiceStatus } },
      { onSuccess: () => refetch() },
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Invoice</h1>
          <p className="text-sm text-muted-foreground">
            Terbitkan dan lacak penagihan langganan tenant
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Semua status</SelectItem>
              <SelectItem value="DRAFT">DRAFT</SelectItem>
              <SelectItem value="OPEN">OPEN</SelectItem>
              <SelectItem value="PAID">PAID</SelectItem>
              <SelectItem value="OVERDUE">OVERDUE</SelectItem>
              <SelectItem value="VOID">VOID</SelectItem>
            </SelectContent>
          </Select>
          <Button
            variant="outline"
            onClick={() => lifecycleMutation.mutate()}
            disabled={lifecycleMutation.isPending}
          >
            <Play className="mr-2 h-4 w-4" />
            {lifecycleMutation.isPending ? 'Memproses...' : 'Lifecycle'}
          </Button>
          <Button variant="outline" size="icon" onClick={() => refetch()}>
            <RefreshCw className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {isLoading && <TableSkeleton rows={5} columns={5} />}
      {error && <ErrorState onRetry={() => refetch()} />}

      {!isLoading && !error && invoices.length === 0 && (
        <EmptyState
          title="Belum ada invoice"
          description="Invoice terbit otomatis dari siklus penagihan."
        />
      )}

      {!isLoading && !error && invoices.length > 0 && (
        <InvoiceTable
          invoices={invoices}
          pending={updateMutation.isPending}
          onMarkPaid={markPaid}
          onMarkOverdue={markOverdue}
          onVoid={voidInvoice}
        />
      )}
    </div>
  );
}
