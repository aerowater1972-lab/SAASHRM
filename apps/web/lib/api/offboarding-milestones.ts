import { api } from '@/lib/api';

export async function fetchOffboardingMilestones(
  tenantId: string,
  params?: { resignationId?: string; status?: string; page?: number; limit?: number }
) {
  const res: any = await api.get('/offboarding-milestones', { params: { ...params, tenantId } });
  return res;
}

export async function fetchOffboardingMilestonesByResignation(
  tenantId: string,
  resignationId: string
) {
  const res: any = await api.get(`/offboarding-milestones/resignation/${resignationId}`, { params: { tenantId } });
  return res;
}

export async function createOffboardingMilestone(
  tenantId: string,
  resignationId: string,
  data: any
) {
  const res: any = await api.post(`/offboarding-milestones/resignation/${resignationId}`, data, { params: { tenantId } });
  return res.data;
}

export async function createOffboardingMilestonesBulk(
  tenantId: string,
  resignationId: string,
  milestones: any[]
) {
  const res: any = await api.post(`/offboarding-milestones/resignation/${resignationId}/bulk`, { milestones }, { params: { tenantId } });
  return res.data;
}

export async function updateOffboardingMilestone(
  tenantId: string,
  id: string,
  data: any
) {
  const res: any = await api.patch(`/offboarding-milestones/${id}`, data, { params: { tenantId } });
  return res.data;
}

export async function completeOffboardingMilestone(
  tenantId: string,
  id: string,
  data: { completedBy: string; completionNotes?: string }
) {
  const res: any = await api.patch(`/offboarding-milestones/${id}/complete`, data, { params: { tenantId } });
  return res.data;
}

export async function deleteOffboardingMilestone(
  tenantId: string,
  id: string
) {
  const res: any = await api.delete(`/offboarding-milestones/${id}`, { params: { tenantId } });
  return res.data;
}

export async function generateDefaultMilestones(
  tenantId: string,
  resignationId: string
) {
  const res: any = await api.post(`/offboarding-milestones/resignation/${resignationId}/generate-defaults`, {}, { params: { tenantId } });
  return res.data;
}
