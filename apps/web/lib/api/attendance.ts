import { api, API_BASE, authHeaders } from '@/lib/api';
import type { AttendanceRecord, Shift, OvertimeRequest, PaginatedResponse } from '@/lib/types';
import type { ClockInInput, ClockOutInput } from '@/lib/schemas/attendance';

/** Ekspor rekaman lembur (payableMinutes) sebagai blob CSV untuk laporan payroll. */
export async function exportOvertimeRecordsCsv(params?: {
  startDate?: string;
  endDate?: string;
}): Promise<Blob> {
  const qs = Object.entries((params ?? {}) as Record<string, unknown>)
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
    .join('&');
  const res = await fetch(`${API_BASE}/overtime/records/export.csv${qs ? `?${qs}` : ''}`, {
    method: 'GET',
    credentials: 'include',
    headers: authHeaders(),
  });
  if (!res.ok) throw new Error('Gagal mengekspor laporan lembur');
  return res.blob();
}

export interface TodayStatus {
  record: AttendanceRecord | null;
  shift?: any;
  isClockedIn: boolean;
  isClockedOut: boolean;
  currentTime: string;
}

export interface AttendanceListParams {
  page?: number;
  limit?: number;
  q?: string;
  status?: string;
  startDate?: string;
  endDate?: string;
}

export async function fetchTodayStatus(): Promise<TodayStatus> {
  return api.get<TodayStatus>('/attendance/today');
}

export async function fetchAttendanceRecords(params?: AttendanceListParams): Promise<PaginatedResponse<AttendanceRecord>> {
  return api.get<PaginatedResponse<AttendanceRecord>>('/attendance/records', { params: params as Record<string, unknown> });
}

export async function clockIn(data: ClockInInput): Promise<AttendanceRecord> {
  return api.post<AttendanceRecord>('/attendance/clock-in', data);
}

export async function clockOut(data: ClockOutInput): Promise<AttendanceRecord> {
  return api.post<AttendanceRecord>('/attendance/clock-out', data);
}

export async function fetchFlaggedAttendance(reviewed?: 'true' | 'false'): Promise<AttendanceRecord[]> {
  return api.get<AttendanceRecord[]>('/attendance/flagged', {
    params: reviewed ? { reviewed } : undefined,
  });
}

/** G4 parity: token QR absensi berjendela-waktu (rotasi otomatis) + PNG data URL. */
export interface AttendanceQrToken {
  token: string;
  window: number;
  expiresAt: string;
  intervalMs: number;
  qrDataUrl: string | null;
}

export async function fetchAttendanceQrToken(): Promise<AttendanceQrToken> {
  return api.get<AttendanceQrToken>('/attendance/qr-token');
}

export async function reviewSpoofRecord(id: string, note?: string): Promise<AttendanceRecord> {
  return api.post<AttendanceRecord>(`/attendance/records/${id}/review-spoof`, { note });
}

export async function fetchShifts(): Promise<Shift[]> {
  return api.get<Shift[]>('/attendance/shifts');
}

export async function createShift(data: any): Promise<Shift> {
  return api.post<Shift>('/attendance/shifts', data);
}

export async function updateShift(id: string, data: any): Promise<any> {
  return api.put(`/attendance/shifts/${id}`, data);
}

export async function deleteShift(id: string): Promise<void> {
  return api.delete(`/attendance/shifts/${id}`);
}

export async function fetchRosters(): Promise<any[]> {
  return api.get<any[]>('/attendance/rosters');
}

export async function createRoster(data: { name: string; description?: string; startDate: string; endDate: string }): Promise<any> {
  return api.post<any>('/attendance/rosters', data);
}

export async function fetchRoster(id: string): Promise<any> {
  return api.get<any>(`/attendance/rosters/${id}`);
}

export async function addRosterEntries(rosterId: string, entries: Array<{ employeeId: string; shiftId: string; date: string }>): Promise<any[]> {
  return api.post<any[]>(`/attendance/rosters/${rosterId}/entries`, { entries });
}

export async function publishRoster(rosterId: string, notifyEmployees = true): Promise<any> {
  return api.post<any>(`/attendance/rosters/${rosterId}/publish`, { notifyEmployees });
}

export async function unpublishRoster(rosterId: string): Promise<any> {
  return api.post<any>(`/attendance/rosters/${rosterId}/unpublish`, {});
}

export async function generateSchedule(data: { rosterId: string; startDate: string; endDate: string; pattern: 'rotate' | 'fixed' | 'flex' | '2shift'; shiftId?: string; rotationDays?: number; employeeIds?: string[] }): Promise<any> {
  return api.post<any>('/attendance/shifts/generate', data);
}

export async function fetchMySchedule(startDate: string, endDate: string): Promise<any[]> {
  return api.get<any[]>('/attendance/shifts/employee-schedule/me', { params: { startDate, endDate } });
}

export async function fetchEmployeeSchedule(startDate: string, endDate: string, employeeId?: string): Promise<any[]> {
  return api.get<any[]>('/attendance/shifts/employee-schedule', { params: { startDate, endDate, employeeId } as Record<string, unknown> });
}

export async function syncAttendanceFromRoster(data: { dates?: string[]; rosterId?: string; employeeId?: string }): Promise<any> {
  return api.post<any>('/attendance/shifts/sync-attendance', data);
}

export async function requestShiftSwap(rosterEntryId: string, data: { targetEmployeeId: string; date: string; reason?: string }): Promise<any> {
  return api.post<any>(`/attendance/rosters/${rosterEntryId}/swap`, data);
}

export async function fetchSwapRequests(params?: { status?: string; employeeId?: string; rosterId?: string }): Promise<any[]> {
  return api.get<any[]>('/attendance/swap-requests', { params: params as Record<string, unknown> });
}

export async function decideSwap(id: string, action: 'target-approve' | 'target-reject' | 'hr-approve' | 'hr-reject' | 'cancel'): Promise<any> {
  return api.post<any>(`/attendance/swap-requests/${id}/${action}`, {});
}

export async function fetchOvertimeRequests(): Promise<OvertimeRequest[]> {
  return api.get<OvertimeRequest[]>('/overtime-requests');
}

export async function createOvertime(data: any): Promise<OvertimeRequest> {
  return api.post<OvertimeRequest>('/overtime-requests', data);
}

export async function approveOvertime(id: string): Promise<OvertimeRequest> {
  return api.post<OvertimeRequest>(`/overtime-requests/${id}/approve`);
}

export async function rejectOvertime(id: string, reason?: string): Promise<OvertimeRequest> {
  return api.post<OvertimeRequest>(`/overtime-requests/${id}/reject`, { reason });
}

export async function retroactiveApproveOvertime(id: string, reason: string): Promise<OvertimeRequest> {
  return api.post<OvertimeRequest>(`/overtime-requests/${id}/retroactive-approve`, { reason });
}

export interface OvertimeRecord {
  id: string;
  employeeId: string;
  overtimeRequestId?: string | null;
  date: string;
  plannedMinutes: number;
  actualMinutes: number;
  payableMinutes: number;
  dayType: 'HARI_KERJA' | 'ISTIRAHAT_MINGGUAN' | 'HARI_LIBUR_RESM';
  isRetroactive: boolean;
  isPaid: boolean;
}

export async function fetchOvertimeRecords(params?: { employeeId?: string; startDate?: string; endDate?: string }): Promise<OvertimeRecord[]> {
  return api.get<OvertimeRecord[]>('/overtime', { params: params as Record<string, unknown> });
}
