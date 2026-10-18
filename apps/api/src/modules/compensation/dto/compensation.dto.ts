import {
  IsBoolean,
  IsDateString,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

/** Sinkron dengan enum schema.prisma (bagian COMPENSATION MANAGEMENT). */
export const COMP_CYCLE_TYPES = ['ANNUAL', 'MID_YEAR', 'PROMOTION', 'AD_HOC'] as const;
export const COMP_CYCLE_STATUSES = [
  'DRAFT',
  'OPEN',
  'IN_REVIEW',
  'APPROVED',
  'APPLIED',
  'CLOSED',
  'CANCELLED',
] as const;
export const COMP_ADJUST_TYPES = ['MERIT', 'PROMOTION', 'MARKET_ADJUST', 'COLA'] as const;
export const COMP_ADJUST_STATUSES = ['PENDING', 'APPROVED', 'REJECTED', 'APPLIED', 'CANCELLED'] as const;

// Talenta parity: multi-dimensional org structure dimensions
export const COMP_ORG_DIMENSIONS = ['entityId', 'branchId', 'departmentId', 'positionId', 'jobLevel', 'employmentClass'] as const;

// Talenta parity: salary adjustment matrix types
export const COMP_MATRIX_TYPES = ['MERIT', 'PROMOTION', 'MARKET', 'COLA', 'PERFORMANCE'] as const;

// Talenta parity: bonus types
export const COMP_BONUS_TYPES = ['PERFORMANCE', 'SIGN_ON', 'RETENTION', 'REFERRAL', 'LONG_SERVICE', 'AD_HOC'] as const;
export const COMP_BONUS_STATUSES = ['PENDING', 'APPROVED', 'PAID', 'REJECTED', 'CANCELLED'] as const;

// Talenta parity: eligibility scopes
export const COMP_ELIGIBILITY_SCOPES = ['ALL', 'GRADE', 'JOB_FAMILY', 'DEPARTMENT', 'POSITION', 'INDIVIDUAL'] as const;

// Talenta parity: change log actions
export const COMP_CHANGE_ACTIONS = ['CREATE', 'UPDATE', 'DELETE', 'APPROVE', 'REJECT', 'SYNC', 'BONUS'] as const;

export class CreateSalaryStructureDto {
  @IsString()
  @MaxLength(100)
  jobFamily!: string;

  @IsString()
  @MaxLength(50)
  grade!: string;

  // Multi-dimensional organizational structure (Talenta parity)
  @IsOptional()
  @IsUUID()
  entityId?: string;

  @IsOptional()
  @IsUUID()
  branchId?: string;

  @IsOptional()
  @IsUUID()
  departmentId?: string;

  @IsOptional()
  @IsUUID()
  positionId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  jobLevel?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  employmentClass?: string;

  @IsNumber()
  @Min(0)
  minSalary!: number;

  @IsNumber()
  @Min(0)
  midSalary!: number;

  @IsNumber()
  @Min(0)
  maxSalary!: number;

  @IsOptional()
  @IsString()
  @MaxLength(3)
  currency?: string;

  @IsDateString()
  effectiveDate!: string;
}

export class UpdateSalaryStructureDto {
  @IsOptional() @IsNumber() @Min(0) minSalary?: number;
  @IsOptional() @IsNumber() @Min(0) midSalary?: number;
  @IsOptional() @IsNumber() @Min(0) maxSalary?: number;
  @IsOptional() @IsDateString() effectiveDate?: string;
  @IsOptional() @IsUUID() entityId?: string;
  @IsOptional() @IsUUID() branchId?: string;
  @IsOptional() @IsUUID() departmentId?: string;
  @IsOptional() @IsUUID() positionId?: string;
  @IsOptional() @IsString() @MaxLength(50) jobLevel?: string;
  @IsOptional() @IsString() @MaxLength(50) employmentClass?: string;
}

export class CreateReviewCycleDto {
  @IsString()
  @MaxLength(200)
  name!: string;

  @IsOptional()
  @IsIn(COMP_CYCLE_TYPES)
  type?: string;

  @IsDateString()
  effectiveDate!: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  totalBudget?: number;
}

export class CreateAdjustmentDto {
  @IsOptional()
  @IsUUID()
  reviewCycleId?: string;

  @IsString()
  employeeId!: string;

  @IsNumber()
  @Min(0)
  currentSalary!: number;

  @IsNumber()
  @Min(0)
  proposedSalary!: number;

  @IsOptional()
  @IsIn(COMP_ADJUST_TYPES)
  adjustmentType?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(5)
  performanceRating?: number; // Talenta performance-based comp

  @IsOptional()
  @IsString()
  reason?: string;

  @IsDateString()
  effectiveDate!: string;
}

export class BulkAdjustmentItemDto {
  @IsString()
  employeeId!: string;

  @IsNumber()
  @Min(0)
  currentSalary!: number;

  @IsNumber()
  @Min(0)
  proposedSalary!: number;

  @IsOptional()
  @IsIn(COMP_ADJUST_TYPES)
  adjustmentType?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(5)
  performanceRating?: number;

  @IsOptional()
  @IsString()
  reason?: string;
}

export class BulkAdjustmentDto {
  @IsOptional()
  @IsUUID()
  reviewCycleId?: string;

  @IsDateString()
  effectiveDate!: string;

  items!: BulkAdjustmentItemDto[];
}

export class SyncAdjustmentDto {
  @IsOptional()
  @IsString()
  description?: string;
}

// ============================================================
// Talenta parity: new DTOs for compensation extensions
// ============================================================

export class CreateAdjustmentMatrixDto {
  @IsString()
  @MaxLength(200)
  name!: string;

  @IsOptional()
  @IsIn(COMP_MATRIX_TYPES)
  matrixType?: string;

  @IsNumber()
  @Min(0)
  @Max(5)
  minRating!: number;

  @IsNumber()
  @Min(0)
  @Max(5)
  maxRating!: number;

  @IsNumber()
  @Min(0)
  adjustmentPct!: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsDateString()
  effectiveDate!: string;
}

export class UpdateAdjustmentMatrixDto {
  @IsOptional() @IsString() @MaxLength(200) name?: string;
  @IsOptional() @IsIn(COMP_MATRIX_TYPES) matrixType?: string;
  @IsOptional() @IsNumber() @Min(0) @Max(5) minRating?: number;
  @IsOptional() @IsNumber() @Min(0) @Max(5) maxRating?: number;
  @IsOptional() @IsNumber() @Min(0) adjustmentPct?: number;
  @IsOptional() @IsBoolean() isActive?: boolean;
  @IsOptional() @IsDateString() effectiveDate?: string;
}

export class CreateEligibilityCriteriaDto {
  @IsString()
  @MaxLength(200)
  name!: string;

  @IsOptional()
  @IsIn(COMP_ELIGIBILITY_SCOPES)
  scope?: string;

  @IsOptional()
  @IsUUID()
  gradeId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  jobFamily?: string;

  @IsOptional()
  @IsUUID()
  departmentId?: string;

  @IsOptional()
  @IsUUID()
  positionId?: string;

  @IsOptional()
  @IsUUID()
  employeeId?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  minServiceMonths?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsDateString()
  effectiveFrom!: string;

  @IsOptional()
  @IsDateString()
  effectiveTo?: string;
}

export class UpdateEligibilityCriteriaDto {
  @IsOptional() @IsString() @MaxLength(200) name?: string;
  @IsOptional() @IsIn(COMP_ELIGIBILITY_SCOPES) scope?: string;
  @IsOptional() @IsUUID() gradeId?: string;
  @IsOptional() @IsString() @MaxLength(100) jobFamily?: string;
  @IsOptional() @IsUUID() departmentId?: string;
  @IsOptional() @IsUUID() positionId?: string;
  @IsOptional() @IsUUID() employeeId?: string;
  @IsOptional() @IsNumber() @Min(0) minServiceMonths?: number;
  @IsOptional() @IsBoolean() isActive?: boolean;
  @IsOptional() @IsDateString() effectiveFrom?: string;
  @IsOptional() @IsDateString() effectiveTo?: string;
}

export class CreateBonusDto {
  @IsString()
  @IsUUID()
  employeeId!: string;

  @IsOptional()
  @IsUUID()
  reviewCycleId?: string;

  @IsOptional()
  @IsIn(COMP_BONUS_TYPES)
  bonusType?: string;

  @IsNumber()
  @Min(0)
  amount!: number;

  @IsOptional()
  @IsString()
  @MaxLength(3)
  currency?: string;

  @IsOptional()
  @IsDateString()
  payoutDate?: string;

  @IsOptional()
  @IsString()
  reason?: string;
}

export class UpdateBonusDto {
  @IsOptional() @IsIn(COMP_BONUS_STATUSES) status?: string;
  @IsOptional() @IsDateString() payoutDate?: string;
  @IsOptional() @IsDateString() paidAt?: string;
  @IsOptional() @IsString() reason?: string;
}

export class CompChangeLogQueryDto {
  @IsOptional() @IsUUID() employeeId?: string;
  @IsOptional() @IsIn(COMP_CHANGE_ACTIONS) action?: string;
  @IsOptional() @IsDateString() from?: string;
  @IsOptional() @IsDateString() to?: string;
  @IsOptional() @IsNumber() @Min(1) page?: number;
  @IsOptional() @IsNumber() @Min(1) @Max(100) limit?: number;
}
