import { api, API_BASE, authHeaders } from '@/lib/api';
import type {
  HrForm,
  FormAnalytics,
  FormResponseRow,
  FormTemplate,
  PaginatedResponse,
} from '@/lib/types';

export interface FormListParams {
  page?: number;
  limit?: number;
  type?: string;
  status?: string;
  search?: string;
}

export async function fetchForms(params?: FormListParams): Promise<PaginatedResponse<HrForm>> {
  return api.get<PaginatedResponse<HrForm>>('/forms', { params: params as Record<string, unknown> });
}

export async function fetchForm(id: string): Promise<HrForm> {
  return api.get<HrForm>(`/forms/${id}`);
}

export async function createForm(data: Record<string, unknown>): Promise<HrForm> {
  return api.post<HrForm>('/forms', data);
}

export async function updateForm(id: string, data: Record<string, unknown>): Promise<HrForm> {
  return api.put<HrForm>(`/forms/${id}`, data);
}

export async function deleteForm(id: string): Promise<{ deleted: boolean }> {
  return api.delete<{ deleted: boolean }>(`/forms/${id}`);
}

export async function publishForm(id: string): Promise<HrForm> {
  return api.post<HrForm>(`/forms/${id}/publish`);
}

export async function closeForm(id: string): Promise<HrForm> {
  return api.post<HrForm>(`/forms/${id}/close`);
}

export async function duplicateForm(id: string): Promise<HrForm> {
  return api.post<HrForm>(`/forms/${id}/duplicate`);
}

export async function fetchFormTemplates(): Promise<FormTemplate[]> {
  return api.get<FormTemplate[]>('/forms/templates');
}

export async function fetchFormResponses(
  id: string,
  params?: { page?: number; limit?: number },
): Promise<PaginatedResponse<FormResponseRow>> {
  return api.get<PaginatedResponse<FormResponseRow>>(`/forms/${id}/responses`, {
    params: params as Record<string, unknown>,
  });
}

export async function fetchFormAnalytics(id: string): Promise<FormAnalytics> {
  return api.get<FormAnalytics>(`/forms/${id}/analytics`);
}

export async function submitFormResponse(
  id: string,
  data: { answers: Record<string, any>; respondentToken?: string; durationMs?: number },
): Promise<{ id: string; submittedAt: string; thankYouMessage: string }> {
  return api.post<{ id: string; submittedAt: string; thankYouMessage: string }>(
    `/forms/${id}/respond`,
    data,
  );
}

export async function distributeForm(
  id: string,
  data: { message?: string },
): Promise<{ targeted: number; sent: number; link: string }> {
  return api.post<{ targeted: number; sent: number; link: string }>(`/forms/${id}/distribute`, data);
}

/** Raw CSV download URL (auth handled by browser session/headers via api client export elsewhere). */
export function formExportPath(id: string): string {
  return `/forms/${id}/responses/export`;
}

/** Download form responses as CSV blob (auth handled by session + auth headers). */
export async function exportFormResponsesCsv(id: string): Promise<Blob> {
  const res = await fetch(`${API_BASE}${formExportPath(id)}`, {
    method: 'GET',
    credentials: 'include',
    headers: authHeaders(),
  });
  if (!res.ok) throw new Error('Gagal mengekspor CSV respon form');
  return res.blob();
}
