import { api } from '@/lib/api';

export type BiometricType = 'FINGERPRINT' | 'FACE';

export type LivenessAction = 'BLINK' | 'TURN_HEAD';

export async function enrollBiometric(data: {
  type: BiometricType;
  reference: string;
  deviceId?: string;
  livenessToken?: string;
}): Promise<Record<string, unknown>> {
  return api.post<Record<string, unknown>>('/attendance/biometric/enroll', data);
}

export type BiometricCredential = {
  id: string;
  tenantId: string;
  employeeId: string;
  type: BiometricType;
  reference: string;
  deviceId: string | null;
  isActive: boolean;
  enrolledAt: string;
  updatedAt: string;
};

export async function enrollBiometricForEmployee(data: {
  employeeId: string;
  type: BiometricType;
  reference: string;
  deviceId?: string;
  livenessToken?: string;
}): Promise<BiometricCredential> {
  return api.post<BiometricCredential>('/attendance/biometric/admin/enroll', data);
}

export async function listBiometricsForEmployee(
  employeeId: string,
): Promise<BiometricCredential[]> {
  return api.get<BiometricCredential[]>(`/attendance/biometric/admin/${employeeId}`);
}

export async function setBiometricActive(
  id: string,
  isActive: boolean,
): Promise<BiometricCredential> {
  return api.patch<BiometricCredential>(`/attendance/biometric/admin/credential/${id}`, { isActive });
}

export async function deleteBiometricCredential(id: string): Promise<{ id: string; deleted: boolean }> {
  return api.delete<{ id: string; deleted: boolean }>(`/attendance/biometric/admin/credential/${id}`);
}

export async function verifyFace(data: {
  embedding: number[];
  livenessToken?: string;
}): Promise<{ matched: boolean; score: number }> {
  return api.post<{ matched: boolean; score: number }>('/attendance/biometric/verify', data);
}

export type AntiSpoofThresholds = {
  maxGpsAccuracy: number;
  maxClockSkewMs: number;
  maxTravelSpeedKmh: number;
  faceMatchThreshold: number;
  minLivenessScore: number;
};

export type AntiSpoofSettings = {
  effective: AntiSpoofThresholds & { hardBlock: boolean };
  overrides: Partial<AntiSpoofThresholds> & { hardBlock?: boolean };
  defaults: AntiSpoofThresholds & { hardBlock: boolean };
};

export type AntiSpoofUpdate = {
  maxGpsAccuracy?: number | null;
  maxClockSkewMs?: number | null;
  maxTravelSpeedKmh?: number | null;
  faceMatchThreshold?: number | null;
  minLivenessScore?: number | null;
  hardBlock?: boolean | null;
};

export async function getAntiSpoofSettings(): Promise<AntiSpoofSettings> {
  return api.get<AntiSpoofSettings>('/attendance/anti-spoof/settings');
}

export async function updateAntiSpoofSettings(
  data: AntiSpoofUpdate,
): Promise<AntiSpoofSettings> {
  return api.put<AntiSpoofSettings>('/attendance/anti-spoof/settings', data);
}

// ——— Liveness challenge (anti photo-spoof, wajib saat enroll FACE) ———

export async function createLivenessChallenge(): Promise<{
  challengeId: string;
  actions: LivenessAction[];
  expiresAt: string;
}> {
  return api.post('/attendance/biometric/liveness/challenge');
}

export async function verifyLiveness(data: {
  challengeId: string;
  events: Array<{ action: LivenessAction; at: number }>;
}): Promise<{ token: string; expiresAt: string; actions: string[] }> {
  return api.post('/attendance/biometric/liveness/verify', data);
}

// ——— Riwayat verifikasi liveness untuk monitoring HR (paritas Talenta:
// "tim HR dapat memantau riwayat absensi, proses verifikasi, serta potensi
// anomali melalui dashboard yang tersedia") ———

export type FaceSessionStatus = 'PENDING' | 'VERIFIED' | 'FAILED';

export type FaceSession = {
  id: string;
  employeeId: string;
  employee?: { fullName?: string; employeeId?: string } | null;
  provider: string;
  purpose: FacePurpose;
  status: FaceSessionStatus;
  live: boolean | null;
  liveScore: number | null;
  frameCount: number | null;
  failureReason: string | null;
  createdAt: string;
  verifiedAt: string | null;
  expiresAt: string;
};

export type FaceSessionListParams = {
  employeeId?: string;
  status?: FaceSessionStatus | 'ALL';
  limit?: number;
  cursor?: string;
};

export type FaceSessionListResult = {
  data: FaceSession[];
  nextCursor: string | null;
  hasMore: boolean;
};

export async function listFaceSessions(params?: FaceSessionListParams): Promise<FaceSessionListResult> {
  const search = new URLSearchParams();
  if (params?.employeeId) search.set('employeeId', params.employeeId);
  if (params?.status && params.status !== 'ALL') search.set('status', params.status);
  if (params?.limit != null) search.set('limit', String(params.limit));
  if (params?.cursor) search.set('cursor', params.cursor);
  const qs = search.toString();
  return api.get<FaceSessionListResult>(`/attendance/biometric/face/session/history${qs ? `?${qs}` : ''}`);
}

export type FacePurpose = 'ENROLL' | 'VERIFY' | 'CLOCK_IN' | 'CLOCK_OUT';

export async function getFacePipelineStatus(): Promise<{
  enabled: boolean;
  provider: string;
}> {
  return api.get('/attendance/biometric/face/pipeline/status');
}

export async function startFaceSession(purpose: FacePurpose): Promise<{
  sessionId: string;
  minFrames: number;
  maxFrames: number;
  provider: string;
  expiresAt: string;
}> {
  return api.post('/attendance/biometric/face/session/start', { purpose });
}

export async function completeFaceSession(data: {
  sessionId: string;
  frames: Array<{ data: string; at?: number }>;
}): Promise<{
  sessionId: string;
  live: boolean;
  score: number;
  livenessToken?: string;
  expiresAt?: string;
  serverEmbedding?: boolean;
  reason?: string;
}> {
  return api.post('/attendance/biometric/face/session/complete', data);
}
