import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  fetchExpenseClaims,
  createExpenseClaim,
  fetchExpenseClaim,
  updateExpenseClaim,
  submitExpenseClaim,
  approveExpenseClaim,
  rejectExpenseClaim,
  payExpenseClaim,
  getExpenseClaimItems,
  addExpenseClaimItem,
  getExpenseClaimPayment,
  updateExpenseClaimPayment,
  uploadExpenseClaimReceipt,
  listExpenseClaimReceipts,
  fetchExpensePolicies,
  createExpensePolicy,
  fetchLoans,
  createLoan,
  fetchLoan,
  approveLoan,
  rejectLoan,
  getLoanInstallments,
  getLoanAmortizationSchedule,
  fetchLoanReport,
  type LoanReport,
} from '@/lib/api/expense';

export function useExpenseClaims(params?: { page?: number; limit?: number; q?: string }) {
  return useQuery({ queryKey: ['expense', 'claims', params], queryFn: () => fetchExpenseClaims(params) });
}

export function useExpenseClaim(id: string) {
  return useQuery({ queryKey: ['expense', 'claims', id], queryFn: () => fetchExpenseClaim(id), enabled: !!id });
}

export function useCreateExpenseClaim() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: any) => createExpenseClaim(data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['expense', 'claims'] }),
  });
}

export function useUpdateExpenseClaim() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: any }) => updateExpenseClaim(id, data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['expense', 'claims'] }),
  });
}

export function useSubmitExpenseClaim() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => submitExpenseClaim(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['expense', 'claims'] }),
  });
}

export function useApproveExpenseClaim() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => approveExpenseClaim(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['expense', 'claims'] }),
  });
}

export function useRejectExpenseClaim() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => rejectExpenseClaim(id, reason),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['expense', 'claims'] }),
  });
}

export function usePayExpenseClaim() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => payExpenseClaim(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['expense', 'claims'] }),
  });
}

export function useExpenseClaimItems(id: string) {
  return useQuery({ queryKey: ['expense', 'claims', id, 'items'], queryFn: () => getExpenseClaimItems(id), enabled: !!id });
}

export function useAddExpenseClaimItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: any }) => addExpenseClaimItem(id, data),
    onSuccess: (_, { id }) => qc.invalidateQueries({ queryKey: ['expense', 'claims', id, 'items'] }),
  });
}

export function useLoans(params?: { page?: number; limit?: number }) {
  return useQuery({ queryKey: ['expense', 'loans', params], queryFn: () => fetchLoans(params) });
}

export function useLoanReport() {
  return useQuery<LoanReport>({
    queryKey: ['expense', 'loans', 'report'],
    queryFn: () => fetchLoanReport(),
    retry: false,
  });
}

export function useLoan(id: string) {
  return useQuery({ queryKey: ['expense', 'loans', id], queryFn: () => fetchLoan(id), enabled: !!id });
}

export function useCreateLoan() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: any) => createLoan(data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['expense', 'loans'] }),
  });
}

export function useApproveLoan() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => approveLoan(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['expense', 'loans'] }),
  });
}

export function useRejectLoan() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => rejectLoan(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['expense', 'loans'] }),
  });
}

export function useLoanInstallments(id: string) {
  return useQuery({ queryKey: ['expense', 'loans', id, 'installments'], queryFn: () => getLoanInstallments(id), enabled: !!id });
}

export function useLoanAmortizationSchedule(id: string) {
  return useQuery({ queryKey: ['expense', 'loans', id, 'amortization-schedule'], queryFn: () => getLoanAmortizationSchedule(id), enabled: !!id });
}

export function usePayExpenseClaimWithData() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data?: { paymentMethod?: string; paymentReference?: string; transferToBank?: string; depositorName?: string; transferDate?: string } }) => payExpenseClaim(id, data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['expense', 'claims'] }),
  });
}

export function useExpenseClaimPayment(id: string) {
  return useQuery({ queryKey: ['expense', 'claims', id, 'payment'], queryFn: () => getExpenseClaimPayment(id), enabled: !!id });
}

export function useUpdateExpenseClaimPayment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: { paymentMethod?: string; paymentReference?: string; transferToBank?: string; depositorName?: string; transferDate?: string } }) => updateExpenseClaimPayment(id, data),
    onSuccess: (_, { id }) => qc.invalidateQueries({ queryKey: ['expense', 'claims', id] }),
  });
}

export function useUploadExpenseClaimReceipt() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ claimId, payload }: { claimId: string; payload: { fileName: string; fileType: string; fileSize: number; fileUrl: string; uploadedBy?: string | null } }) => uploadExpenseClaimReceipt(claimId, payload),
    onSuccess: (_, { claimId }) => {
      qc.invalidateQueries({ queryKey: ['expense', 'claims', claimId] });
      qc.invalidateQueries({ queryKey: ['expense', 'claims', claimId, 'receipts'] });
    },
  });
}

export function useExpenseClaimReceipts(id: string) {
  return useQuery({ queryKey: ['expense', 'claims', id, 'receipts'], queryFn: () => listExpenseClaimReceipts(id), enabled: !!id });
}

export function useFetchExpensePolicies() {
  return useQuery({ queryKey: ['expense', 'policies'], queryFn: () => fetchExpensePolicies() });
}

export function useCreateExpensePolicy() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: { name: string; description?: string; items: { category: string; maxPerClaim?: number; maxPerEmployee?: number }[] }) => createExpensePolicy(data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['expense', 'policies'] }),
  });
}
