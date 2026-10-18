import { api } from '@/lib/api';
import type { Benefit, Asset, Training, Certification, ResignationRequest } from '@/lib/types';

export async function fetchBenefits(params?: { page?: number; limit?: number; q?: string }): Promise<{ data: Benefit[]; total: number }> {
  const res: any = await api.get('/benefits', { params });
  return { data: res.data ?? (Array.isArray(res) ? res : []), total: res.total ?? (Array.isArray(res) ? res.length : 0) };
}

export async function fetchBenefit(id: string): Promise<Benefit> {
  return api.get(`/benefits/${id}`);
}

export async function fetchAssets(params?: { page?: number; limit?: number; q?: string }): Promise<{ data: Asset[]; total: number }> {
  const res: any = await api.get('/assets', { params });
  return { data: res.data ?? (Array.isArray(res) ? res : []), total: res.total ?? (Array.isArray(res) ? res.length : 0) };
}

export async function fetchAsset(id: string): Promise<Asset> {
  return api.get(`/assets/${id}`);
}

export async function fetchTrainings(params?: { page?: number; limit?: number; q?: string }): Promise<{ data: Training[]; total: number }> {
  const res: any = await api.get('/learning/trainings', { params });
  return { data: res.data ?? (Array.isArray(res) ? res : []), total: res.total ?? (Array.isArray(res) ? res.length : 0) };
}

export async function fetchTraining(id: string): Promise<Training> {
  return api.get(`/learning/trainings/${id}`);
}

export async function createTraining(data: any): Promise<Training> {
  return api.post('/learning/trainings', data);
}

export async function updateTraining(id: string, data: any): Promise<Training> {
  return api.put(`/learning/trainings/${id}`, data);
}

export async function fetchCertifications(params?: { page?: number; limit?: number; q?: string }): Promise<{ data: Certification[]; total: number }> {
  const res: any = await api.get('/learning/certifications', { params });
  return { data: res.data ?? (Array.isArray(res) ? res : []), total: res.total ?? (Array.isArray(res) ? res.length : 0) };
}

export async function createCertification(data: any): Promise<Certification> {
  return api.post('/learning/certifications', data);
}

export async function updateCertification(id: string, data: any): Promise<Certification> {
  return api.put(`/learning/certifications/${id}`, data);
}

export async function fetchResignations(params?: { page?: number; limit?: number; q?: string }): Promise<{ data: ResignationRequest[]; total: number }> {
  const res: any = await api.get('/resignation/requests', { params });
  return { data: res.data ?? (Array.isArray(res) ? res : []), total: res.total ?? (Array.isArray(res) ? res.length : 0) };
}

export async function fetchResignation(id: string): Promise<ResignationRequest> {
  return api.get(`/resignation/requests/${id}`);
}

export async function createResignation(data: any): Promise<ResignationRequest> {
  return api.post('/resignation/requests', data);
}

export async function fetchFinalSettlement(id: string): Promise<any> {
  return api.get(`/resignation/requests/${id}/final-settlement`);
}

export async function createFinalSettlement(id: string, data: any): Promise<any> {
  return api.post(`/resignation/requests/${id}/final-settlement`, data);
}

export async function approveResignation(id: string): Promise<void> {
  return api.put(`/resignation/requests/${id}/approve`, {});
}

export async function rejectResignation(id: string, reason: string): Promise<void> {
  return api.put(`/resignation/requests/${id}/reject`, { reason });
}

export async function offboardResignation(id: string): Promise<void> {
  return api.post(`/resignation/requests/${id}/offboard`, {});
}

export async function updateResignationTask(id: string, taskId: string): Promise<void> {
  return api.put(`/resignation/requests/${id}/tasks/${taskId}`, {});
}

export async function cancelTraining(id: string): Promise<void> {
  return api.post(`/learning/trainings/${id}/cancel`, {});
}

export async function fetchEligibilityRules(): Promise<any[]> {
  return api.get('/benefits/eligibility-rules');
}

export async function createEligibilityRule(data: { benefitId: string; gradeId?: string; departmentId?: string }): Promise<any> {
  return api.post('/benefits/eligibility-rules', data);
}

export async function deleteEligibilityRule(id: string): Promise<void> {
  return api.delete(`/benefits/eligibility-rules/${id}`);
}

// ---------------------------------------------------------------------------
// Asset workflows — permintaan, mutasi, dan penghapusan aset
// ---------------------------------------------------------------------------

export interface AssetWorkflowListParams {
  page?: number;
  limit?: number;
  search?: string;
  status?: string;
}

export interface AssetWorkflowPage<T> {
  data: T[];
  total: number;
}

/** Backend mengembalikan array polos (tanpa `page`) atau envelope `{ data, total }`. */
function toWorkflowPage<T>(res: any): AssetWorkflowPage<T> {
  if (Array.isArray(res)) return { data: res, total: res.length };
  return { data: res?.data ?? [], total: res?.total ?? 0 };
}

export async function fetchAssetRequests(params?: AssetWorkflowListParams): Promise<AssetWorkflowPage<any>> {
  return toWorkflowPage(await api.get<any>('/asset-requests', { params: params as Record<string, unknown> }));
}

export async function createAssetRequest(data: any): Promise<any> {
  return api.post<any>('/asset-requests', data);
}

export async function approveAssetRequest(id: string): Promise<any> {
  return api.post<any>(`/asset-requests/${id}/approve`, {});
}

export async function rejectAssetRequest(id: string): Promise<any> {
  return api.post<any>(`/asset-requests/${id}/reject`, {});
}

export async function fulfillAssetRequest(id: string, data: { assetId: string; notes?: string }): Promise<any> {
  return api.post<any>(`/asset-requests/${id}/fulfill`, data);
}

export async function cancelAssetRequest(id: string): Promise<any> {
  return api.post<any>(`/asset-requests/${id}/cancel`, {});
}

export async function deleteAssetRequest(id: string): Promise<{ success: boolean; id: string }> {
  return api.delete<{ success: boolean; id: string }>(`/asset-requests/${id}`);
}

export async function fetchAssetTransfers(params?: AssetWorkflowListParams): Promise<AssetWorkflowPage<any>> {
  return toWorkflowPage(await api.get<any>('/asset-transfers', { params: params as Record<string, unknown> }));
}

export async function createAssetTransfer(data: any): Promise<any> {
  return api.post<any>('/asset-transfers', data);
}

export async function approveAssetTransfer(id: string): Promise<any> {
  return api.post<any>(`/asset-transfers/${id}/approve`, {});
}

export async function rejectAssetTransfer(id: string): Promise<any> {
  return api.post<any>(`/asset-transfers/${id}/reject`, {});
}

export async function cancelAssetTransfer(id: string): Promise<any> {
  return api.post<any>(`/asset-transfers/${id}/cancel`, {});
}

export async function fetchAssetDisposals(params?: AssetWorkflowListParams): Promise<AssetWorkflowPage<any>> {
  return toWorkflowPage(await api.get<any>('/asset-disposals', { params: params as Record<string, unknown> }));
}

export async function createAssetDisposal(data: any): Promise<any> {
  return api.post<any>('/asset-disposals', data);
}

export async function approveAssetDisposal(id: string): Promise<any> {
  return api.post<any>(`/asset-disposals/${id}/approve`, {});
}

export async function rejectAssetDisposal(id: string): Promise<any> {
  return api.post<any>(`/asset-disposals/${id}/reject`, {});
}

export async function cancelAssetDisposal(id: string): Promise<any> {
  return api.post<any>(`/asset-disposals/${id}/cancel`, {});
}

/** Cari aset untuk pemilih (picker) — mis. hanya status AVAILABLE saat pemenuhan. */
export async function searchAssets(params?: { q?: string; status?: string; limit?: number }): Promise<any[]> {
  const res: any = await api.get('/assets', { params: params as Record<string, unknown> });
  return Array.isArray(res) ? res : res?.data ?? [];
}
