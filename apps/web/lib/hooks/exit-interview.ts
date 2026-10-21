import { useQuery, useMutation, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import {
  fetchExitInterviewStats,
  fetchExitInterviewTrends,
  createExitInterview,
  createExitSurvey,
  updateExitSurvey,
} from '@/lib/api/exit-interview';
import { useToast } from '@/lib/toast';

export function useExitInterviewStats(tenantId: string) {
  return useQuery({
    queryKey: ['exit-interview', 'stats', tenantId],
    queryFn: () => fetchExitInterviewStats(tenantId),
  });
}

export function useExitInterviewTrends(tenantId: string, months = '6') {
  return useQuery({
    queryKey: ['exit-interview', 'trends', tenantId, months],
    queryFn: () => fetchExitInterviewTrends(tenantId, months),
  });
}

export function useCreateExitInterview() {
  const qc = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: (data: { tenantId: string; resignationId: string; payload: any }) =>
      createExitInterview(data.tenantId, data.resignationId, data.payload),
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ['exit-interview', 'stats', data.tenantId] });
      toast('Sukses', 'Exit interview dibuat');
    },
    onError: (err: any) => toast(err?.message || 'Gagal membuat exit interview', 'error'),
  });
}

export function useCreateExitSurvey() {
  const qc = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: (data: { tenantId: string; employeeId: string; payload: any }) =>
      createExitSurvey(data.tenantId, data.employeeId, data.payload),
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ['exit-interview', 'stats', data.tenantId] });
      toast('Sukses', 'Survey exit selesai');
    },
    onError: (err: any) => toast(err?.message || 'Gagal mengisi survey', 'error'),
  });
}

export function useUpdateExitSurvey() {
  const qc = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: (data: { tenantId: string; exitInterviewId: string; payload: any }) =>
      updateExitSurvey(data.tenantId, data.exitInterviewId, data.payload),
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ['exit-interview', 'stats', data.tenantId] });
      toast('Sukses', 'Survey diperbarui');
    },
    onError: (err: any) => toast(err?.message || 'Gagal memperbarui survey', 'error'),
  });
}
