import { api } from '@/lib/api';
import type { ExpenseClaim, ExpenseItem, Loan, LoanInstallment } from '@/lib/types';

// ─── Expense Claims ────────────────────────────────────────────────

export async function createExpenseClaim(data: any): Promise<ExpenseClaim> {
  return api.post<ExpenseClaim>('/expense/claims', data);
}

export async function fetchExpenseClaims(params?: {
  page?: number;
  limit?: number;
  q?: string;
  status?: string;
  startDate?: string;
  endDate?: string;
  departmentId?: string;
  entityId?: string;
  paymentChannel?: string;
  policyId?: string;
}): Promise<{ data: ExpenseClaim[]; total: number }> {
  const res: any = await api.get('/expense/claims', { params });
  return { data: res.data ?? (Array.isArray(res) ? res : []), total: res.total ?? (Array.isArray(res) ? res.length : 0) };
}

export async function fetchExpenseClaim(id: string): Promise<ExpenseClaim> {
  return api.get<ExpenseClaim>(`/expense/claims/${id}`);
}

export async function updateExpenseClaim(id: string, data: any): Promise<ExpenseClaim> {
  return api.put<ExpenseClaim>(`/expense/claims/${id}`, data);
}

export async function submitExpenseClaim(id: string): Promise<ExpenseClaim> {
  return api.post<ExpenseClaim>(`/expense/claims/${id}/submit`);
}

export async function approveExpenseClaim(id: string, notes?: string): Promise<ExpenseClaim> {
  return api.put<ExpenseClaim>(
    `/expense/claims/${id}/approve`,
    undefined,
    notes ? { params: { notes } } : undefined,
  );
}

export async function rejectExpenseClaim(id: string, reason: string): Promise<ExpenseClaim> {
  return api.put<ExpenseClaim>(`/expense/claims/${id}/reject`, undefined, { params: { reason } });
}

export async function cancelExpenseClaim(id: string, reason?: string): Promise<ExpenseClaim> {
  return api.post<ExpenseClaim>(`/expense/claims/${id}/cancel`, reason ? { reason } : {});
}

export async function getExpenseClaimHistory(id: string): Promise<
  { id: string; claimId: string; changeBy: string; action: string; oldStatus?: string | null; newStatus?: string | null; notes?: string | null; createdAt: string }[]
> {
  return api.get(`/expense/claims/${id}/history`);
}

export async function getExpenseClaimApproval(id: string): Promise<{
  configured: boolean;
  currentStep: number | null;
  instance: {
    id: string;
    status: string;
    currentStep: number;
    workflowDefinition?: { name: string; steps: { stepOrder: number; name: string; approverType: string }[] };
    approvals?: { id: string; stepOrder: number; approverId: string; status: string; notes?: string | null; actedAt?: string | null }[];
  } | null;
}> {
  return api.get(`/expense/claims/${id}/approval`);
}

export async function payExpenseClaim(id: string, paymentData?: {
  paymentMethod?: string;
  paymentReference?: string;
  transferToBank?: string;
  depositorName?: string;
  transferDate?: string;
}): Promise<ExpenseClaim> {
  return api.post<ExpenseClaim>(`/expense/claims/${id}/pay`, paymentData);
}

export async function getExpenseClaimItems(id: string): Promise<ExpenseItem[]> {
  return api.get<ExpenseItem[]>(`/expense/claims/${id}/items`);
}

export async function addExpenseClaimItem(id: string, data: any): Promise<ExpenseItem> {
  return api.post<ExpenseItem>(`/expense/claims/${id}/items`, data);
}

// ─── Expense Payments & Receipts (Reimbursement) ──────────────────────

export async function getExpenseClaimPayment(id: string): Promise<{
  paymentMethod?: string | null;
  paymentReference?: string | null;
  transferToBank?: string | null;
  depositorName?: string | null;
  transferDate?: string | null;
}> {
  return api.get(`/expense/claims/${id}/payment`);
}

export async function updateExpenseClaimPayment(id: string, data: {
  paymentMethod?: string;
  paymentReference?: string;
  transferToBank?: string;
  depositorName?: string;
  transferDate?: string;
}): Promise<{
  paymentMethod?: string | null;
  paymentReference?: string | null;
  transferToBank?: string | null;
  depositorName?: string | null;
  transferDate?: string | null;
}> {
  return api.put(`/expense/claims/${id}/payment`, data);
}

export async function uploadExpenseClaimReceipt(claimId: string, payload: {
  fileName: string;
  fileType: string;
  fileSize: number;
  fileUrl: string;
  uploadedBy?: string | null;
}): Promise<{
  id: string;
  claimId: string;
  fileName: string;
  fileType: string;
  fileSize: number;
  fileUrl: string;
  uploadedBy: string | null;
  createdAt: string;
}> {
  return api.post(`/expense/claims/${claimId}/receipts`, payload);
}

export async function listExpenseClaimReceipts(claimId: string): Promise<{
  id: string;
  claimId: string;
  fileName: string;
  fileType: string;
  fileSize: number;
  fileUrl: string;
  uploadedBy: string | null;
  createdAt: string;
}[]> {
  return api.get(`/expense/claims/${claimId}/receipts`);
}

// ─── Expense Policies (plafon otomatis) ───────────────────────────────

export async function fetchExpensePolicies(isActive?: boolean): Promise<{
  data: { id: string; tenantId: string; name: string; description: string | null; isValid: boolean; isActive: boolean; effectiveFrom: string | null; effectiveTo: string | null; createdAt: string; updatedAt: string; items: any[] }[];
  total: number;
}> {
  const params: any = {};
  if (isActive !== undefined) params.isActive = isActive;
  const res: any = await api.get('/expense/policies', { params });
  return { data: res.data ?? (Array.isArray(res) ? res : []), total: res.total ?? (Array.isArray(res) ? res.length : 0) };
}

export async function createExpensePolicy(data: {
  name: string;
  description?: string;
  items: { category: string; maxPerClaim?: number; maxPerEmployee?: number }[];
}): Promise<{
  id: string;
  tenantId: string;
  name: string;
  description: string | null;
  isValid: boolean;
  isActive: boolean;
  effectiveFrom: string | null;
  effectiveTo: string | null;
  createdAt: string;
  updatedAt: string;
  items: any[];
}> {
  return api.post('/expense/policies', data);
}

// ─── Loan API stubs (pre-existing feature, implemented elsewhere) ─────

export async function fetchLoans(params?: { page?: number; limit?: number; q?: string }): Promise<{ data: Loan[]; total: number }> {
  return { data: [], total: 0 };
}

export async function createLoan(data: any): Promise<Loan> {
  return api.post<Loan>('/loan/loans', data);
}

export async function fetchLoan(id: string): Promise<Loan> {
  return api.get<Loan>(`/loan/loans/${id}`);
}

export async function approveLoan(id: string): Promise<Loan> {
  return api.put<Loan>(`/loan/loans/${id}/approve`);
}

export async function rejectLoan(id: string): Promise<Loan> {
  return api.put<Loan>(`/loan/loans/${id}/reject`);
}

export async function getLoanInstallments(id: string): Promise<LoanInstallment[]> {
  return api.get<LoanInstallment[]>(`/loan/loans/${id}/installments`);
}

export async function getLoanAmortizationSchedule(id: string): Promise<any> {
  return api.get(`/loan/loans/${id}/amortization-schedule`);
}

