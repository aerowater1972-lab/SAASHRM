import { api } from '@/lib/api';

export async function fetchExitInterviewStats(tenantId: string) {
  const res: any = await api.get('/exit-interview/stats', { params: { tenantId } });
  return res.data;
}

export async function fetchExitInterviewTrends(tenantId: string, months = '6') {
  const res: any = await api.get('/exit-interview/trends', { params: { tenantId, months } });
  return res.data;
}

export async function createExitInterview(
  tenantId: string,
  resignationId: string,
  data: any
) {
  const res: any = await api.post(`/exit-interview/resignation/${resignationId}`, data, { params: { tenantId } });
  return res.data;
}

export async function createExitSurvey(
  tenantId: string,
  employeeId: string,
  data: any
) {
  const res: any = await api.post('/exit-interview/survey', data, { params: { tenantId, employeeId } });
  return res.data;
}

export async function updateExitSurvey(
  tenantId: string,
  exitInterviewId: string,
  data: any
) {
  const res: any = await api.post(`/exit-interview/survey/${exitInterviewId}`, data, { params: { tenantId } });
  return res.data;
}
