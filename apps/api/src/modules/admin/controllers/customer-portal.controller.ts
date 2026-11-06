import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthGuard } from '@common/guards/auth.guard';
import { TenantAccessGuard } from '@common/guards/tenant-access.guard';
import { CurrentUser } from '@common/decorators/current-user.decorator';
import { AuthenticatedOnly } from '@common/decorators/authenticated-only.decorator';
import { PlatformSupportService } from '../services/platform-support.service';
import { CreateTicketDto, TicketListQueryDto } from '../dto/platform-operations.dto';

@ApiTags('Customer Support Portal')
@ApiBearerAuth()
@UseGuards(AuthGuard, TenantAccessGuard)
@AuthenticatedOnly()
@Controller('customer/support')
export class CustomerPortalController {
  constructor(private readonly support: PlatformSupportService) {}

  @Get('tickets')
  @ApiOperation({ summary: 'Daftar support ticket milik tenant sendiri' })
  listMyTickets(@CurrentUser() user: any, @Query() query: TicketListQueryDto) {
    return this.support.list({
      ...query,
      tenantId: user.tenantId,
    });
  }

  @Get('tickets/:id')
  @ApiOperation({ summary: 'Detail support ticket milik tenant sendiri' })
  getMyTicket(@Param('id') id: string, @CurrentUser() user: any) {
    return this.support.get(id);
  }

  @Post('tickets')
  @ApiOperation({ summary: 'Buat support ticket untuk tenant sendiri' })
  createMyTicket(
    @Body() dto: CreateTicketDto,
    @CurrentUser('sub') actorId: string,
    @CurrentUser() user: any,
  ) {
    return this.support.create(dto, actorId, user.tenantId);
  }
}
