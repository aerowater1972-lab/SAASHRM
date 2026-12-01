export interface ImportEmployeeCsvDto {
  tenantId: string;
  csvContent: string; // base64 encoded CSV
  defaultDepartment?: string;
  defaultPosition?: string;
  strict?: boolean; // If true, all-or-nothing (stop on first error)
}

export interface ImportResult {
  success: number;
  skipped: number;
  errors: string[];
  importedEmployees: Array<{
    employeeId: string;
    fullName: string;
    email: string;
    status: string;
  }>;
}

export interface InviteUserDto {
  tenantId: string;
  email: string;
  role: string;
  invitedBy: string;
}

export interface SetupShiftDto {
  tenantId: string;
  shiftName: string;
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  days: string[]; // ['monday', 'tuesday', ...]
  isDefault?: boolean;
}

export interface OnboardingStatus {
  tenantId: string;
  step: 'pending' | 'verified' | 'setup' | 'completed';
  completedSteps: string[];
  remainingSteps: string[];
  trialDaysRemaining: number;
  employeeCount: number;
  shiftConfigured: boolean;
  usersInvited: number;
}