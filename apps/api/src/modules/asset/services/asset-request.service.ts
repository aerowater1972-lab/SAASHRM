import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '@common/prisma/prisma.service';
import { paginate } from '@common/prisma/pagination.util';
import { RequestStatus, Prisma } from '@prisma/client';
import {
  CreateAssetRequestDto,
  FulfillAssetRequestDto,
  AssetRequestQueryDto,
} from '../dto/asset-workflows.dto';

@Injectable()
export class AssetRequestService {
  constructor(private readonly prisma: PrismaService) {}

  async create(tenantId: string, requesterId: string, dto: CreateAssetRequestDto) {
    if (!requesterId) {
      throw new BadRequestException('Pengguna tidak terhubung ke karyawan');
    }
    return this.prisma.assetRequest.create({
      data: {
        tenantId,
        requesterId,
        assetCategory: dto.assetCategory,
        title: dto.title,
        description: dto.description,
        reason: dto.reason,
        quantity: dto.quantity ?? 1,
        notes: dto.notes,
        status: RequestStatus.PENDING,
      },
      include: this.include,
    });
  }

  async findAll(tenantId: string, query: AssetRequestQueryDto) {
    const where: Prisma.AssetRequestWhereInput = { tenantId };
    if (query.status) where.status = query.status;
    if (query.assetCategory) where.assetCategory = query.assetCategory;
    if (query.search) {
      const s = query.search;
      where.OR = [
        { title: { contains: s, mode: 'insensitive' } },
        { description: { contains: s, mode: 'insensitive' } },
        { reason: { contains: s, mode: 'insensitive' } },
      ];
    }
    return paginate(
      this.prisma.assetRequest,
      {
        where,
        include: this.include,
        orderBy: { createdAt: 'desc' },
      },
      query.page,
      query.limit,
    );
  }

  async findOne(tenantId: string, id: string) {
    const request = await this.prisma.assetRequest.findFirst({
      where: { id, tenantId },
      include: this.include,
    });
    if (!request) throw new NotFoundException('Permintaan aset tidak ditemukan');
    return request;
  }

  async approve(tenantId: string, id: string, approverId: string) {
    const request = await this.requirePending(tenantId, id);
    return this.prisma.assetRequest.update({
      where: { id: request.id },
      data: {
        status: RequestStatus.APPROVED,
        approvedBy: approverId,
        approvedAt: new Date(),
      },
      include: this.include,
    });
  }

  async reject(tenantId: string, id: string, approverId: string) {
    const request = await this.requirePending(tenantId, id);
    return this.prisma.assetRequest.update({
      where: { id: request.id },
      data: {
        status: RequestStatus.REJECTED,
        approvedBy: approverId,
        approvedAt: new Date(),
      },
      include: this.include,
    });
  }

  /** Setujui + alokasikan aset tersedia kepada pemohon, tutup permintaan (COMPLETED). */
  async fulfill(tenantId: string, id: string, approverId: string, dto: FulfillAssetRequestDto) {
    const request = await this.prisma.assetRequest.findFirst({ where: { id, tenantId } });
    if (!request) throw new NotFoundException('Permintaan aset tidak ditemukan');
    if (
      request.status !== RequestStatus.PENDING &&
      request.status !== RequestStatus.APPROVED
    ) {
      throw new BadRequestException('Hanya permintaan PENDING/APPROVED yang dapat dipenuhi');
    }

    const asset = await this.prisma.asset.findFirst({
      where: { id: dto.assetId, tenantId, deletedAt: null },
    });
    if (!asset) throw new NotFoundException('Aset tidak ditemukan');
    if (asset.status !== 'AVAILABLE') {
      throw new BadRequestException(
        `Aset tidak tersedia untuk dialokasikan (status: ${asset.status.toLowerCase()})`,
      );
    }

    await this.prisma.$transaction([
      this.prisma.assetAssignment.create({
        data: { assetId: asset.id, employeeId: request.requesterId, notes: dto.notes },
      }),
      this.prisma.asset.update({
        where: { id: asset.id },
        data: { status: 'ASSIGNED' },
      }),
      this.prisma.assetRequest.update({
        where: { id: request.id },
        data: {
          status: RequestStatus.COMPLETED,
          approvedBy: approverId,
          approvedAt: new Date(),
          assignedAssetId: asset.id,
          fulfilledAt: new Date(),
        },
      }),
    ]);

    return this.findOne(tenantId, id);
  }

  async cancel(tenantId: string, id: string) {
    const request = await this.prisma.assetRequest.findFirst({ where: { id, tenantId } });
    if (!request) throw new NotFoundException('Permintaan aset tidak ditemukan');
    if (request.status !== RequestStatus.PENDING) {
      throw new BadRequestException('Hanya permintaan PENDING yang dapat dibatalkan');
    }
    return this.prisma.assetRequest.update({
      where: { id },
      data: { status: RequestStatus.CANCELLED },
      include: this.include,
    });
  }

  async remove(tenantId: string, id: string) {
    const request = await this.prisma.assetRequest.findFirst({ where: { id, tenantId } });
    if (!request) throw new NotFoundException('Permintaan aset tidak ditemukan');
    if (request.status !== RequestStatus.PENDING) {
      throw new BadRequestException('Hanya permintaan PENDING yang dapat dihapus');
    }
    await this.prisma.assetRequest.delete({ where: { id } });
    return { success: true, id };
  }

  private async requirePending(tenantId: string, id: string) {
    const request = await this.prisma.assetRequest.findFirst({ where: { id, tenantId } });
    if (!request) throw new NotFoundException('Permintaan aset tidak ditemukan');
    if (request.status !== RequestStatus.PENDING) {
      throw new BadRequestException('Hanya permintaan dengan status PENDING yang dapat diproses');
    }
    return request;
  }

  private get include(): Prisma.AssetRequestInclude {
    return {
      requester: { select: { id: true, fullName: true, employeeId: true } },
      approver: { select: { id: true, fullName: true } },
      assignedAsset: { select: { id: true, code: true, name: true, category: true } },
    };
  }
}