import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { AuthGuard } from '@common/guards/auth.guard';
import { PermissionGuard } from '@common/guards/permission.guard';
import { Permissions } from '@common/decorators/permissions.decorator';
import { TenantId } from '@common/decorators/tenant.decorator';
import { PrismaService } from '@common/prisma/prisma.service';

// GAP Talenta Mobile: Company Directory — cari rekan kerja (nama/email/departemen),
// hanya field publik agar privasi terjaga.
@ApiTags('ESS - Directory')
@ApiBearerAuth()
@UseGuards(AuthGuard, PermissionGuard)
@Controller('ess/directory')
export class DirectoryEssController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  @Permissions('ess:directory:read')
  @ApiOperation({ summary: 'Search company directory (Talenta parity)' })
  @ApiQuery({ name: 'q', required: false })
  @ApiQuery({ name: 'limit', required: false })
  async search(@TenantId() tenantId: string, @Query('q') q?: string, @Query('limit') limit?: string) {
    const take = Math.min(Math.max(parseInt(limit || '20', 10) || 20, 1), 50);
    const keyword = (q || '').trim();
    const rows = await this.prisma.employee.findMany({
      where: {
        tenantId,
        status: 'ACTIVE' as any,
        ...(keyword
          ? {
              OR: [
                { fullName: { contains: keyword, mode: 'insensitive' as const } },
                { email: { contains: keyword, mode: 'insensitive' as const } },
                { employeeId: { contains: keyword, mode: 'insensitive' as const } },
              ],
            }
          : {}),
      },
      select: {
        id: true,
        employeeId: true,
        fullName: true,
        email: true,
        phone: true,
      },
      orderBy: { fullName: 'asc' },
      take,
    });
    // Employee hanya menyimpan fullName + employeeId; sintesis firstName/lastName
    // dan alias employeeNumber agar konsumen (mobile directory screen, web ESS
    // swap picker) mendapat field yang mereka harapkan.
    return rows.map((e) => {
      const parts = (e.fullName || '').trim().split(/\s+/);
      return {
        ...e,
        firstName: parts[0] ?? '',
        lastName: parts.slice(1).join(' '),
        employeeNumber: e.employeeId,
      };
    });
  }
}
