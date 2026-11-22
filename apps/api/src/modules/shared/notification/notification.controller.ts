import { Controller, Get, Post, Param, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { AuthGuard } from '@common/guards/auth.guard';
import { PermissionGuard } from '@common/guards/permission.guard';
import { Permissions } from '@common/decorators/permissions.decorator';
import { TenantId } from '@common/decorators/tenant.decorator';
import { CurrentUser } from '@common/decorators/current-user.decorator';
import { PrismaService } from '@common/prisma/prisma.service';

@ApiTags('Notifications')
@UseGuards(AuthGuard, PermissionGuard)
@Controller('api/notifications')
export class NotificationController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  @Permissions('notification:read')
  @ApiOperation({ summary: 'Get my notifications' })
  async findAll(
    @CurrentUser('sub') userId: string,
    @TenantId() tenantId: string,
    @Query('includeRead') includeRead?: string,
  ) {
    return this.prisma.notification.findMany({
      where: {
        tenantId,
        userId,
        ...(includeRead === 'true' ? {} : { readAt: null }),
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }

  @Get('unread-count')
  @Permissions('notification:read')
  @ApiOperation({ summary: 'Get unread notification count' })
  async unreadCount(
    @CurrentUser('sub') userId: string,
    @TenantId() tenantId: string,
  ) {
    const count = await this.prisma.notification.count({
      where: { tenantId, userId, readAt: null },
    });
    return { count };
  }

  @Post(':id/read')
  @Permissions('notification:update')
  @ApiOperation({ summary: 'Mark notification as read' })
  async markRead(
    @Param('id') id: string,
    @CurrentUser('sub') userId: string,
    @TenantId() tenantId: string,
  ) {
    return this.prisma.notification.updateMany({
      where: { id, userId, tenantId },
      data: { readAt: new Date() },
    });
  }

  @Post('read-all')
  @Permissions('notification:update')
  @ApiOperation({ summary: 'Mark all notifications as read' })
  async markAllRead(
    @CurrentUser('sub') userId: string,
    @TenantId() tenantId: string,
  ) {
    return this.prisma.notification.updateMany({
      where: { userId, tenantId, readAt: null },
      data: { readAt: new Date() },
    });
  }
}