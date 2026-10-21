import { api } from '@/lib/api';

export type SubscriptionStatus =
  | 'TRIAL'
  | 'ACTIVE'
  | 'PAST_DUE'
  | 'SUSPENDED'
  | 'CANCELLED';

export type InvoiceStatus = 'DRAFT' | 'OPEN' | 'PAID' | 'VOID' | 'OVERDUE';
export type BillingCycle = 'MONTHLY' | 'ANNUAL';

export interface SubscriptionPlan {
  id: string;
  code: string;
  name: string;
  priceMonthly: number | string;
  priceAnnual: number | string;
  maxEmployees: number;
  maxStorageMb: number;
  features?: Record<string, unknown> | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface TenantSubscription {
  id: string;
  tenantId: string;
  planId: string;
  status: SubscriptionStatus;
  billingCycle: BillingCycle;
  trialEndsAt: string | null;
  currentPeriodStart: string;
  currentPeriodEnd: string;
  cancelAt: string | null;
  plan?: SubscriptionPlan;
  tenant?: { id: string; name: string };
}

export interface Invoice {
  id: string;
  tenantId: string;
  subscriptionId: string;
  number: string;
  amount: number | string;
  status: InvoiceStatus;
  dueAt: string;
  paidAt: string | null;
  paymentRef: string | null;
  tenant?: { id: string; name: string };
}

export interface TenantUsageSnapshot {
  id: string;
  tenantId: string;
  date: string;
  activeEmployees: number;
  storageMb: number;
}

export interface BillingSummary {
  mrr: number;
  arr: number;
  activeSubscriptions: number;
  trialSubscriptions: number;
  pastDueSubscriptions: number;
  subscriptionsByPlan: Record<string, number>;
  outstandingAmount: number;
}

const BASE = '/admin/platform/billing';

export async function fetchBillingPlans(includeInactive = false): Promise<SubscriptionPlan[]> {
  return api.get<SubscriptionPlan[]>(`${BASE}/plans`, {
    params: includeInactive ? { includeInactive: 'true' } : undefined,
  });
}

export async function createBillingPlan(data: {
  code: string;
  name: string;
  priceMonthly: number;
  priceAnnual: number;
  maxEmployees: number;
  maxStorageMb: number;
  features?: Record<string, unknown>;
}): Promise<SubscriptionPlan> {
  return api.post<SubscriptionPlan>(`${BASE}/plans`, data);
}

export async function updateBillingPlan(
  id: string,
  data: Partial<{
    name: string;
    priceMonthly: number;
    priceAnnual: number;
    maxEmployees: number;
    maxStorageMb: number;
    features: Record<string, unknown>;
    isActive: boolean;
  }>,
): Promise<SubscriptionPlan> {
  return api.put<SubscriptionPlan>(`${BASE}/plans/${id}`, data);
}

export async function fetchSubscriptions(status?: string): Promise<TenantSubscription[]> {
  return api.get<TenantSubscription[]>(`${BASE}/subscriptions`, {
    params: status ? { status } : undefined,
  });
}

export async function fetchSubscriptionByTenant(
  tenantId: string,
): Promise<TenantSubscription | null> {
  return api.get<TenantSubscription | null>(`${BASE}/subscriptions/tenant/${tenantId}`);
}

export async function assignSubscription(
  tenantId: string,
  data: { planId: string; billingCycle?: BillingCycle; trialDays?: number },
): Promise<TenantSubscription> {
  return api.post<TenantSubscription>(`${BASE}/subscriptions/tenant/${tenantId}`, data);
}

export async function changeSubscriptionStatus(
  id: string,
  data: { status: SubscriptionStatus; reason?: string },
): Promise<TenantSubscription> {
  return api.put<TenantSubscription>(`${BASE}/subscriptions/${id}/status`, data);
}

export async function fetchInvoices(params?: {
  tenantId?: string;
  status?: string;
  page?: number;
  limit?: number;
}): Promise<Invoice[]> {
  const res = await api.get<any>(`${BASE}/invoices`, { params });
  return Array.isArray(res) ? res : (res?.data ?? []);
}

export async function createInvoice(data: {
  subscriptionId: string;
  amount: number;
  dueAt: string;
}): Promise<Invoice> {
  return api.post<Invoice>(`${BASE}/invoices`, data);
}

export async function updateInvoice(
  id: string,
  data: { status: InvoiceStatus; paymentRef?: string },
): Promise<Invoice> {
  return api.put<Invoice>(`${BASE}/invoices/${id}`, data);
}

export async function fetchTenantUsage(
  tenantId: string,
  days = 30,
): Promise<TenantUsageSnapshot[]> {
  return api.get<TenantUsageSnapshot[]>(`${BASE}/usage/${tenantId}`, {
    params: { days },
  });
}

export async function captureTenantUsage(
  tenantId: string,
): Promise<TenantUsageSnapshot> {
  return api.post<TenantUsageSnapshot>(`${BASE}/usage/${tenantId}/capture`);
}

export async function fetchBillingSummary(): Promise<BillingSummary> {
  return api.get<BillingSummary>(`${BASE}/summary`);
}

