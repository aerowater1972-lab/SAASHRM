import { Controller, Get, Post, Body, Param, Query, Header, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthGuard } from '@common/guards/auth.guard';
import { PermissionGuard } from '@common/guards/permission.guard';
import { Permissions } from '@common/decorators/permissions.decorator';
import { TenantId } from '@common/decorators/tenant.decorator';
import { EbupotService } from './services/ebupot.service';
import {
  BulkEbupotActionDto,
  BulkEbupotGenerateDto,
  EbupotQueryDto,
  GenerateEbupotDto,
} from './dto/ebupot.dto';

@ApiTags('e-Bupot PPh 21')
@ApiBearerAuth()
@UseGuards(AuthGuard, PermissionGuard)
@Controller('tax/ebupot')
export class EbupotController {
  constructor(private readonly ebupot: EbupotService) {}

  @Post('generate')
  @Permissions('ebupot:manage')
  @ApiOperation({ summary: 'Generate e-Bupot dari payroll APPROVED (GAP-05)' })
  generate(@TenantId() tenantId: string, @Body() body: GenerateEbupotDto) {
    return this.ebupot.generate(tenantId, body);
  }
  @Post('bulk-generate')
  @Permissions('ebupot:manage')
  @ApiOperation({ summary: 'Generate e-Bupot massal banyak masa pajak (EB bulk)' })
  bulkGenerate(@TenantId() tenantId: string, @Body() body: BulkEbupotGenerateDto) {
    return this.ebupot.bulkGenerate(tenantId, body.periods, body.payrollRunId);
  }


  @Get()
  @Permissions('ebupot:view')
  @ApiOperation({ summary: 'Daftar submission e-Bupot per masa pajak' })
  list(@TenantId() tenantId: string, @Query() query: EbupotQueryDto) {
    return this.ebupot.list(tenantId, query);
  }

  @Get('stats')
  @Permissions('ebupot:view')
  @ApiOperation({ summary: 'Statistik submission e-Bupot' })
  getStats(@TenantId() tenantId: string) {
    return this.ebupot.getStats(tenantId);
  }

  @Post('submit')
  @Permissions('ebupot:manage')
  @ApiOperation({ summary: 'Submit e-Bupot satu masa pajak ke Coretax' })
  submit(@TenantId() tenantId: string, @Body() body: { taxYear: number; taxMonth: number }) {
    return this.ebupot.submit(tenantId, body.taxYear, body.taxMonth);
  }

  @Post(':id/retry')
  @Permissions('ebupot:manage')
  @ApiOperation({ summary: 'Retry submission e-Bupot yang gagal' })
  retry(@TenantId() tenantId: string, @Param('id') id: string) {
    return this.ebupot.retry(tenantId, id);
  }

  @Post('bulk-retry')
  @Permissions('ebupot:manage')
  @ApiOperation({ summary: 'Retry massal submission e-Bupot yang FAILED' })
  bulkRetry(@TenantId() tenantId: string, @Body() body: BulkEbupotActionDto) {
    return this.ebupot.bulkRetry(tenantId, body.ids);
  }

  @Get('export.xml')
  @Permissions('ebupot:view')
  @Header('Content-Type', 'application/xml')
  @ApiOperation({ summary: 'Export XML e-Bupot untuk unggah ke Coretax' })
  exportXml(@TenantId() tenantId: string, @Query('taxYear') taxYear: number, @Query('taxMonth') taxMonth: number): Promise<string> {
    return this.ebupot.exportXml(tenantId, taxYear, taxMonth);
  }

  @Get('export.csv')
  @Permissions('ebupot:view')
  @Header('Content-Type', 'text/csv')
  @ApiOperation({ summary: 'Export CSV e-Bupot untuk verifikasi' })
  exportCsv(@TenantId() tenantId: string, @Query('taxYear') taxYear: number, @Query('taxMonth') taxMonth: number): Promise<string> {
    return this.ebupot.exportCsv(tenantId, taxYear, taxMonth);
  }
}
