import { useQuery, useMutation, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import {
  fetchOnboardingTasks,
  fetchOnboardingTasksByEmployee,
  fetchOnboardingCompletionRate,
  createOnboardingTask,
  createOnboardingTasksBulk,
  updateOnboardingTask,
  completeOnboardingTask,
  deleteOnboardingTask,
} from '@/lib/api/onboarding-tasks';
import { useToast } from '@/lib/toast';

// Table hook
export function useOnboardingTasks(
  queryKey: string[],
  params?: {
    tenantId?: string;
    employeeId?: string;
    status?: string;
    page?: number;
    limit?: number;
  }
) {
  return useQuery({
    queryKey: [...queryKey, params],
    queryFn: () => fetchOnboardingTasks(params?.tenantId || '', params),
    placeholderData: keepPreviousData,
  });
}

// Get tasks by employee
export function useOnboardingTasksByEmployee(tenantId: string, employeeId: string) {
  return useQuery({
    queryKey: ['onboarding-tasks', 'employee', employeeId],
    queryFn: () => fetchOnboardingTasksByEmployee(tenantId, employeeId),
    enabled: !!employeeId,
  });
}

// Completion rate
export function useOnboardingCompletionRate(tenantId: string, employeeId: string) {
  return useQuery({
    queryKey: ['onboarding-tasks', 'completion-rate', employeeId],
    queryFn: () => fetchOnboardingCompletionRate(tenantId, employeeId),
    enabled: !!employeeId,
  });
}

// CRUD mutations
export function useCreateOnboardingTask() {
  const qc = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: (data: { tenantId: string; employeeId: string; payload: any }) =>
      createOnboardingTask(data.tenantId, data.employeeId, data.payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['onboarding-tasks'] });
      toast('Sukses', 'Task onboarding dibuat');
    },
    onError: (err: any) => toast(err?.message || 'Gagal membuat task', 'error'),
  });
}

export function useCreateOnboardingTasksBulk() {
  const qc = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: (data: { tenantId: string; employeeId: string; payload: any[] }) =>
      createOnboardingTasksBulk(data.tenantId, data.employeeId, data.payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['onboarding-tasks'] });
      toast('Sukses', 'Task dibuat');
    },
    onError: (err: any) => toast(err?.message || 'Gagal membuat task', 'error'),
  });
}

export function useUpdateOnboardingTask() {
  const qc = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: (data: { tenantId: string; id: string; payload: any }) =>
      updateOnboardingTask(data.tenantId, data.id, data.payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['onboarding-tasks'] });
      toast('Sukses', 'Task diperbarui');
    },
    onError: (err: any) => toast(err?.message || 'Gagal memperbarui task', 'error'),
  });
}

export function useCompleteOnboardingTask() {
  const qc = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: (data: { tenantId: string; id: string; payload: any }) =>
      completeOnboardingTask(data.tenantId, data.id, data.payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['onboarding-tasks'] });
      toast('Sukses', 'Task diselesaikan');
    },
    onError: (err: any) => toast(err?.message || 'Gagal menandai selesai', 'error'),
  });
}

export function useDeleteOnboardingTask() {
  const qc = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: (data: { tenantId: string; id: string }) => deleteOnboardingTask(data.tenantId, data.id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['onboarding-tasks'] });
      toast('Sukses', 'Task dihapus');
    },
    onError: (err: any) => toast(err?.message || 'Gagal menghapus task', 'error'),
  });
}
