import { useQuery, useMutation, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import { useState } from 'react';
import {
  fetchBenefits,
  fetchBenefit,
  fetchAssets,
  fetchAsset,
  fetchTrainings,
  fetchTraining,
  createTraining,
  updateTraining,
  fetchCertifications,
  fetchResignations,
  fetchResignation,
  createResignation,
  createCertification,
  updateCertification,
  fetchEligibilityRules,
  createEligibilityRule,
  deleteEligibilityRule,
  fetchFinalSettlement,
  createFinalSettlement,
  approveResignation,
  rejectResignation,
  offboardResignation,
  updateResignationTask,
  cancelTraining,
  fetchAssetRequests,
  createAssetRequest,
  approveAssetRequest,
  rejectAssetRequest,
  fulfillAssetRequest,
  cancelAssetRequest,
  deleteAssetRequest,
  fetchAssetTransfers,
  createAssetTransfer,
  approveAssetTransfer,
  rejectAssetTransfer,
  cancelAssetTransfer,
  fetchAssetDisposals,
  createAssetDisposal,
  approveAssetDisposal,
  rejectAssetDisposal,
  cancelAssetDisposal,
  type AssetWorkflowListParams,
  type AssetWorkflowPage,
} from '@/lib/api/benefits';
import type { CreateTrainingInput, CreateResignationInput, CreateAssetRequestInput, FulfillAssetRequestInput, CreateAssetTransferInput, CreateAssetDisposalInput } from '@/lib/schemas/benefits';
import { useToast } from '@/lib/toast';

export function useTable<T>(queryKey: string[], fetcher: (params: { page: number; limit: number; q?: string }) => Promise<{ data: T[]; total: number }>) {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const limit = 20;

  const query = useQuery({
    queryKey: [...queryKey, { page, limit, q: search || undefined }],
    queryFn: () => fetcher({ page, limit, q: search || undefined }),
    placeholderData: keepPreviousData,
  });

  return {
    rows: (query.data?.data || []) as T[],
    total: query.data?.total || 0,
    page,
    setPage,
    search,
    setSearch: (v: string) => { setSearch(v); setPage(1); },
    isLoading: query.isLoading,
    error: query.error,
    refetch: query.refetch,
  };
}

export function useBenefits() {
  return useTable<any>(['benefits'], fetchBenefits);
}

export function useBenefit(id: string) {
  return useQuery({
    queryKey: ['benefits', id],
    queryFn: () => fetchBenefit(id),
    enabled: !!id,
  });
}

export function useAssets() {
  return useTable<any>(['assets'], async (params) => {
    const res = await fetchAssets(params);
    return res;
  });
}

export function useAsset(id: string) {
  return useQuery({
    queryKey: ['assets', id],
    queryFn: () => fetchAsset(id),
    enabled: !!id,
  });
}

export function useTrainings() {
  return useTable<any>(['trainings'], fetchTrainings);
}

export function useTraining(id: string) {
  return useQuery({
    queryKey: ['trainings', id],
    queryFn: () => fetchTraining(id),
    enabled: !!id,
  });
}

export function useCreateTraining() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: CreateTrainingInput) => createTraining(data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['trainings'] }),
  });
}

export function useUpdateTraining() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<CreateTrainingInput> }) => updateTraining(id, data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['trainings'] }),
  });
}

export function useCertifications() {
  return useTable<any>(['certifications'], fetchCertifications);
}

export function useResignations() {
  return useTable<any>(['resignations'], fetchResignations);
}

export function useResignation(id: string) {
  return useQuery({
    queryKey: ['resignations', id],
    queryFn: () => fetchResignation(id),
    enabled: !!id,
  });
}

export function useCreateResignation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: CreateResignationInput) => createResignation(data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['resignations'] }),
  });
}

export function useCertificationsTable() {
  return useTable<any>(['certifications'], fetchCertifications);
}

export function useCreateCertification() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: any) => createCertification(data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['certifications'] }),
  });
}

export function useUpdateCertification() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: any }) => updateCertification(id, data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['certifications'] }),
  });
}

export function useEligibilityRules() {
  return useQuery({
    queryKey: ['eligibility-rules'],
    queryFn: fetchEligibilityRules,
  });
}

export function useCreateEligibilityRule() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: { benefitId: string; gradeId?: string; departmentId?: string }) => createEligibilityRule(data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['eligibility-rules'] }),
  });
}

export function useDeleteEligibilityRule() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteEligibilityRule(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['eligibility-rules'] }),
  });
}

export function useFinalSettlement(id: string) {
  return useQuery({
    queryKey: ['resignations', id, 'final-settlement'],
    queryFn: () => fetchFinalSettlement(id),
    enabled: !!id,
  });
}

export function useCreateFinalSettlement() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: any }) => createFinalSettlement(id, data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['resignations'] }),
  });
}

export function useApproveResignation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => approveResignation(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['resignations'] }),
  });
}

export function useRejectResignation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => rejectResignation(id, reason),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['resignations'] }),
  });
}

export function useOffboardResignation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => offboardResignation(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['resignations'] }),
  });
}

export function useUpdateResignationTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, taskId }: { id: string; taskId: string }) => updateResignationTask(id, taskId),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['resignations'] }),
  });
}

export function useCancelTraining() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => cancelTraining(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['trainings'] }),
  });
}

// ---------------------------------------------------------------------------
// Asset workflows — permintaan, mutasi, dan penghapusan aset
// ---------------------------------------------------------------------------

const ASSET_WORKFLOW_PAGE_SIZE = 20;

interface AssetWorkflowTableState<T> {
  rows: T[];
  total: number;
  page: number;
  setPage: (page: number) => void;
  search: string;
  setSearch: (value: string) => void;
  status: string;
  setStatus: (value: string) => void;
  isLoading: boolean;
  error: Error | null;
  refetch: () => void;
}

function useAssetWorkflowTable<T>(
  queryKey: string,
  fetcher: (params: AssetWorkflowListParams) => Promise<AssetWorkflowPage<T>>,
  enabled = true,
): AssetWorkflowTableState<T> {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');

  const query = useQuery({
    queryKey: [queryKey, { page, limit: ASSET_WORKFLOW_PAGE_SIZE, q: search || undefined, status: status || undefined }],
    queryFn: () =>
      fetcher({ page, limit: ASSET_WORKFLOW_PAGE_SIZE, search: search || undefined, status: status || undefined }),
    placeholderData: keepPreviousData,
    enabled,
  });

  return {
    rows: (query.data?.data || []) as T[],
    total: query.data?.total || 0,
    page,
    setPage,
    search,
    setSearch: (value: string) => {
      setSearch(value);
      setPage(1);
    },
    status,
    setStatus: (value: string) => {
      setStatus(value);
      setPage(1);
    },
    isLoading: query.isLoading,
    error: query.error,
    refetch: query.refetch,
  };
}

export function useAssetRequests(enabled = true) {
  return useAssetWorkflowTable<any>('asset-requests', fetchAssetRequests, enabled);
}

export function useAssetTransfers(enabled = true) {
  return useAssetWorkflowTable<any>('asset-transfers', fetchAssetTransfers, enabled);
}

export function useAssetDisposals(enabled = true) {
  return useAssetWorkflowTable<any>('asset-disposals', fetchAssetDisposals, enabled);
}

function useAssetWorkflowMutation<TInput>(
  mutationFn: (input: TInput) => Promise<unknown>,
  invalidates: string[],
) {
  const qc = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn,
    onSuccess: () => invalidates.forEach((key) => qc.invalidateQueries({ queryKey: [key] })),
    onError: (error: any) => toast(error?.message || 'Gagal memproses permintaan aset', 'error'),
  });
}

export function useCreateAssetRequest() {
  return useAssetWorkflowMutation<CreateAssetRequestInput>((data) => createAssetRequest(data), ['asset-requests']);
}

export function useApproveAssetRequest() {
  return useAssetWorkflowMutation<string>((id) => approveAssetRequest(id), ['asset-requests']);
}

export function useRejectAssetRequest() {
  return useAssetWorkflowMutation<string>((id) => rejectAssetRequest(id), ['asset-requests']);
}

export function useFulfillAssetRequest() {
  return useAssetWorkflowMutation<{ id: string; input: FulfillAssetRequestInput }>(
    ({ id, input }) => fulfillAssetRequest(id, input),
    ['asset-requests', 'assets'],
  );
}

export function useCancelAssetRequest() {
  return useAssetWorkflowMutation<string>((id) => cancelAssetRequest(id), ['asset-requests']);
}

export function useDeleteAssetRequest() {
  return useAssetWorkflowMutation<string>((id) => deleteAssetRequest(id), ['asset-requests']);
}

export function useCreateAssetTransfer() {
  return useAssetWorkflowMutation<CreateAssetTransferInput>((data) => createAssetTransfer(data), ['asset-transfers']);
}

export function useApproveAssetTransfer() {
  return useAssetWorkflowMutation<string>((id) => approveAssetTransfer(id), ['asset-transfers', 'assets']);
}

export function useRejectAssetTransfer() {
  return useAssetWorkflowMutation<string>((id) => rejectAssetTransfer(id), ['asset-transfers']);
}

export function useCancelAssetTransfer() {
  return useAssetWorkflowMutation<string>((id) => cancelAssetTransfer(id), ['asset-transfers']);
}

export function useCreateAssetDisposal() {
  return useAssetWorkflowMutation<CreateAssetDisposalInput>((data) => createAssetDisposal(data), ['asset-disposals']);
}

export function useApproveAssetDisposal() {
  return useAssetWorkflowMutation<string>((id) => approveAssetDisposal(id), ['asset-disposals', 'assets']);
}

export function useRejectAssetDisposal() {
  return useAssetWorkflowMutation<string>((id) => rejectAssetDisposal(id), ['asset-disposals']);
}

export function useCancelAssetDisposal() {
  return useAssetWorkflowMutation<string>((id) => cancelAssetDisposal(id), ['asset-disposals']);
}
