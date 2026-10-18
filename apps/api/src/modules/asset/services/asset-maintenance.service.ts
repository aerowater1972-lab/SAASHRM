import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '@common/prisma/prisma.service';
import { CreateAssetMaintenanceDto, UpdateAssetMaintenanceDto, AssetMaintenanceQueryDto } from '../dto/asset-maintenance.dto';
import { RequestStatus } from '@prisma/client';

@Injectable()
export class AssetMaintenanceService {
  constructor(private readonly prisma: PrismaService) {}

  async create(tenantId: string, requestedBy: string, dto: CreateAssetMaintenanceDto) {
    // Verify asset exists and belongs to tenant
    const asset = await this.prisma.asset.findFirst({
      where: { id: dto.assetId, tenantId, deletedAt: null },
    });
    if (!asset) {
      throw new NotFoundException('Aset tidak ditemukan');
    }

    return this.prisma.assetMaintenanceRequest.create({
      data: {
        tenantId,
        assetId: dto.assetId,
        requestedBy,
        type: dto.type,
        description: dto.description,
        scheduledDate: dto.scheduledDate ? new Date(dto.scheduledDate) : undefined,
        cost: dto.cost,
        notes: dto.notes,
        status: RequestStatus.PENDING,
      },
      include: {
        asset: { select: { id: true, code: true, name: true, category: true } },
        requester: { select: { id: true, fullName: true, employeeId: true } },
      },
    });
  }

  async findAll(tenantId: string, query: AssetMaintenanceQueryDto) {
    const where: any = { tenantId };
    if (query.assetId) where.assetId = query.assetId;
    if (query.status) where.status = query.status;
    if (query.type) where.type = query.type;
    if (query.search) {
      where.OR = [
        { description: { contains: query.search, mode: 'insensitive' } },
        { asset: { name: { contains: query.search, mode: 'insensitive' } } },
        { asset: { code: { contains: query.search, mode: 'insensitive' } } },
      ];
    }

    return this.prisma.assetMaintenanceRequest.findMany({
      where,
      include: {
        asset: { select: { id: true, code: true, name: true, category: true, status: true } },
        requester: { select: { id: true, fullName: true, employeeId: true } },
        approver: { select: { id: true, fullName: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findOne(tenantId: string, id: string) {
    const maintenance = await this.prisma.assetMaintenanceRequest.findFirst({
      where: { id, tenantId },
      include: {
        asset: { select: { id: true, code: true, name: true, category: true, status: true } },
        requester: { select: { id: true, fullName: true, employeeId: true } },
        approver: { select: { id: true, fullName: true } },
      },
    });
    if (!maintenance) throw new NotFoundException('Permintaan pemeliharaan aset tidak ditemukan');
    return maintenance;
  }

  async update(tenantId: string, id: string, dto: UpdateAssetMaintenanceDto) {
    const maintenance = await this.prisma.assetMaintenanceRequest.findFirst({
      where: { id, tenantId },
    });
    if (!maintenance) throw new NotFoundException('Permintaan pemeliharaan aset tidak ditemukan');

    const updateData: any = {};
    if (dto.type !== undefined) updateData.type = dto.type;
    if (dto.description !== undefined) updateData.description = dto.description;
    if (dto.scheduledDate !== undefined) updateData.scheduledDate = new Date(dto.scheduledDate);
    if (dto.completedDate !== undefined) updateData.completedDate = new Date(dto.completedDate);
    if (dto.status !== undefined) updateData.status = dto.status;
    if (dto.cost !== undefined) updateData.cost = dto.cost;
    if (dto.notes !== undefined) updateData.notes = dto.notes;

    return this.prisma.assetMaintenanceRequest.update({
      where: { id },
      data: updateData,
      include: {
        asset: { select: { id: true, code: true, name: true, category: true } },
        requester: { select: { id: true, fullName: true } },
        approver: { select: { id: true, fullName: true } },
      },
    });
  }

  async approve(tenantId: string, id: string, approverId: string) {
    const maintenance = await this.prisma.assetMaintenanceRequest.findFirst({
      where: { id, tenantId },
    });
    if (!maintenance) throw new NotFoundException('Permintaan pemeliharaan aset tidak ditemukan');
    if (maintenance.status !== RequestStatus.PENDING) {
      throw new BadRequestException('Hanya permintaan dengan status PENDING yang dapat disetujui');
    }

    return this.prisma.assetMaintenanceRequest.update({
      where: { id },
      data: {
        status: RequestStatus.APPROVED,
        approvedBy: approverId,
        approvedAt: new Date(),
      },
      include: {
        asset: { select: { id: true, code: true, name: true } },
        requester: { select: { id: true, fullName: true } },
        approver: { select: { id: true, fullName: true } },
      },
    });
  }

  async remove(tenantId: string, id: string) {
    const maintenance = await this.prisma.assetMaintenanceRequest.findFirst({
      where: { id, tenantId },
    });
    if (!maintenance) throw new NotFoundException('Permintaan pemeliharaan aset tidak ditemukan');

    return this.prisma.assetMaintenanceRequest.delete({ where: { id } });
  }
}