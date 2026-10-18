import { api } from '@/lib/api';

export async function getEssDashboard(): Promise<Record<string, unknown>> {
  return api.get<Record<string, unknown>>('/ess/dashboard');
}

export async function getEssProfile(): Promise<Record<string, unknown>> {
  return api.get<Record<string, unknown>>('/ess/profile');
}

export interface ClockPayload {
  method?: string;
  latitude?: number;
  longitude?: number;
  accuracy?: number;
  clientTimestamp?: string;
  embedding?: number[];
  livenessToken?: string;
  photo?: string;
}

export async function clockIn(data: ClockPayload): Promise<Record<string, unknown>> {
  return api.post<Record<string, unknown>>('/ess/clock-in', data);
}

export async function clockOut(data: ClockPayload): Promise<Record<string, unknown>> {
  return api.post<Record<string, unknown>>('/ess/clock-out', data);
}

export async function getEssAttendance(params?: Record<string, unknown>): Promise<Record<string, unknown>> {
  return api.get<Record<string, unknown>>('/ess/attendance', { params });
}

export async function getEssNotifications(): Promise<Record<string, unknown>> {
  return api.get<Record<string, unknown>>('/ess/notifications');
}

export async function markNotificationRead(id: string): Promise<void> {
  await api.post(`/ess/notifications/${id}/read`);
}

export async function markAllNotificationsRead(): Promise<void> {
  await api.post('/ess/notifications/read-all');
}

export async function getEssLeaveBalances(): Promise<Record<string, unknown>> {
  return api.get<Record<string, unknown>>('/ess/leave-balances');
}

export async function getEssPayslips(): Promise<Record<string, unknown>> {
  return api.get<Record<string, unknown>>('/ess/payslips');
}

export async function getEssPayslip(id: string): Promise<Record<string, unknown>> {
  return api.get<Record<string, unknown>>(`/ess/payslips/${id}`);
}

export async function acknowledgeEssPayslip(id: string): Promise<void> {
  await api.post(`/ess/payslips/${id}/acknowledge`);
}

export async function getEssPreferences(): Promise<Record<string, unknown>> {
  return api.get<Record<string, unknown>>('/ess/preferences');
}

export async function updateEssPreferences(data: Record<string, unknown>): Promise<Record<string, unknown>> {
  return api.put<Record<string, unknown>>('/ess/preferences', data);
}

export async function getEssOnboardingStatus(): Promise<Record<string, unknown>> {
  return api.get<Record<string, unknown>>('/ess/onboarding');
}

export async function completeEssTour(): Promise<void> {
  await api.post('/ess/onboarding/complete-tour');
}

// ===================== Overtime (Lembur) =====================

export interface OvertimeRequestInput {
  date: string;
  startTime: string;
  endTime: string;
  reason: string;
  totalMinutes?: number;
}

export async function getOvertimeRequests(params?: {
  startDate?: string;
  endDate?: string;
}): Promise<Record<string, unknown>> {
  return api.get<Record<string, unknown>>('/ess/overtime/requests', { params });
}

export async function createOvertimeRequest(data: OvertimeRequestInput): Promise<Record<string, unknown>> {
  return api.post<Record<string, unknown>>('/ess/overtime/requests', data);
}

export async function getOvertimeRecords(params?: {
  startDate?: string;
  endDate?: string;
}): Promise<Record<string, unknown>> {
  return api.get<Record<string, unknown>>('/ess/overtime/records', { params });
}

export async function getOvertimeSummary(startDate: string, endDate: string): Promise<Record<string, unknown>> {
  return api.get<Record<string, unknown>>('/ess/overtime/summary', { params: { startDate, endDate } });
}

export async function reconcileOvertime(data: { actualMinutes: number; date?: string }): Promise<Record<string, unknown>> {
  return api.post<Record<string, unknown>>('/ess/overtime/reconcile', data);
}

// ===================== Loans (Pinjaman) =====================

export async function getEssLoans(): Promise<Record<string, unknown>> {
  return api.get<Record<string, unknown>>('/ess/loans');
}

export async function getEssLoanInstallments(loanId: string): Promise<Record<string, unknown>> {
  return api.get<Record<string, unknown>>(`/ess/loans/${loanId}/installments`);
}

// ===================== Documents (Dokumen) =====================

export async function getEssDocuments(params?: { categoryId?: string; status?: string }): Promise<Record<string, unknown>> {
  return api.get<Record<string, unknown>>('/ess/documents', { params });
}

export async function getEssDocument(id: string): Promise<Record<string, unknown>> {
  return api.get<Record<string, unknown>>(`/ess/documents/${id}`);
}

// ===================== Announcements (Pengumuman) =====================

export async function getEssAnnouncements(params?: { type?: string; limit?: string }): Promise<Record<string, unknown>> {
  return api.get<Record<string, unknown>>('/ess/announcements', { params });
}

// ===================== Shift Schedule (Jadwal Shift) =====================

export async function getEssShiftRoster(params?: { startDate?: string; endDate?: string }): Promise<Record<string, unknown>> {
  return api.get<Record<string, unknown>>('/ess/shift-schedule/my-roster', { params });
}

export async function getEssHolidays(year?: number): Promise<Record<string, unknown>> {
  return api.get<Record<string, unknown>>('/ess/shift-schedule/holidays', { params: { year: year?.toString() } });
}

// ===================== Company Directory (Talenta parity) =====================

export interface DirectoryEntry {
  id: string;
  employeeId: string;
  fullName: string;
  email?: string | null;
  phone?: string | null;
  /** Disintesis backend dari fullName agar konsumen lama tetap jalan. */
  firstName: string;
  lastName: string;
  employeeNumber: string;
}

export async function searchEssDirectory(params?: { q?: string; limit?: number }): Promise<DirectoryEntry[]> {
  return api.get<DirectoryEntry[]>('/ess/directory', { params });
}

// ===================== Shift Swap (Tukar Shift) — jalur ESS =====================
// Catatan: endpoint /attendance/rosters/:id/swap butuh rosters:update (HR/Admin);
// user ESS biasa wajib lewat /ess/shift-schedule/* dengan ess:shift:swap.

export async function requestEssShiftSwap(data: {
  rosterEntryId: string;
  targetEmployeeId: string;
  date: string;
  reason?: string;
}): Promise<any> {
  return api.post<any>('/ess/shift-schedule/swap-requests', data);
}

export async function getEssSwapRequests(params?: { status?: string }): Promise<any[]> {
  return api.get<any[]>('/ess/shift-schedule/swap-requests', { params });
}

export async function decideEssSwap(
  id: string,
  action: 'target-approve' | 'target-reject' | 'cancel',
): Promise<any> {
  return api.post<any>(`/ess/shift-schedule/swap-requests/${id}/${action}`, {});
}

// ===================== Profile Self-Update (BR-02) =====================
// Bidang dasar diperbarui langsung; bidang sensitif (NPWP/BPJS) masuk
// antrean persetujuan HR Admin.

export async function updateEssProfile(data: Record<string, unknown>): Promise<{
  profile?: Record<string, unknown> | null;
  pendingSensitiveChanges?: Record<string, unknown> | null;
  message?: string;
}> {
  return api.put('/ess/profile', data);
}

export async function getOwnProfileChangeRequests(): Promise<
  { id: string; fields: Record<string, string>; status: string; requestedAt: string; note?: string | null }[]
> {
  return api.get('/ess/profile/change-requests');
}
