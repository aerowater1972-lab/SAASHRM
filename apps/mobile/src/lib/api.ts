import axios, { AxiosInstance, AxiosError, InternalAxiosRequestConfig } from 'axios';
import { AuthTokens, ApiError, ApiResponse, ExpenseClaim, ExpenseItem, Announcement, Loan, LoanInstallment, Document, Notification, Benefit, BenefitEnrollment, ShiftRosterEntry } from '@/types/api';
import * as SecureStore from 'expo-secure-store';
import { router } from 'expo-router';

const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL || 'http://localhost:3000/api/v1';

class ApiClient {
  private client: AxiosInstance;
  private refreshPromise: Promise<AuthTokens> | null = null;

  constructor() {
    this.client = axios.create({
      baseURL: API_BASE_URL,
      timeout: 30000,
      headers: {
        'Content-Type': 'application/json',
      },
    });

    this.setupInterceptors();
  }

  private setupInterceptors() {
    // Request interceptor - add auth token
    this.client.interceptors.request.use(
      async (config: InternalAxiosRequestConfig) => {
        const accessToken = await SecureStore.getItemAsync('access_token');
        if (accessToken && config.headers) {
          config.headers.Authorization = `Bearer ${accessToken}`;
        }
        const csrfToken = await SecureStore.getItemAsync('csrf_token');
        if (csrfToken && config.headers && ['post', 'put', 'patch', 'delete'].includes(config.method || '')) {
          config.headers['X-CSRF-Token'] = csrfToken;
        }
        return config;
      },
      (error) => Promise.reject(error)
    );

    // Response interceptor - handle token refresh
    this.client.interceptors.response.use(
      (response) => response,
      async (error: AxiosError<ApiError>) => {
        const originalRequest = error.config as InternalAxiosRequestConfig & { _retry?: boolean };

        if (error.response?.status === 401 && !originalRequest._retry) {
          originalRequest._retry = true;

          try {
            const tokens = await this.refreshTokens();
            if (originalRequest.headers) {
              originalRequest.headers.Authorization = `Bearer ${tokens.accessToken}`;
            }
            return this.client(originalRequest);
          } catch (refreshError) {
            await this.clearAuth();
            router.replace('/(auth)/login');
            return Promise.reject(refreshError);
          }
        }

        return Promise.reject(error);
      }
    );
  }

  private async refreshTokens(): Promise<AuthTokens> {
    if (this.refreshPromise) {
      return this.refreshPromise;
    }

    this.refreshPromise = (async () => {
      const refreshToken = await SecureStore.getItemAsync('refresh_token');
      if (!refreshToken) {
        throw new Error('No refresh token available');
      }

      const response = await axios.post<ApiResponse<AuthTokens>>(
        `${API_BASE_URL}/admin/auth/refresh`,
        { refreshToken },
        { headers: { 'Content-Type': 'application/json' } }
      );

      const tokens = ApiClient.unwrap<AuthTokens>(response.data);
      await this.storeTokens(tokens);
      return tokens;
    })();

    try {
      return await this.refreshPromise;
    } finally {
      this.refreshPromise = null;
    }
  }

  async storeTokens(tokens: AuthTokens) {
    await Promise.all([
      SecureStore.setItemAsync('access_token', tokens.accessToken),
      SecureStore.setItemAsync('refresh_token', tokens.refreshToken),
      SecureStore.setItemAsync('csrf_token', tokens.csrfToken),
    ]);
  }

  async clearAuth() {
    await Promise.all([
      SecureStore.deleteItemAsync('access_token'),
      SecureStore.deleteItemAsync('refresh_token'),
      SecureStore.deleteItemAsync('csrf_token'),
      SecureStore.deleteItemAsync('user_data'),
      SecureStore.deleteItemAsync('tenant_id'),
    ]);
  }

  /**
   * API Flexy mengembalikan response MENTAH (tanpa envelope) â€” envelope
   * { success, data } hanya dipakai sebagian kecil endpoint. Unwrap secara
   * defensif: envelope -> data, selain itu body apa adanya (termasuk list
   * { data, meta } yang memang harus utuh agar bisa di-destructure pemanggil).
   */
  private static unwrap<T>(body: any): T {
    if (body && typeof body === 'object' && !Array.isArray(body) && 'success' in body && 'data' in body) {
      return body.data as T;
    }
    return body as T;
  }

  async get<T>(url: string, params?: Record<string, any>) {
    const response = await this.client.get<ApiResponse<T>>(url, { params });
    return ApiClient.unwrap<T>(response.data);
  }

  async post<T>(url: string, data?: any) {
    const response = await this.client.post<ApiResponse<T>>(url, data);
    return ApiClient.unwrap<T>(response.data);
  }

  async put<T>(url: string, data?: any) {
    const response = await this.client.put<ApiResponse<T>>(url, data);
    return ApiClient.unwrap<T>(response.data);
  }

  async patch<T>(url: string, data?: any) {
    const response = await this.client.patch<ApiResponse<T>>(url, data);
    return ApiClient.unwrap<T>(response.data);
  }

  async delete<T>(url: string) {
    const response = await this.client.delete<ApiResponse<T>>(url);
    return ApiClient.unwrap<T>(response.data);
  }

  // File upload
  async uploadFile<T>(url: string, file: { uri: string; name: string; type: string }, onProgress?: (progress: number) => void) {
    const formData = new FormData();
    formData.append('file', file as any);

    const response = await this.client.post<ApiResponse<T>>(url, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      onUploadProgress: (progressEvent) => {
        if (onProgress && progressEvent.total) {
          onProgress(Math.round((progressEvent.loaded * 100) / progressEvent.total));
        }
      },
    });
    return response.data.data;
  }

  // Download file
  async downloadFile(url: string, onProgress?: (progress: number) => void) {
    const response = await this.client.get(url, {
      responseType: 'blob',
      onDownloadProgress: (progressEvent) => {
        if (onProgress && progressEvent.total) {
          onProgress(Math.round((progressEvent.loaded * 100) / progressEvent.total));
        }
      },
    });
    return response.data;
  }
}

export const api = new ApiClient();

// Auth API
export const authApi = {
  getEssDashboard: () => api.get<any>('/ess/dashboard'),
  searchDirectory: (params?: { q?: string; limit?: number }) =>
    api.get<any[]>('/ess/directory', { params }),
  login: (data: { email: string; password: string; tenantId?: string }) =>
    api.post<AuthTokens & { user: any; permissions: string[] }>('/admin/auth/login', data),

  register: (data: { email: string; password: string; fullName: string; tenantId: string }) =>
    api.post<AuthTokens & { user: any; permissions: string[] }>('/admin/auth/register', data),

  logout: (refreshToken?: string) =>
    api.post('/admin/auth/logout', { refreshToken }),

  refresh: (refreshToken: string) =>
    api.post<AuthTokens>('/admin/auth/refresh', { refreshToken }),

  me: () =>
    api.get<{ user: any; permissions: string[] }>('/admin/auth/me'),

  changePassword: (data: { currentPassword: string; newPassword: string }) =>
    api.post('/admin/auth/change-password', data),

  // SSO
  ssoLogin: (tenantId: string) =>
    api.get<{ url: string }>(`/admin/auth/sso/${tenantId}/login`),

  ssoStatus: (tenantId: string) =>
    api.get<{ enabled: boolean }>(`/admin/auth/sso/${tenantId}/status`),
};

// Attendance API
export const attendanceApi = {
  getTeamCalendar: (params?: { startDate?: string; endDate?: string }) =>
    api.get<any[]>('/ess/team-calendar', { params }),
  checkIn: (data: {
    latitude: number;
    longitude: number;
    accuracy?: number;
    address?: string;
    photo?: string;
    method: 'FACE' | 'GPS' | 'MANUAL';
    shiftId?: string;
    embedding?: number[];
    livenessToken?: string;
  }) => api.post<{ record: any }>('/attendance/clock-in', data),

  checkOut: (data: {
    latitude: number;
    longitude: number;
    accuracy?: number;
    address?: string;
    photo?: string;
    method: 'FACE' | 'GPS' | 'MANUAL';
    embedding?: number[];
    livenessToken?: string;
  }) => api.post<{ record: any }>('/attendance/clock-out', data),

  getTodayRecord: () =>
    api.get<{ record: any }>('/attendance/today'),

  getRecords: (params?: { startDate?: string; endDate?: string; page?: number; limit?: number }) =>
    api.get<{ data: any[]; meta: any }>('/attendance/records', params),

  getCorrections: (params?: { page?: number; limit?: number }) =>
    api.get<{ data: any[]; meta: any }>('/ess/attendance/corrections', params),

  createCorrection: (recordId: string, data: {
    clockIn?: string;
    clockOut?: string;
    reason: string;
    notes?: string;
  }) => api.put(`/ess/attendance/correction/${recordId}`, data),

  // Shifts
  getShifts: () =>
    api.get<any[]>('/attendance/shifts'),

  getRosters: (params?: { startDate?: string; endDate?: string }) =>
    api.get<any[]>('/attendance/rosters', params),

  getMyRoster: (params?: { startDate?: string; endDate?: string }) =>
    api.get<any[]>('/attendance/rosters/my', params),

  // Leave
  getLeaveTypes: () =>
    api.get<any[]>('/attendance/leave-types'),

  getLeaveBalances: (year?: number) =>
    api.get<any[]>('/attendance/balances', { year }),

  getLeaveRequests: (params?: { status?: string; page?: number; limit?: number }) =>
    api.get<{ data: any[]; meta: any }>('/attendance/leave-requests', params),

  getLeaveRequest: (id: string) =>
    api.get<any>(`/attendance/leave-requests/${id}`),

  createLeaveRequest: (data: {
    leaveTypeId: string;
    startDate: string;
    endDate: string;
    reason: string;
    documentUrl?: string;
    eventRef?: string;
  }) => api.post('/attendance/leave-requests', data),

  // Cancel memakai PUT /leave-requests/:id (bukan POST .../cancel yang tidak ada).
  cancelLeaveRequest: (id: string) =>
    api.put(`/attendance/leave-requests/${id}`, {}),

  // P0-b: upload lampiran pendukung -> { documentUrl, fileName, mimeType, size }
  uploadLeaveDocument: (file: { uri: string; name: string; type: string }) =>
    api.uploadFile<{ documentUrl: string; fileName: string; mimeType: string; size: number }>(
      '/attendance/leave-requests/document',
      file,
    ),

  approveLeaveRequest: (id: string, notes?: string) =>
    api.put(`/attendance/leave-requests/${id}/approve${notes ? `?notes=${encodeURIComponent(notes)}` : ''}`, {}),

  rejectLeaveRequest: (id: string, reason: string) =>
    api.put(`/attendance/leave-requests/${id}/reject?reason=${encodeURIComponent(reason)}`, {}),

  getPendingLeaveApprovals: () =>
    api.get<any[]>('/attendance/leave-requests/pending-approval'),

  // Overtime (backend: /attendance/overtime/requests)
  getOvertimeRequests: (params?: { status?: string; page?: number; limit?: number }) =>
    api.get<{ data: any[]; meta: any }>('/attendance/overtime/requests', params),

  createOvertimeRequest: (data: {
    date: string;
    startTime: string;
    endTime: string;
    reason: string;
  }) => api.post('/attendance/overtime/requests', data),

  approveOvertimeRequest: (id: string, notes?: string) =>
    api.post(`/attendance/overtime/requests/${id}/approve`, { notes }),

  rejectOvertimeRequest: (id: string, reason: string) =>
    api.post(`/attendance/overtime/requests/${id}/reject`, { reason }),

  // Biometric
  enrollFace: (data: { embedding: number[]; quality: number; livenessToken?: string }) =>
    api.post('/attendance/biometric/enroll', data),

  verifyFace: (data: { embedding: number[]; livenessToken?: string }) =>
    api.post('/attendance/biometric/verify', data),

  getBiometricStatus: () =>
    api.get<{ enrolled: boolean; enrolledAt?: string }>('/attendance/biometric/status'),

  // Liveness challenge (anti photo-spoof) â€” wajib sebelum verify/clock-in FACE.
  createLivenessChallenge: () =>
    api.post<{ challengeId: string; actions: ('BLINK' | 'TURN_HEAD')[]; expiresAt: string }>(
      '/attendance/biometric/liveness/challenge',
    ),

  verifyLiveness: (data: {
    challengeId: string;
    events: Array<{ action: 'BLINK' | 'TURN_HEAD'; at: number }>;
  }) =>
    api.post<{ token: string; expiresAt: string; actions: string[] }>(
      '/attendance/biometric/liveness/verify',
      data,
    ),
};

// Employee API
export const employeeApi = {
  getProfile: () =>
    api.get<any>('/employees/me'),

  updateProfile: (data: Partial<any>) =>
    api.patch('/employees/me', data),

  uploadAvatar: (file: { uri: string; name: string; type: string }) =>
    api.uploadFile('/employees/me/avatar', file),

  getColleagues: (params?: { departmentId?: string; organizationId?: string; search?: string; page?: number; limit?: number }) =>
    api.get<{ data: any[]; meta: any }>('/employees', params),

  getEmployee: (id: string) =>
    api.get<any>(`/employees/${id}`),

  // Documents
  getDocuments: (params?: { categoryId?: string; page?: number; limit?: number }) =>
    api.get<{ data: any[]; meta: any }>('/employees/me/documents', params),

  uploadDocument: (data: {
    categoryId: string;
    title: string;
    description?: string;
    file: { uri: string; name: string; type: string };
  }) => api.uploadFile('/employees/me/documents', data.file),

  // Payroll
  getPayslips: (params?: { year?: number; page?: number; limit?: number }) =>
    api.get<{ data: any[]; meta: any }>('/employees/me/payslips', params),

  downloadPayslip: (id: string) =>
    api.downloadFile(`/employees/me/payslips/${id}/download`),

  // Leave balances
  getMyLeaveBalances: (year?: number) =>
    api.get<any[]>('/employees/me/leave-balances', { year }),
};

// Admin API (for admin users)
export const adminApi = {
  // Users
  getUsers: (params?: { page?: number; limit?: number; search?: string; status?: string }) =>
    api.get<{ data: any[]; meta: any }>('/admin/users', params),

  createUser: (data: { email: string; password: string; fullName: string; tenantId: string }) =>
    api.post('/admin/users', data),

  updateUser: (id: string, data: Partial<any>) =>
    api.patch(`/admin/users/${id}`, data),

  deleteUser: (id: string) =>
    api.delete(`/admin/users/${id}`),

  assignRole: (userId: string, roleId: string, scope?: string) =>
    api.post(`/admin/users/${userId}/roles`, { roleId, scope }),

  // Roles & Permissions
  getRoles: () =>
    api.get<any[]>('/admin/roles'),

  createRole: (data: { name: string; description?: string; tenantId: string }) =>
    api.post('/admin/roles', data),

  getPermissions: () =>
    api.get<any[]>('/admin/permissions'),

  // Tenants
  getTenants: () =>
    api.get<any[]>('/admin/tenants'),

  createTenant: (data: { name: string; domain: string; package: string }) =>
    api.post('/admin/tenants', data),

  // SSO
  getSsoConnection: (tenantId: string) =>
    api.get<any>(`/admin/auth/admin/sso/${tenantId}`),

  createSsoConnection: (tenantId: string, data: any) =>
    api.post(`/admin/auth/admin/sso/${tenantId}`, data),

  updateSsoConnection: (tenantId: string, data: any) =>
    api.patch(`/admin/auth/admin/sso/${tenantId}`, data),

  deleteSsoConnection: (tenantId: string) =>
    api.delete(`/admin/auth/admin/sso/${tenantId}`),

  // Payroll
  getPayrollPeriods: () =>
    api.get<any[]>('/admin/payroll/periods'),

  createPayrollPeriod: (data: any) =>
    api.post('/admin/payroll/periods', data),

  getPayrollRuns: (periodId: string, params?: { page?: number; limit?: number }) =>
    api.get<{ data: any[]; meta: any }>(`/admin/payroll/periods/${periodId}/runs`, params),

  calculatePayrollRun: (periodId: string, employeeId: string) =>
    api.post(`/admin/payroll/periods/${periodId}/runs/${employeeId}/calculate`),

  approvePayrollRun: (periodId: string, employeeId: string) =>
    api.post(`/admin/payroll/periods/${periodId}/runs/${employeeId}/approve`),

  generatePayslips: (periodId: string) =>
    api.post(`/admin/payroll/periods/${periodId}/generate-payslips`),

  // BPJS
  getBpjsConfig: (type: 'KESEHATAN' | 'KETENAGAKERJAAN') =>
    api.get<any>(`/admin/payroll/bpjs-config/${type}`),

  updateBpjsConfig: (type: 'KESEHATAN' | 'KETENAGAKERJAAN', data: any) =>
    api.patch(`/admin/payroll/bpjs-config/${type}`, data),

  // Tax
  getTaxConfig: (year: number) =>
    api.get<any>(`/admin/payroll/tax-config/${year}`),

  updateTaxConfig: (year: number, data: any) =>
    api.patch(`/admin/payroll/tax-config/${year}`, data),

  // Announcements
  getAnnouncements: (params?: { page?: number; limit?: number }) =>
    api.get<{ data: any[]; meta: any }>('/admin/announcements', params),

  createAnnouncement: (data: any) =>
    api.post('/admin/announcements', data),

  // Notifications
  sendNotification: (data: { userIds: string[]; title: string; message: string; type: string }) =>
    api.post('/admin/notifications/send', data),
};

// Forum API â€” IC-06 (mobile feed + thread view)
export interface ForumThread {
  id: string;
  title: string;
  content: string;
  type: 'ANNOUNCEMENT' | 'DISCUSSION' | 'POLL' | 'EVENT';
  isPinned?: boolean;
  isLocked?: boolean;
  createdAt: string;
  author?: { id: string; fullName: string; email?: string };
  department?: { id: string; name: string };
  pollOptions?: Array<{ text: string; votes: number }>;
  reactions?: Array<{ user?: { id: string; fullName: string }; reactionType: string }>;
  comments?: ForumComment[];
  _count?: { comments?: number; reactions?: number };
}

export interface ForumComment {
  id: string;
  content: string;
  createdAt: string;
  author?: { id: string; fullName: string };
  replies?: ForumComment[];
}

export const forumApi = {
  getThreads: (params?: { type?: string; q?: string; page?: number; limit?: number }) =>
    api.get<{ items: ForumThread[]; total: number; page: number; totalPages: number }>(
      '/forum/threads',
      (params ?? {}) as Record<string, any>,
    ),

  getThread: (id: string) => api.get<ForumThread>(`/forum/threads/${id}`),

  createThread: (data: { title: string; content: string; type?: string; pollOptions?: string[] }) =>
    api.post<ForumThread>('/forum/threads', data),

  addComment: (threadId: string, data: { content: string; parentCommentId?: string }) =>
    api.post<ForumComment>(`/forum/threads/${threadId}/comments`, data),

  reactThread: (id: string, reactionType: string) =>
    api.post(`/forum/threads/${id}/reactions`, { reactionType }),

  votePoll: (id: string, optionIndex: number) =>
    api.post(`/forum/threads/${id}/vote`, { optionIndex }),

  reportThread: (id: string, reason: string) =>
    api.post(`/forum/threads/${id}/report`, { reason }),
};

// Live Tracking API â€” GPS ping untuk karyawan lapangan
export interface LiveFieldWorker {
  id: string;
  fullName: string;
  employeeId: string;
  profilePicture?: string | null;
  lastPing?: { lat: number; lng: number; recordedAt: string; accuracyMeters?: number | null };
}

export const liveTrackingApi = {
  /** Kirim satu ping lokasi (hanya untuk karyawan ber-flag field worker & aktif). */
  recordPing: (data: { lat: number; lng: number; accuracyMeters?: number; recordedAt?: string }) =>
    api.post('/attendance/live-tracking/ping', data),

  getSettings: () => api.get<any>('/attendance/live-tracking/settings'),

  getMyPings: (params?: { startDate?: string; endDate?: string; limit?: number }) =>
    api.get<{ data: any[]; total: number }>('/attendance/live-tracking/pings', {
      ...(params ?? {}),
      // employeeId diambil server-side dari token (CurrentUser) bila didukung;
      // bila endpoint mewajibkan employeeId, isi dari profil user.
    } as Record<string, any>),
};

// Expense Claim API â€” ESS claim lifecycle (create â†’ submit â†’ approve/reject â†’ pay)
export interface ExpenseClaimListParams {
  status?: string;
  page?: number;
  limit?: number;
  q?: string;
}

export const expenseApi = {
  getExpenseClaims: (params?: ExpenseClaimListParams) =>
    api.get<ExpenseClaim[]>('/expense/claims', params as Record<string, any>),

  getExpenseClaim: (id: string) => api.get<ExpenseClaim>(`/expense/claims/${id}`),

  createExpenseClaim: (data: {
    title: string;
    description?: string;
    departmentId?: string;
    entityId?: string;
    policyId?: string;
    paymentMethod?: string;
    paymentReference?: string;
    transferToBank?: string;
    depositorName?: string;
    transferDate?: string;
    paymentChannel?: string;
    notes?: string;
    items?: Array<{
      category: string;
      description?: string;
      amount: number;
      date?: string;
      receiptUrl?: string;
    }>;
  }) => api.post<ExpenseClaim>('/expense/claims', data),

  submitExpenseClaim: (id: string) => api.post<ExpenseClaim>(`/expense/claims/${id}/submit`),

  approveExpenseClaim: (id: string, notes?: string) =>
    api.put<ExpenseClaim>(
      `/expense/claims/${id}/approve${notes ? `?notes=${encodeURIComponent(notes)}` : ''}`,
      {},
    ),

  rejectExpenseClaim: (id: string, reason: string) =>
    api.put<ExpenseClaim>(
      `/expense/claims/${id}/reject?reason=${encodeURIComponent(reason)}`,
      {},
    ),

  payExpenseClaim: (id: string, paymentData?: {
    paymentMethod?: string;
    paymentReference?: string;
    transferToBank?: string;
    depositorName?: string;
    transferDate?: string;
  }) => api.post<ExpenseClaim>(`/expense/claims/${id}/pay`, paymentData),

  getExpenseClaimItems: (id: string) => api.get<ExpenseItem[]>(`/expense/claims/${id}/items`),

  addExpenseClaimItem: (id: string, data: {
    category: string;
    description?: string;
    amount: number;
    date?: string;
    receiptUrl?: string;
  }) => api.post<ExpenseItem>(`/expense/claims/${id}/items`, data),
};
// ============================================================================
// ESS Additional API Clients (gap closure vs Talenta ESS)
// ============================================================================

// Announcement API — Pengumuman perusahaan
export const announcementApi = {
  getAnnouncements: (params?: { type?: string; limit?: number }) =>
    api.get<Announcement[]>('/ess/announcements', { params }),
};

// Loan API — Pinjaman karyawan
export const loanApi = {
  getMyLoans: () => api.get<Loan[]>('/ess/loans'),
  getLoanInstallments: (loanId: string) =>
    api.get<LoanInstallment[]>(`/ess/loans/${loanId}/installments`),
};

// Document API — Dokumen perusahaan
export const documentApi = {
  getMyDocuments: (params?: { categoryId?: string; status?: string }) =>
    api.get<Document[]>('/ess/documents', { params }),
  getDocument: (id: string) => api.get<Document>(`/ess/documents/${id}`),
};

// Notification API — Notifikasi
export const notificationApi = {
  getNotifications: (params?: { includeArchived?: boolean }) =>
    api.get<Notification[]>('/ess/notifications', { params }),
  getUnreadCount: () => api.get<{ count: number }>('/ess/notifications/unread-count'),
  markRead: (id: string) => api.post(`/ess/notifications/${id}/read`),
  markAllRead: () => api.post('/ess/notifications/read-all'),
};

// Benefit API — Manfaat karyawan
export const benefitApi = {
  getBenefits: (params?: { type?: string; isActive?: boolean }) =>
    api.get<Benefit[]>('/benefits', { params }),
  getMyBenefits: () => api.get<BenefitEnrollment[]>('/benefits/enrollments'),
  enrollBenefit: (data: { benefitId: string }) =>
    api.post<BenefitEnrollment>('/benefits/enroll', data),
  cancelEnrollment: (id: string) =>
    api.post(`/benefits/enrollments/${id}/cancel`),
};

// ============================================================================
// Helpdesk API — Ticketing, knowledge base, admin queue (gap closure vs Talenta HR Helpdesk)
// ============================================================================

export interface HelpdeskTicket {
  id: string;
  ticketNumber: string;
  title: string;
  description: string;
  category: string;
  priority: string;
  status: string;
  assignee?: { id: string; fullName: string } | null;
  employee?: { id: string; fullName: string; email: string } | null;
  createdAt: string;
  updatedAt: string;
}

export interface HelpdeskComment {
  id: string;
  content: string;
  attachmentUrl?: string | null;
  isInternal: boolean;
  author: { fullName: string } | null;
  createdAt: string;
}

export interface KbArticle {
  id: string;
  title: string;
  content: string;
  category: string;
  tags: string[];
  helpfulCount: number;
  unhelpfulCount: number;
  viewCount: number;
  createdAt: string;
}

// Helpdesk Kategori & prioritas (sent to API)
export const helpdeskCategory = {
  PAYROLL: 'PAYROLL',
  LEAVE: 'LEAVE',
  DOCUMENT: 'DOCUMENT',
  POLICY: 'POLICY',
  BENEFIT: 'BENEFIT',
  OTHER: 'OTHER',
} as const;

export type HelpdeskCategory = (typeof helpdeskCategory)[keyof typeof helpdeskCategory];

export const helpdeskPriority = {
  LOW: 'LOW',
  NORMAL: 'NORMAL',
  HIGH: 'HIGH',
  URGENT: 'URGENT',
} as const;

export type HelpdeskPriority = (typeof helpdeskPriority)[keyof typeof helpdeskPriority];

export const helpdeskStatus = {
  OPEN: 'OPEN',
  IN_PROGRESS: 'IN_PROGRESS',
  RESOLVED: 'RESOLVED',
  CLOSED: 'CLOSED',
} as const;

export type HelpdeskStatus = (typeof helpdeskStatus)[keyof typeof helpdeskStatus];

// Helpdesk API Client — employee endpoints
export const helpdeskApi = {
  // Employee: daftar ticket milik saya
  getMyTickets: (params?: { status?: string; page?: number; limit?: number }) =>
    api.get<HelpdeskTicket[]>('/ess/helpdesk/my-tickets', { params }),

  // Employee: detail satu ticket + komentar
  getTicket: (id: string) =>
    api.get<HelpdeskTicket & { comments: HelpdeskComment[] }>(`/ess/helpdesk/tickets/${id}`),

  // Employee: buat ticket baru
  createTicket: (data: {
    category: HelpdeskCategory;
    title: string;
    description: string;
    priority?: HelpdeskPriority;
  }) => api.post<HelpdeskTicket>('/ess/helpdesk/tickets', data),

  // Employee: tambah komentar
  addComment: (ticketId: string, data: { content: string; attachmentUrl?: string; isInternal?: boolean }) =>
    api.post<HelpdeskComment>(`/ess/helpdesk/tickets/${ticketId}/comments`, data),

  // Admin: daftar semua ticket (admin queue)
  listAllTickets: (params?: { page?: number; limit?: number; status?: string; assignee?: string }) =>
    api.get<{ data: HelpdeskTicket[]; meta: { total: number; page: number; limit: number } }>(
      '/ess/helpdesk/all-tickets',
      { params }
    ),

  // Admin: daftar ticket dengan filter kategori
  listTicketsByCategory: (category: string, params?: { page?: number; limit?: number }) =>
    api.get<{ data: HelpdeskTicket[]; meta: { total: number; page: number; limit: number } }>(
      '/ess/helpdesk/tickets',
      { params: { ...params, category } }
    ),

  // Admin: daftar artikel knowledge base
  listKnowledgeBaseArticles: (params?: { category?: string; page?: number; limit?: number }) =>
    api.get<{ data: KbArticle[]; meta: { total: number; page: number; limit: number } }>(
      '/ess/helpdesk/kb/articles',
      { params }
    ),

  // Employee: cari artikel knowledge base
  searchKnowledgeBase: (q: string, params?: { limit?: number }) =>
    api.get<KbArticle[]>('/ess/helpdesk/kb/search', { params: { ...params, q } }),

  // Employee: ambil 1 artikel KB
  getKnowledgeBaseArticle: (id: string) => api.get<KbArticle>(`/ess/helpdesk/kb/articles/${id}`),

  // Employee: vote artikel KB
  rateKnowledgeBaseArticle: (id: string, helpful: boolean) =>
    api.post(`/ess/helpdesk/kb/articles/${id}/rate`, { helpful }),

  // Admin: buat artikel KB
  createKnowledgeBaseArticle: (data: {
    category?: HelpdeskCategory;
    title: string;
    content: string;
    tags?: string[];
  }) => api.post<KbArticle>('/ess/helpdesk/kb/articles', data),

  // Admin: ubah artikel KB
  updateKnowledgeBaseArticle: (id: string, data: {
    category?: HelpdeskCategory;
    title?: string;
    content?: string;
    tags?: string[];
  }) => api.patch<KbArticle>(`/ess/helpdesk/kb/articles/${id}`, data),

  // Admin: hapus artikel KB
  deleteKnowledgeBaseArticle: (id: string) =>
    api.post(`/ess/helpdesk/kb/articles/${id}/delete`),

  // Admin: bulk assign ticket ke assignee
  bulkAssignTickets: (data: { ids: string[]; assignedToId: string }) =>
    api.post<{ updated: number; failed: number }>('/ess/helpdesk/bulk-assign', data),

  // Admin: bulk update status ticket
  bulkUpdateTicketStatus: (data: { ids: string[]; status: string }) =>
    api.post<{ updated: number; failed: number }>('/ess/helpdesk/bulk-update-status', data),

  // Admin: statistik helpdesk
  getStats: () =>
    api.get<{
      totalOpen: number;
      totalInProgress: number;
      totalResolved: number;
      totalClosed: number;
      byCategory: Array<{ category: string; count: number }>;
      slaCompliance: { respondedOnTime: number; resolvedOnTime: number; total: number };
    }>('/ess/helpdesk/stats'),

  // Admin: jalankan auto-escalate
  escalateOverdue: () => api.post<{ escalated: number }>('/ess/helpdesk/escalate-overdue'),
};
