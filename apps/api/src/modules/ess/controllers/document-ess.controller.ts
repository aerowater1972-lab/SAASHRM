import { Controller, Get, UseGuards, Query, Param } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { AuthGuard } from '@common/guards/auth.guard';
import { PermissionGuard } from '@common/guards/permission.guard';
import { Permissions } from '@common/decorators/permissions.decorator';
import { TenantId } from '@common/decorators/tenant.decorator';
import { CurrentUser } from '@common/decorators/current-user.decorator';
import { PrismaService } from '@common/prisma/prisma.service';

@ApiTags('ESS - Document (Dokumen)')
@ApiBearerAuth()
@UseGuards(AuthGuard, PermissionGuard)
@Controller('ess/documents')
export class DocumentEssController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  @Permissions('ess:document:read')
  @ApiOperation({ summary: 'My documents (dokumen saya)' })
  @ApiQuery({ name: 'categoryId', required: false })
  @ApiQuery({ name: 'status', required: false })
  getMyDocuments(
    @TenantId() tenantId: string,
    @CurrentUser('employeeId') employeeId: string,
    @Query('categoryId') categoryId?: string,
    @Query('status') status?: string,
  ) {
    return this.prisma.document.findMany({
      where: {
        tenantId,
        ...(categoryId ? { categoryId } : {}),
        ...(status ? { status: status as any } : {}),
        status: 'PUBLISHED',
        accessLevel: 'TENANT',
      },
      include: {
        category: { select: { id: true, name: true, icon: true, color: true } },
      },
      orderBy: { publishedAt: 'desc' },
    });
  }

  @Get(':id')
  @Permissions('ess:document:read')
  @ApiOperation({ summary: 'Document detail (detail dokumen)' })
  getDocument(
    @TenantId() tenantId: string,
    @Param('id') id: string,
  ) {
    return this.prisma.document.findFirst({
      where: { id, tenantId, status: 'PUBLISHED', accessLevel: 'TENANT' },
      include: {
        category: { select: { id: true, name: true, icon: true, color: true } },
        versions: { orderBy: { version: 'desc' }, take: 1 },
      },
    });
  }
}