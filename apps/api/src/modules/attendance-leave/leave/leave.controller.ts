import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { AuthzGuard } from '@common/guards/authz.guard';
import { RequirePermission } from '@common/decorators/require-permission.decorator';
import { CurrentUser, AuthenticatedUser } from '@common/decorators/current-user.decorator';
import { LeaveService } from './leave.service';
import { CreateLeaveRequestDto, CompleteLeaveRequestDto } from './dto/leave.dto';

@ApiTags('leave')
@Controller('leave-requests')
@UseGuards(AuthzGuard)
export class LeaveController {
  constructor(private readonly leaveService: LeaveService) {}

  @Post()
  @RequirePermission({ module: 'leave', action: 'create' })
  @ApiOperation({ summary: 'Mengajukan cuti/izin - hourly leave (1-8 jam) atau full/half-day (4 jam)' })
  async create(
    @Body() dto: CreateLeaveRequestDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.leaveService.createRequest(user.tenantId, user.userId, dto);
  }

  @Post(':id/approve')
  @RequirePermission({ module: 'leave', action: 'approve' })
  @ApiOperation({ summary: 'Approve leave request - mobile-ready (redirect not needed)' })
  async approve(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.leaveService.approve(id, user.userId, user.tenantId);
  }

  @Get('balance/:leaveTypeId')
  @RequirePermission({ module: 'leave', action: 'read' })
  async getBalance(
    @Param('leaveTypeId') leaveTypeId: string,
    @Query('year') year: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.leaveService.getBalance(user.userId, leaveTypeId, parseInt(year, 10) || new Date().getFullYear());
  }
}
