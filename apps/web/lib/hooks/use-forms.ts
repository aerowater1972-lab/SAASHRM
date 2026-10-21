import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/lib/query-keys';
import {
  fetchForms,
  fetchForm,
  createForm,
  updateForm,
  deleteForm,
  publishForm,
  closeForm,
  duplicateForm,
  fetchFormTemplates,
  fetchFormResponses,
  fetchFormAnalytics,
  submitFormResponse,
  distributeForm,
  exportFormResponsesCsv,
  type FormListParams,
} from '@/lib/api/forms';

export function useForms(params?: FormListParams) {
  return useQuery({
    queryKey: queryKeys.forms.list(params as Record<string, unknown>),
    queryFn: () => fetchForms(params),
  });
}

export function useForm(id: string) {
  return useQuery({
    queryKey: queryKeys.forms.detail(id),
    queryFn: () => fetchForm(id),
    enabled: !!id,
  });
}

export function useFormTemplates() {
  return useQuery({
    queryKey: queryKeys.forms.templates,
    queryFn: fetchFormTemplates,
  });
}

export function useCreateForm() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: Record<string, unknown>) => createForm(data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.forms.all });
    },
  });
}

export function useUpdateForm(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: Record<string, unknown>) => updateForm(id, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.forms.all });
    },
  });
}

export function useDeleteForm() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteForm(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.forms.all });
    },
  });
}

export function usePublishForm() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => publishForm(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.forms.all });
    },
  });
}

export function useCloseForm() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => closeForm(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.forms.all });
    },
  });
}

export function useDuplicateForm() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => duplicateForm(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.forms.all });
    },
  });
}

export function useFormResponses(id: string, params?: { page?: number; limit?: number }) {
  return useQuery({
    queryKey: queryKeys.forms.responses(id, params as Record<string, unknown>),
    queryFn: () => fetchFormResponses(id, params),
    enabled: !!id,
  });
}

export function useFormAnalytics(id: string) {
  return useQuery({
    queryKey: queryKeys.forms.analytics(id),
    queryFn: () => fetchFormAnalytics(id),
    enabled: !!id,
  });
}

export function useSubmitFormResponse() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: Record<string, unknown> }) => submitFormResponse(id, data as any),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.forms.all });
    },
  });
}

export function useDistributeForm() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, message }: { id: string; message?: string }) => distributeForm(id, { message }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.forms.all });
    },
  });
}

/** Download responses CSV blob — caller handles browser download. */
export function useExportFormCsv() {
  return useMutation({
    mutationFn: (id: string) => exportFormResponsesCsv(id),
  });
}
