import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  fetchLeaveRequests,
  fetchLeaveRequest,
  createLeaveRequest,
  approveLeaveRequest,
  rejectLeaveRequest,
  cancelLeaveRequest,
  escalateLeaveRequest,
  fetchLeaveTypes,
  createLeaveType,
  updateLeaveType,
  fetchLeaveBalances,
  expireCarryForward,
  adjustLeaveBalance,
  fetchApprovalLevels,
  createApprovalLevel,
  deleteApprovalLevel,
  fetchApprovalProgress,
  decideApprovalLevel,
  fetchTeamCalendar,
  bulkApproveLeaveRequests,
  createLeaveOnBehalf,
  fetchLeaveDelegations,
  createLeaveDelegation,
  revokeLeaveDelegation,
  encashLeaveBalance,
  convertOvertimeToLeave,
  fetchCompanyCalendar,
  type LeaveListParams,
  type AdjustLeaveBalanceInput,
  type LeaveOnBehalfInput,
  type LeaveDelegation,
} from '@/lib/api/leave';
import type { LeaveRequestInput, LeaveTypeInput } from '@/lib/schemas/leave';

export function useLeaveRequests(params?: LeaveListParams) {
  return useQuery({
    queryKey: ['leave-requests', params],
    queryFn: () => fetchLeaveRequests(params),
  });
}

export function useLeaveRequest(id: string) {
  return useQuery({
    queryKey: ['leave-requests', id],
    queryFn: () => fetchLeaveRequest(id),
    enabled: !!id,
  });
}

export function useCreateLeaveRequest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: LeaveRequestInput) => createLeaveRequest(data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['leave-requests'] }),
  });
}

export function useApproveLeaveRequest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => approveLeaveRequest(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['leave-requests'] }),
  });
}

export function useRejectLeaveRequest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => rejectLeaveRequest(id, reason),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['leave-requests'] }),
  });
}

export function useCancelLeaveRequest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => cancelLeaveRequest(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['leave-requests'] }),
  });
}

export function useEscalateLeaveRequest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => escalateLeaveRequest(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['leave-requests'] }),
  });
}

export function useLeaveTypes() {
  return useQuery({
    queryKey: ['leave-types'],
    queryFn: fetchLeaveTypes,
  });
}

export function useCreateLeaveType() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: LeaveTypeInput) => createLeaveType(data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['leave-types'] }),
  });
}

export function useUpdateLeaveType() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<LeaveTypeInput> }) => updateLeaveType(id, data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['leave-types'] }),
  });
}

export function useLeaveBalances() {
  return useQuery({
    queryKey: ['leave-balances'],
    queryFn: fetchLeaveBalances,
  });
}

/** P1(f): manual trigger kedaluwarsa carry-forward. */
export function useExpireCarryForward() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => expireCarryForward(),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['leave-balances'] }),
  });
}

/** P1(h): Time Off Transaction — penyesuaian saldo cuti per karyawan. */
export function useAdjustLeaveBalance() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: AdjustLeaveBalanceInput) => adjustLeaveBalance(data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['leave-balances'] }),
  });
}

// ===================== P1(d): Multi-level approval =====================

export function useApprovalLevels() {
  return useQuery({
    queryKey: ['leave-approval-levels'],
    queryFn: fetchApprovalLevels,
  });
}

export function useCreateApprovalLevel() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: createApprovalLevel,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['leave-approval-levels'] }),
  });
}

export function useDeleteApprovalLevel() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: deleteApprovalLevel,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['leave-approval-levels'] }),
  });
}

export function useApprovalProgress(requestId: string) {
  return useQuery({
    queryKey: ['leave-approval-progress', requestId],
    queryFn: () => fetchApprovalProgress(requestId),
    enabled: !!requestId,
  });
}

export function useDecideApprovalLevel(requestId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ levelId, decision, note }: { levelId: string; decision: 'approve' | 'reject' | 'skip'; note?: string }) =>
      decideApprovalLevel(requestId, levelId, decision, note),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['leave-approval-progress', requestId] });
      qc.invalidateQueries({ queryKey: ['leave-requests'] });
      qc.invalidateQueries({ queryKey: ['leave-balances'] });
    },
  });
}

export function useTeamCalendar(startDate?: string, endDate?: string) {
  return useQuery({
    queryKey: ['team-calendar', startDate, endDate],
    queryFn: () => fetchTeamCalendar(startDate, endDate),
  });
}

// ===================== P2: leave module gaps =====================

/** P2(n): kalender cuti perusahaan (seluruh department) untuk HR. */
export function useCompanyCalendar(startDate?: string, endDate?: string) {
  return useQuery({
    queryKey: ['leave-company-calendar', startDate, endDate],
    queryFn: () => fetchCompanyCalendar(startDate, endDate),
  });
}

/** P2(i): setujui banyak pengajuan sekaligus. */
export function useBulkApproveLeaveRequests() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ ids, notes }: { ids: string[]; notes?: string }) => bulkApproveLeaveRequests(ids, notes),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['leave-requests'] });
      qc.invalidateQueries({ queryKey: ['leave-balances'] });
    },
  });
}

/** P2(k): ajukan cuti atas nama karyawan (HR/admin). */
export function useCreateLeaveOnBehalf() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: LeaveOnBehalfInput) => createLeaveOnBehalf(data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['leave-requests'] }),
  });
}

/** P2(l): manajemen delegasi approval cuti. */
export function useLeaveDelegations(delegateId?: string) {
  return useQuery({
    queryKey: ['leave-delegations', delegateId],
    queryFn: () => fetchLeaveDelegations(delegateId),
  });
}
export function useCreateLeaveDelegation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: { delegatorId: string; delegateId: string; startDate: string; endDate: string; reason?: string }) =>
      createLeaveDelegation(data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['leave-delegations'] }),
  });
}
export function useRevokeLeaveDelegation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => revokeLeaveDelegation(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['leave-delegations'] }),
  });
}

/** P2(m): encashment sisa saldo cuti (resign). */
export function useEncashLeaveBalance() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: { employeeId: string; leaveTypeId?: string; days: number; reason?: string }) =>
      encashLeaveBalance(data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['leave-balances'] });
      qc.invalidateQueries({ queryKey: ['leave-requests'] });
    },
  });
}

/** P2(q): konversi menit lembur terbayar menjadi hari cuti (time off in lieu). */
export function useConvertOvertimeToLeave() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: { overtimeRecordId: string; leaveTypeId?: string; minutes?: number }) =>
      convertOvertimeToLeave(data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['leave-balances'] }),
  });
}
