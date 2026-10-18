import { Controller, Get, Param, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { AuthGuard } from '@common/guards/auth.guard';
import { PermissionGuard } from '@common/guards/permission.guard';
import { Permissions } from '@common/decorators/permissions.decorator';
import { TenantId } from '@common/decorators/tenant.decorator';
import { CurrentUser } from '@common/decorators/current-user.decorator';
import { PrismaService } from '@common/prisma/prisma.service';

@ApiTags('ESS - Loan (Pinjaman)')
@ApiBearerAuth()
@UseGuards(AuthGuard, PermissionGuard)
@Controller('ess/loans')
export class LoanEssController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  @Permissions('ess:loan:read')
  @ApiOperation({ summary: 'My loans (pinjaman saya)' })
  getMyLoans(
    @TenantId() tenantId: string,
    @CurrentUser('employeeId') employeeId: string,
  ) {
    return this.prisma.loan.findMany({
      where: { tenantId, employeeId },
      include: {
        installments: {
          orderBy: { periodName: 'asc' },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  @Get(':id/installments')
  @Permissions('ess:loan:read')
  @ApiOperation({ summary: 'Loan installments (angsuran pinjaman)' })
  getInstallments(
    @TenantId() tenantId: string,
    @Param('id') loanId: string,
    @CurrentUser('employeeId') employeeId: string,
  ) {
    return this.prisma.loanInstallment.findMany({
      where: { loanId, loan: { tenantId, employeeId } },
      orderBy: { periodName: 'asc' },
    });
  }
}