import { api } from '@/lib/api';

export async function fetchOnboardingTasks(
  tenantId: string,
  params?: { employeeId?: string; status?: string; page?: number; limit?: number }
) {
  const res: any = await api.get('/onboarding-tasks', { params: { ...params, tenantId } });
  return res;
}

export async function fetchOnboardingTasksByEmployee(
  tenantId: string,
  employeeId: string
) {
  const res: any = await api.get(`/onboarding-tasks/employee/${employeeId}`, { params: { tenantId } });
  return res;
}

export async function fetchOnboardingCompletionRate(
  tenantId: string,
  employeeId: string
) {
  const res: any = await api.get(`/onboarding-tasks/employee/${employeeId}/completion-rate`, { params: { tenantId } });
  return res;
}

export async function createOnboardingTask(
  tenantId: string,
  employeeId: string,
  data: any
) {
  const res: any = await api.post(`/onboarding-tasks/employee/${employeeId}`, data, { params: { tenantId } });
  return res.data;
}

export async function createOnboardingTasksBulk(
  tenantId: string,
  employeeId: string,
  tasks: any[]
) {
  const res: any = await api.post(`/onboarding-tasks/employee/${employeeId}/bulk`, { tasks }, { params: { tenantId } });
  return res.data;
}

export async function updateOnboardingTask(
  tenantId: string,
  id: string,
  data: any
) {
  const res: any = await api.patch(`/onboarding-tasks/${id}`, data, { params: { tenantId } });
  return res.data;
}

export async function completeOnboardingTask(
  tenantId: string,
  id: string,
  data: { completedBy: string; completionNotes?: string }
) {
  const res: any = await api.patch(`/onboarding-tasks/${id}/complete`, data, { params: { tenantId } });
  return res.data;
}

export async function deleteOnboardingTask(
  tenantId: string,
  id: string
) {
  const res: any = await api.delete(`/onboarding-tasks/${id}`, { params: { tenantId } });
  return res.data;
}
