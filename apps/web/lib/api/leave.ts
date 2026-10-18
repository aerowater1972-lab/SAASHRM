import { api, API_BASE, authHeaders } from '@/lib/api';
import type { LeaveRequest, LeaveType, LeaveBalance, PaginatedResponse } from '@/lib/types';
import type { LeaveRequestInput, LeaveTypeInput } from '@/lib/schemas/leave';

export interface LeaveListParams {
  page?: number;
  limit?: number;
  q?: string;
  status?: string;
  startDate?: string;
  endDate?: string;
}

export async function fetchLeaveRequests(params?: LeaveListParams): Promise<PaginatedResponse<LeaveRequest>> {
  return api.get<PaginatedResponse<LeaveRequest>>('/attendance/leave-requests', { params: params as Record<string, unknown> });
}

export async function fetchLeaveRequest(id: string): Promise<LeaveRequest> {
  return api.get<LeaveRequest>(`/attendance/leave-requests/${id}`);
}

export async function createLeaveRequest(data: LeaveRequestInput): Promise<LeaveRequest> {
  return api.post<LeaveRequest>('/attendance/leave-requests', data);
}

/** P0-b: upload lampiran pendukung (surat dokter dsb.) -> data URL untuk documentUrl. */
export async function uploadLeaveDocument(file: File): Promise<{
  documentUrl: string;
  fileName: string;
  mimeType: string;
  size: number;
}> {
  return api.upload('/attendance/leave-requests/document', file);
}

export async function approveLeaveRequest(id: string): Promise<LeaveRequest> {
  return api.put<LeaveRequest>(`/attendance/leave-requests/${id}/approve`);
}

export async function rejectLeaveRequest(id: string, reason: string): Promise<LeaveRequest> {
  return api.put<LeaveRequest>(`/attendance/leave-requests/${id}/reject`, { reason });
}

export async function cancelLeaveRequest(id: string): Promise<void> {
  return api.put(`/attendance/leave-requests/${id}`, {});
}

export async function escalateLeaveRequest(id: string): Promise<LeaveRequest> {
  return api.post<LeaveRequest>(`/attendance/leave-requests/${id}/escalate`, {});
}

export async function fetchLeaveTypes(): Promise<LeaveType[]> {
  return api.get<LeaveType[]>('/attendance/leave-types');
}

export async function createLeaveType(data: LeaveTypeInput): Promise<LeaveType> {
  return api.post<LeaveType>('/attendance/leave-types', data);
}

export async function updateLeaveType(id: string, data: Partial<LeaveTypeInput>): Promise<LeaveType> {
  return api.put<LeaveType>(`/attendance/leave-types/${id}`, data);
}

export async function fetchLeaveBalances(): Promise<LeaveBalance[]> {
  return api.get<LeaveBalance[]>('/attendance/balances');
}

/** P1(f): manual trigger eksekusi kedaluwarsa carry-forward (manual trigger cron). */
export async function expireCarryForward(): Promise<{ expired: number; details: Array<{ employeeId: string; leaveTypeId: string; year: number; expiredAmount: number }> }> {
  return api.post('/attendance/balances/expire-carry-forward', {});
}

/** P1(h): Time Off Transaction — penyesuaian saldo cuti per karyawan. */
export interface AdjustLeaveBalanceInput {
  employeeId: string;
  leaveTypeId: string;
  year: number;
  delta: number;
  reason?: string;
}
export async function adjustLeaveBalance(data: AdjustLeaveBalanceInput): Promise<{ balance: LeaveBalance; transaction: { delta: number; previous: number; next: number; reason: string | null } }> {
  return api.post('/attendance/balances/adjust', data);
}

// ===================== P1(d): Multi-level approval =====================

export interface LeaveApprovalLevel {
  id: string;
  tenantId: string;
  leaveTypeId: string | null;
  name: string;
  order: number;
  approverRole?: string | null;
  isActive: boolean;
}
export async function fetchApprovalLevels(): Promise<LeaveApprovalLevel[]> {
  return api.get<LeaveApprovalLevel[]>('/attendance/approval-levels');
}
export async function createApprovalLevel(data: { name: string; leaveTypeId?: string; order?: number; approverRole?: string; isActive?: boolean }): Promise<LeaveApprovalLevel> {
  return api.post('/attendance/approval-levels', data);
}
export async function deleteApprovalLevel(levelId: string): Promise<{ id: string; deleted: boolean }> {
  return api.delete(`/attendance/approval-levels/${levelId}`);
}

export interface ApprovalProgress {
  multiLevel: boolean;
  allApproved: boolean;
  routes: Array<{ id: string; status: string; note?: string | null; decidedAt?: string | null; level?: { id: string; name: string; order: number } }>;
}
export async function fetchApprovalProgress(requestId: string): Promise<ApprovalProgress> {
  return api.get<ApprovalProgress>(`/attendance/leave-requests/${requestId}/approval-progress`);
}
export async function decideApprovalLevel(requestId: string, levelId: string, decision: 'approve' | 'reject' | 'skip', note?: string): Promise<{ requestStatus: string; allLevelsDone: boolean }> {
  return api.post(`/attendance/leave-requests/${requestId}/approval-levels/${levelId}/${decision}`, {}, { params: note ? { note } : undefined });
}

export interface TeamCalendarDay {
  date: string;
  leaves: Array<{ employeeName: string; leaveType: string }>;
  holiday?: string;
}

export async function fetchTeamCalendar(startDate?: string, endDate?: string): Promise<{ leaves: any[]; holidays: any[] }> {
  const params: Record<string, unknown> = {};
  if (startDate) params.startDate = startDate;
  if (endDate) params.endDate = endDate;
  return api.get('/attendance/team-calendar', { params });
}

// ===================== P2: leave module gaps =====================

/** P2(n): kalender cuti perusahaan (seluruh department) untuk HR. */
export async function fetchCompanyCalendar(startDate?: string, endDate?: string): Promise<{ leaves: any[]; holidays: any[] }> {
  const params: Record<string, unknown> = {};
  if (startDate) params.startDate = startDate;
  if (endDate) params.endDate = endDate;
  return api.get('/attendance/company-calendar', { params });
}

/** P2(i): setujui banyak pengajuan sekaligus. */
export async function bulkApproveLeaveRequests(ids: string[], notes?: string): Promise<{
  approved: string[];
  failed: Array<{ id: string; error: string }>;
  total: number;
}> {
  return api.post('/attendance/leave-requests/bulk-approve', { ids, notes });
}

/** P2(j): export CSV — kembalikan blob untuk diunduh di browser. */
export async function exportLeaveRequestsCsv(params?: LeaveListParams): Promise<Blob> {
  const qs = Object.entries((params ?? {}) as Record<string, unknown>)
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
    .join('&');
  const res = await fetch(`${API_BASE}/attendance/leave-requests/export${qs ? `?${qs}` : ''}`, {
    method: 'GET',
    credentials: 'include',
    headers: authHeaders(),
  });
  if (!res.ok) throw new Error('Gagal mengekspor CSV cuti');
  return res.blob();
}

/** P2(k): ajukan cuti atas nama karyawan (HR/admin). */
export interface LeaveOnBehalfInput extends LeaveRequestInput {
  employeeId: string;
}
export async function createLeaveOnBehalf(data: LeaveOnBehalfInput): Promise<LeaveRequest> {
  return api.post<LeaveRequest>('/attendance/leave-requests/on-behalf', data);
}

export interface LeaveDelegation {
  id: string;
  tenantId: string;
  delegatorId: string;
  delegateId: string;
  startDate: string;
  endDate: string;
  reason?: string | null;
  isActive: boolean;
}
export async function fetchLeaveDelegations(delegateId?: string): Promise<LeaveDelegation[]> {
  return api.get<LeaveDelegation[]>('/attendance/leave-approvals/delegations', {
    params: delegateId ? { delegateId } : undefined,
  });
}
export async function createLeaveDelegation(data: { delegatorId: string; delegateId: string; startDate: string; endDate: string; reason?: string }): Promise<LeaveDelegation> {
  return api.post<LeaveDelegation>('/attendance/leave-approvals/delegations', data);
}
export async function revokeLeaveDelegation(id: string): Promise<LeaveDelegation> {
  return api.delete<LeaveDelegation>(`/attendance/leave-approvals/delegations/${id}`);
}

/** P2(m): encashment sisa saldo cuti menjadi tunjangan (resign). */
export async function encashLeaveBalance(data: { employeeId: string; leaveTypeId?: string; days: number; reason?: string }): Promise<{ balance: LeaveBalance; adjustment: any; days: number }> {
  return api.post('/attendance/balances/encash', data);
}

/** P2(q): konversi menit lembur menjadi hari cuti (time off in lieu). */
export async function convertOvertimeToLeave(data: { overtimeRecordId: string; leaveTypeId?: string; minutes?: number }): Promise<{ balance: LeaveBalance; days: number; minutes: number }> {
  return api.post('/attendance/balances/convert-overtime', data);
}

export interface LeaveTypeAssignment {
  id: string;
  tenantId: string;
  leaveTypeId: string;
  departmentId: string;
}
/** P2(p): assignment jenis cuti per department ( kosong = global ). */
export async function fetchLeaveTypeAssignments(leaveTypeId: string): Promise<LeaveTypeAssignment[]> {
  return api.get<LeaveTypeAssignment[]>(`/attendance/leave-types/${leaveTypeId}/assignments`);
}
export async function setLeaveTypeAssignments(leaveTypeId: string, departmentIds: string[]): Promise<LeaveTypeAssignment[]> {
  return api.put<LeaveTypeAssignment[]>(`/attendance/leave-types/${leaveTypeId}/assignments`, { departmentIds });
}
