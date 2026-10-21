import { useQuery, useMutation, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import {
  fetchOffboardingMilestones,
  fetchOffboardingMilestonesByResignation,
  createOffboardingMilestone,
  createOffboardingMilestonesBulk,
  updateOffboardingMilestone,
  completeOffboardingMilestone,
  deleteOffboardingMilestone,
  generateDefaultMilestones,
} from '@/lib/api/offboarding-milestones';
import { useToast } from '@/lib/toast';

export function useOffboardingMilestones(
  queryKey: string[],
  params?: { tenantId?: string; resignationId?: string; status?: string; page?: number; limit?: number }
) {
  return useQuery({
    queryKey: [...queryKey, params],
    queryFn: () => fetchOffboardingMilestones(params?.tenantId || '', params),
    placeholderData: keepPreviousData,
  });
}

export function useOffboardingMilestonesByResignation(tenantId: string, resignationId: string) {
  return useQuery({
    queryKey: ['offboarding-milestones', 'resignation', resignationId],
    queryFn: () => fetchOffboardingMilestonesByResignation(tenantId, resignationId),
    enabled: !!resignationId,
  });
}

export function useGenerateDefaultMilestones() {
  const qc = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: (data: { tenantId: string; resignationId: string }) =>
      generateDefaultMilestones(data.tenantId, data.resignationId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['offboarding-milestones'] });
      toast('Sukses', 'Default milestones dibuat');
    },
    onError: (err: any) => toast(err?.message || 'Gagal membuat milestones', 'error'),
  });
}

export function useCreateOffboardingMilestone() {
  const qc = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: (data: { tenantId: string; resignationId: string; payload: any }) =>
      createOffboardingMilestone(data.tenantId, data.resignationId, data.payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['offboarding-milestones'] });
      toast('Sukses', 'Milestone dibuat');
    },
    onError: (err: any) => toast(err?.message || 'Gagal membuat milestone', 'error'),
  });
}

export function useUpdateOffboardingMilestone() {
  const qc = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: (data: { tenantId: string; id: string; payload: any }) =>
      updateOffboardingMilestone(data.tenantId, data.id, data.payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['offboarding-milestones'] });
      toast('Sukses', 'Milestone diperbarui');
    },
    onError: (err: any) => toast(err?.message || 'Gagal memperbarui milestone', 'error'),
  });
}

export function useCompleteOffboardingMilestone() {
  const qc = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: (data: { tenantId: string; id: string; payload: any }) =>
      completeOffboardingMilestone(data.tenantId, data.id, data.payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['offboarding-milestones'] });
      toast('Sukses', 'Milestone selesai');
    },
    onError: (err: any) => toast(err?.message || 'Gagal menandai selesai', 'error'),
  });
}

export function useDeleteOffboardingMilestone() {
  const qc = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: (data: { tenantId: string; id: string }) => deleteOffboardingMilestone(data.tenantId, data.id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['offboarding-milestones'] });
      toast('Sukses', 'Milestone dihapus');
    },
    onError: (err: any) => toast(err?.message || 'Gagal menghapus milestone', 'error'),
  });
}
