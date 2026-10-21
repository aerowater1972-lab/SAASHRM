import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  fetchBillingPlans,
  createBillingPlan,
  updateBillingPlan,
  fetchSubscriptions,
  fetchSubscriptionByTenant,
  assignSubscription,
  changeSubscriptionStatus,
  fetchInvoices,
  createInvoice,
  updateInvoice,
  fetchTenantUsage,
  captureTenantUsage,
  fetchBillingSummary,
  type BillingCycle,
  type InvoiceStatus,
  type SubscriptionStatus,
} from '@/lib/api/billing';

const KEY = ['platform', 'billing'] as const;

export function useBillingSummary() {
  return useQuery({ queryKey: [...KEY, 'summary'], queryFn: fetchBillingSummary });
}

export function useBillingPlans(includeInactive = false) {
  return useQuery({
    queryKey: [...KEY, 'plans', includeInactive],
    queryFn: () => fetchBillingPlans(includeInactive),
  });
}

export function useCreateBillingPlan() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: Parameters<typeof createBillingPlan>[0]) => createBillingPlan(data),
    onSuccess: () => qc.invalidateQueries({ queryKey: [...KEY, 'plans'] }),
  });
}

export function useUpdateBillingPlan() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: Parameters<typeof updateBillingPlan>[1] }) =>
      updateBillingPlan(id, data),
    onSuccess: () => qc.invalidateQueries({ queryKey: [...KEY, 'plans'] }),
  });
}

export function useSubscriptions(status?: string) {
  return useQuery({
    queryKey: [...KEY, 'subscriptions', status ?? 'all'],
    queryFn: () => fetchSubscriptions(status),
  });
}

export function useSubscriptionByTenant(tenantId?: string) {
  return useQuery({
    queryKey: [...KEY, 'subscriptions', 'tenant', tenantId],
    queryFn: () => fetchSubscriptionByTenant(tenantId as string),
    enabled: !!tenantId,
  });
}

export function useAssignSubscription() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      tenantId,
      data,
    }: {
      tenantId: string;
      data: { planId: string; billingCycle?: BillingCycle; trialDays?: number };
    }) => assignSubscription(tenantId, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [...KEY, 'subscriptions'] });
      qc.invalidateQueries({ queryKey: [...KEY, 'summary'] });
    },
  });
}

export function useChangeSubscriptionStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      data,
    }: {
      id: string;
      data: { status: SubscriptionStatus; reason?: string };
    }) => changeSubscriptionStatus(id, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [...KEY, 'subscriptions'] });
      qc.invalidateQueries({ queryKey: [...KEY, 'summary'] });
    },
  });
}

export function useInvoices(params?: { tenantId?: string; status?: string }) {
  return useQuery({
    queryKey: [...KEY, 'invoices', params?.tenantId ?? 'all', params?.status ?? 'all'],
    queryFn: () => fetchInvoices(params),
  });
}

export function useCreateInvoice() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: Parameters<typeof createInvoice>[0]) => createInvoice(data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [...KEY, 'invoices'] });
      qc.invalidateQueries({ queryKey: [...KEY, 'summary'] });
    },
  });
}

export function useUpdateInvoice() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      data,
    }: {
      id: string;
      data: { status: InvoiceStatus; paymentRef?: string };
    }) => updateInvoice(id, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [...KEY, 'invoices'] });
      qc.invalidateQueries({ queryKey: [...KEY, 'summary'] });
    },
  });
}

export function useTenantUsage(tenantId?: string, days = 30) {
  return useQuery({
    queryKey: [...KEY, 'usage', tenantId, days],
    queryFn: () => fetchTenantUsage(tenantId as string, days),
    enabled: !!tenantId,
  });
}

export function useCaptureUsage() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (tenantId: string) => captureTenantUsage(tenantId),
    onSuccess: () => qc.invalidateQueries({ queryKey: [...KEY, 'usage'] }),
  });
}
