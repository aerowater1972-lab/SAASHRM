import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsEnum, IsOptional, IsString, IsUUID } from 'class-validator';
import { ExpenseClaimStatus, ExpensePaymentChannel } from './create-expense-claim.dto';
import { PaginationQueryDto } from '@common/dto/pagination-query.dto';

export class ExpenseFilterDto extends PaginationQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  employeeId?: string;

  @ApiPropertyOptional({ description: 'Departemen pengeluar' })
  @IsOptional()
  @IsUUID()
  departmentId?: string;

  @ApiPropertyOptional({ description: 'Cabang/entity pengeluar' })
  @IsOptional()
  @IsUUID()
  entityId?: string;

  @ApiPropertyOptional({ description: 'Kebijakan plafon klaim' })
  @IsOptional()
  @IsString()
  policyId?: string;

  @ApiPropertyOptional({ enum: ExpensePaymentChannel, description: 'Channel pembayaran' })
  @IsOptional()
  @IsEnum(ExpensePaymentChannel)
  paymentChannel?: ExpensePaymentChannel;

  @ApiPropertyOptional({ enum: ExpenseClaimStatus })
  @IsOptional()
  @IsEnum(ExpenseClaimStatus)
  status?: ExpenseClaimStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  startDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  endDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;
}
