import { Controller, Get, Post, Query, UseGuards, Body, Param, BadRequestException } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { AuthGuard } from '@common/guards/auth.guard';
import { PermissionGuard } from '@common/guards/permission.guard';
import { Permissions } from '@common/decorators/permissions.decorator';
import { TenantId } from '@common/decorators/tenant.decorator';
import { CurrentUser } from '@common/decorators/current-user.decorator';
import { ShiftService } from '@modules/attendance/services/shift.service';
import { ShiftSwapDto } from '@modules/attendance/dto/shift-swap.dto';
import { PrismaService } from '@common/prisma/prisma.service';

@ApiTags('ESS - Shift Schedule (Jadwal Shift)')
@ApiBearerAuth()
@UseGuards(AuthGuard, PermissionGuard)
@Controller('ess/shift-schedule')
export class ShiftEssController {
  constructor(
    private readonly shiftService: ShiftService,
    private readonly prisma: PrismaService,
  ) {}

  @Get('my-roster')
  @Permissions('ess:shift:read')
  @ApiOperation({ summary: 'My shift roster entries (jadwal shift saya)' })
  @ApiQuery({ name: 'startDate', required: false })
  @ApiQuery({ name: 'endDate', required: false })
  getMyRoster(
    @TenantId() tenantId: string,
    @CurrentUser('employeeId') employeeId: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const end = new Date(today);
    end.setDate(end.getDate() + 30); // default 30 days ahead

    return this.prisma.rosterEntry.findMany({
      where: {
        employeeId,
        date: {
          gte: startDate ? new Date(startDate) : today,
          lte: endDate ? new Date(endDate) : end,
        },
      },
      include: {
        shift: true,
      },
      orderBy: { date: 'asc' },
    });
  }

  @Get('holidays')
  @Permissions('ess:shift:read')
  @ApiOperation({ summary: 'Holiday calendar (kalender libur)' })
  @ApiQuery({ name: 'year', required: false })
  getHolidays(
    @TenantId() tenantId: string,
    @Query('year') year?: string,
  ) {
    return this.shiftService.findHolidays(tenantId, year ? parseInt(year, 10) : undefined);
  }

  @Get('swap-requests')
  @Permissions('ess:shift:swap')
  @ApiOperation({ summary: 'Permintaan tukar shift saya (sebagai pemohon maupun target)' })
  @ApiQuery({ name: 'status', required: false })
  getMySwapRequests(
    @TenantId() tenantId: string,
    @CurrentUser('employeeId') employeeId: string,
    @Query('status') status?: string,
  ) {
    return this.shiftService.listSwapRequests(tenantId, { status, employeeId });
  }

  @Post('swap-requests')
  @Permissions('ess:shift:swap')
  @ApiOperation({ summary: 'Ajukan tukar shift dengan rekan (ESS)' })
  createSwapRequest(
    @TenantId() tenantId: string,
    @CurrentUser('employeeId') employeeId: string,
    @Body() dto: ShiftSwapDto,
  ) {
    const entryId = (dto as any).rosterEntryId as string | undefined;
    if (!entryId) {
      throw new BadRequestException('rosterEntryId wajib diisi');
    }
    return this.shiftService.requestShiftSwap(tenantId, entryId, employeeId, dto);
  }

  @Post('swap-requests/:id/target-approve')
  @Permissions('ess:shift:swap')
  @ApiOperation({ summary: 'Target menyetujui ajakan tukar shift (ESS)' })
  targetApproveSwap(
    @TenantId() tenantId: string,
    @Param('id') swapRequestId: string,
    @CurrentUser('employeeId') targetEmployeeId: string,
  ) {
    return this.shiftService.decideSwapAsTarget(tenantId, swapRequestId, targetEmployeeId, true);
  }

  @Post('swap-requests/:id/target-reject')
  @Permissions('ess:shift:swap')
  @ApiOperation({ summary: 'Target menolak ajakan tukar shift (ESS)' })
  targetRejectSwap(
    @TenantId() tenantId: string,
    @Param('id') swapRequestId: string,
    @CurrentUser('employeeId') targetEmployeeId: string,
  ) {
    return this.shiftService.decideSwapAsTarget(tenantId, swapRequestId, targetEmployeeId, false);
  }

  @Post('swap-requests/:id/cancel')
  @Permissions('ess:shift:swap')
  @ApiOperation({ summary: 'Pemohon membatalkan permintaan tukar shift (ESS)' })
  cancelSwapRequest(
    @TenantId() tenantId: string,
    @Param('id') swapRequestId: string,
    @CurrentUser('employeeId') requesterId: string,
  ) {
    return this.shiftService.cancelSwapRequest(tenantId, swapRequestId, requesterId);
  }
}