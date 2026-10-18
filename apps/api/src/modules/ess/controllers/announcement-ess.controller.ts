import { Controller, Get, UseGuards, Query } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { AuthGuard } from '@common/guards/auth.guard';
import { PermissionGuard } from '@common/guards/permission.guard';
import { Permissions } from '@common/decorators/permissions.decorator';
import { TenantId } from '@common/decorators/tenant.decorator';
import { CurrentUser } from '@common/decorators/current-user.decorator';
import { PrismaService } from '@common/prisma/prisma.service';

@ApiTags('ESS - Announcement (Pengumuman)')
@ApiBearerAuth()
@UseGuards(AuthGuard, PermissionGuard)
@Controller('ess/announcements')
export class AnnouncementEssController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  @Permissions('ess:announcement:read')
  @ApiOperation({ summary: 'Company announcements for me (pengumuman perusahaan)' })
  @ApiQuery({ name: 'type', required: false })
  @ApiQuery({ name: 'limit', required: false })
  getAnnouncements(
    @TenantId() tenantId: string,
    @CurrentUser('employeeId') employeeId: string,
    @Query('type') type?: string,
    @Query('limit') limit?: string,
  ) {
    const now = new Date();
    return this.prisma.announcement.findMany({
      where: {
        tenantId,
        status: 'PUBLISHED',
        ...(type ? { type: type as any } : {}),
        ...(type ? {} : {}),
        OR: [
          { targetAudience: 'ALL' as any },
          { targetIds: { has: employeeId } },
        ],
        publishAt: { lte: now },
        ...(type ? {} : {}),
        ...(type ? {} : {}),
        deletedAt: null,
      },
      orderBy: { publishAt: 'desc' },
      take: limit ? parseInt(limit, 10) : 20,
    });
  }
}