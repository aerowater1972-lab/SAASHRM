import { Controller, Get, Post, Delete, Body, Param, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { AuthGuard } from '@common/guards/auth.guard';
import { PermissionGuard } from '@common/guards/permission.guard';
import { Permissions } from '@common/decorators/permissions.decorator';
import { CurrentUser } from '@common/decorators/current-user.decorator';
import { PushNotificationService } from '@modules/shared/notification/push-notification.service';

export class RegisterPushTokenDto {
  @ApiProperty({ description: 'Expo push token (ExpoPushToken[...])' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(512)
  token!: string;

  @ApiPropertyOptional({ description: 'ios | android | web', default: 'EXPO' })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  platform?: string;
}

@ApiTags('ESS - Push Tokens')
@ApiBearerAuth()
@UseGuards(AuthGuard, PermissionGuard)
@Controller('ess/push-tokens')
export class PushTokenController {
  constructor(private readonly push: PushNotificationService) {}

  @Post()
  @Permissions('ess:notification:update')
  @ApiOperation({ summary: 'Register Expo push token perangkat ini (gap parity G2)' })
  register(@CurrentUser('employeeId') employeeId: string, @Body() dto: RegisterPushTokenDto) {
    return this.push.register(employeeId, dto.token, dto.platform ?? 'EXPO');
  }

  @Get()
  @Permissions('ess:notification:read')
  @ApiOperation({ summary: 'Daftar perangkat push aktif saya' })
  list(@CurrentUser('employeeId') employeeId: string) {
    return this.push.listDevices(employeeId);
  }

  @Delete(':token')
  @Permissions('ess:notification:update')
  @ApiOperation({ summary: 'Cabut push token (mis. saat logout di perangkat)' })
  unregister(@CurrentUser('employeeId') employeeId: string, @Param('token') token: string) {
    return this.push.unregister(employeeId, decodeURIComponent(token));
  }
}
