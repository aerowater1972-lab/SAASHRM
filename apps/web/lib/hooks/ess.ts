import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/lib/query-keys';
import {
  getEssDashboard,
  getEssProfile,
  clockIn,
  clockOut,
  getEssAttendance,
  getEssNotifications,
  markNotificationRead,
  markAllNotificationsRead,
  getEssLeaveBalances,
  getEssPayslips,
  getEssPayslip,
  acknowledgeEssPayslip,
  getEssPreferences,
  updateEssPreferences,
  getEssOnboardingStatus,
  completeEssTour,
  getOvertimeRequests,
  createOvertimeRequest,
  getOvertimeRecords,
  getOvertimeSummary,
  reconcileOvertime,
  getEssLoans,
  getEssLoanInstallments,
  getEssDocuments,
  getEssDocument,
  getEssAnnouncements,
  getEssShiftRoster,
  getEssHolidays,
  searchEssDirectory,
  requestEssShiftSwap,
  getEssSwapRequests,
  decideEssSwap,
  updateEssProfile,
  getOwnProfileChangeRequests,
  type ClockPayload,
  type OvertimeRequestInput,
} from '@/lib/api/ess';

export function useEssDashboard() {
  return useQuery({ queryKey: ['ess', 'dashboard'], queryFn: getEssDashboard });
}

export function useEssProfile() {
  return useQuery({ queryKey: ['ess', 'profile'], queryFn: getEssProfile });
}

export function useClockIn() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: ClockPayload) => clockIn(data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['ess', 'dashboard'] });
      qc.invalidateQueries({ queryKey: ['ess', 'attendance'] });
    },
  });
}

export function useClockOut() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: ClockPayload) => clockOut(data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['ess', 'dashboard'] });
      qc.invalidateQueries({ queryKey: ['ess', 'attendance'] });
    },
  });
}

export function useEssAttendance(params?: Record<string, unknown>) {
  return useQuery({ queryKey: ['ess', 'attendance', params], queryFn: () => getEssAttendance(params) });
}

export function useEssNotifications() {
  return useQuery({
    queryKey: queryKeys.notifications.all,
    queryFn: getEssNotifications,
  });
}

export function useMarkNotificationRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => markNotificationRead(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.notifications.all });
      qc.invalidateQueries({ queryKey: queryKeys.notifications.unread });
    },
  });
}

export function useMarkAllNotificationsRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => markAllNotificationsRead(),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.notifications.all });
      qc.invalidateQueries({ queryKey: queryKeys.notifications.unread });
    },
  });
}

export function useEssLeaveBalances() {
  return useQuery({ queryKey: ['ess', 'leave-balances'], queryFn: getEssLeaveBalances });
}

export function useEssPayslips() {
  return useQuery({ queryKey: ['ess', 'payslips'], queryFn: getEssPayslips });
}

export function useEssPayslip(id: string) {
  return useQuery({ queryKey: ['ess', 'payslips', id], queryFn: () => getEssPayslip(id), enabled: !!id });
}

export function useAcknowledgeEssPayslip() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => acknowledgeEssPayslip(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['ess', 'payslips'] }),
  });
}

export function useEssPreferences() {
  return useQuery({ queryKey: ['ess', 'preferences'], queryFn: getEssPreferences });
}

export function useUpdateEssPreferences() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: Record<string, unknown>) => updateEssPreferences(data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['ess', 'preferences'] }),
  });
}

export function useEssOnboardingStatus() {
  return useQuery({ queryKey: ['ess', 'onboarding'], queryFn: getEssOnboardingStatus });
}

export function useCompleteEssTour() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => completeEssTour(),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['ess', 'onboarding'] }),
  });
}

// ===================== Overtime Hooks =====================

export function useOvertimeRequests(params?: { startDate?: string; endDate?: string }) {
  return useQuery({
    queryKey: ['ess', 'overtime', 'requests', params],
    queryFn: () => getOvertimeRequests(params),
  });
}

export function useCreateOvertimeRequest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: OvertimeRequestInput) => createOvertimeRequest(data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['ess', 'overtime', 'requests'] });
      qc.invalidateQueries({ queryKey: ['ess', 'overtime', 'records'] });
    },
  });
}

export function useOvertimeRecords(params?: { startDate?: string; endDate?: string }) {
  return useQuery({
    queryKey: ['ess', 'overtime', 'records', params],
    queryFn: () => getOvertimeRecords(params),
  });
}

export function useOvertimeSummary(startDate: string, endDate: string) {
  return useQuery({
    queryKey: ['ess', 'overtime', 'summary', startDate, endDate],
    queryFn: () => getOvertimeSummary(startDate, endDate),
    enabled: !!startDate && !!endDate,
  });
}

export function useReconcileOvertime() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: { actualMinutes: number; date?: string }) => reconcileOvertime(data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['ess', 'overtime', 'records'] });
    },
  });
}

// ===================== Loan Hooks =====================

export function useEssLoans() {
  return useQuery({
    queryKey: ['ess', 'loans'],
    queryFn: getEssLoans,
  });
}

export function useEssLoanInstallments(loanId: string) {
  return useQuery({
    queryKey: ['ess', 'loans', loanId, 'installments'],
    queryFn: () => getEssLoanInstallments(loanId),
    enabled: !!loanId,
  });
}

// ===================== Document Hooks =====================

export function useEssDocuments(params?: { categoryId?: string; status?: string }) {
  return useQuery({
    queryKey: ['ess', 'documents', params],
    queryFn: () => getEssDocuments(params),
  });
}

export function useEssDocument(id: string) {
  return useQuery({
    queryKey: ['ess', 'documents', id],
    queryFn: () => getEssDocument(id),
    enabled: !!id,
  });
}

// ===================== Announcement Hooks =====================

export function useEssAnnouncements(params?: { type?: string; limit?: string }) {
  return useQuery({
    queryKey: ['ess', 'announcements', params],
    queryFn: () => getEssAnnouncements(params),
  });
}

// ===================== Shift Schedule Hooks =====================

export function useEssShiftRoster(params?: { startDate?: string; endDate?: string }) {
  return useQuery({
    queryKey: ['ess', 'shift-roster', params],
    queryFn: () => getEssShiftRoster(params),
  });
}

export function useEssHolidays(year?: number) {
  return useQuery({
    queryKey: ['ess', 'holidays', year],
    queryFn: () => getEssHolidays(year),
  });
}

// ===================== Company Directory Hooks =====================

export function useEssDirectory(params?: { q?: string; limit?: number }) {
  return useQuery({
    queryKey: ['ess', 'directory', params],
    queryFn: () => searchEssDirectory(params),
  });
}

// ===================== Shift Swap Hooks (jalur ESS) =====================

export function useEssSwapRequests(params?: { status?: string }) {
  return useQuery({
    queryKey: ['ess', 'swap-requests', params],
    queryFn: () => getEssSwapRequests(params),
  });
}

export function useEssRequestSwap() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: {
      rosterEntryId: string;
      data: { targetEmployeeId: string; date: string; reason?: string };
    }) => requestEssShiftSwap({ rosterEntryId: payload.rosterEntryId, ...payload.data }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['ess', 'swap-requests'] }),
  });
}

export function useEssDecideSwap() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'target-approve' | 'target-reject' | 'cancel' }) =>
      decideEssSwap(id, action),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['ess', 'swap-requests'] }),
  });
}

// ===================== Profile Self-Update Hooks (BR-02) =====================

export function useOwnProfileChangeRequests() {
  return useQuery({
    queryKey: ['ess', 'profile', 'change-requests'],
    queryFn: getOwnProfileChangeRequests,
  });
}

export function useUpdateEssProfile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: Record<string, unknown>) => updateEssProfile(data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['ess', 'profile'] });
    },
  });
}
