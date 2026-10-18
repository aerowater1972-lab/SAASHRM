import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '@common/prisma/prisma.service';
import { paginate } from '@common/prisma/pagination.util';
import { RequestStatus, AssetStatus, Prisma } from '@prisma/client';
import { CreateAssetDisposalDto, AssetDisposalQueryDto } from '../dto/asset-workflows.dto';

@Injectable()
export class AssetDisposalService {
  constructor(private readonly prisma: PrismaService) {}

  async create(tenantId: string, requestedBy: string, dto: CreateAssetDisposalDto) {
    if (!requestedBy) {
      throw new BadRequestException('Pengguna tidak terhubung ke karyawan');
    }
    const asset = await this.prisma.asset.findFirst({
      where: { id: dto.assetId, tenantId, deletedAt: null },
    });
    if (!asset) throw new NotFoundException('Aset tidak ditemukan');
    if (asset.status === AssetStatus.RETIRED) {
      throw new BadRequestException('Aset sudah dipensiunkan (RETIRED)');
    }

    const open = await this.prisma.assetDisposal.findFirst({
      where: { assetId: asset.id, status: RequestStatus.PENDING },
    });
    if (open) {
      throw new BadRequestException('Aset sudah memiliki penghapusan berjalan (PENDING)');
    }

    return this.prisma.assetDisposal.create({
      data: {
        tenantId,
        assetId: asset.id,
        disposalDate: new Date(dto.disposalDate),
        reason: dto.reason,
        saleAmount: dto.saleAmount,
        notes: dto.notes,
        requestedBy,
        status: RequestStatus.PENDING,
      },
      include: this.include,
    });
  }

  async findAll(tenantId: string, query: AssetDisposalQueryDto) {
    const where: Prisma.AssetDisposalWhereInput = { tenantId };
    if (query.status) where.status = query.status;
    if (query.assetId) where.assetId = query.assetId;
    if (query.search) {
      const s = query.search;
      where.OR = [
        { reason: { contains: s, mode: 'insensitive' } },
        { asset: { name: { contains: s, mode: 'insensitive' } } },
        { asset: { code: { contains: s, mode: 'insensitive' } } },
      ];
    }
    return paginate(
      this.prisma.assetDisposal,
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
    const disposal = await this.prisma.assetDisposal.findFirst({
      where: { id, tenantId },
      include: this.include,
    });
    if (!disposal) throw new NotFoundException('Permintaan penghapusan aset tidak ditemukan');
    return disposal;
  }

  /** Setujui penghapusan: tutup penugasan berjalan, tandai aset RETIRED. */
  async approve(tenantId: string, id: string, approverId: string) {
    const disposal = await this.requirePending(tenantId, id);
    const now = new Date();

    const active = await this.prisma.assetAssignment.findFirst({
      where: { assetId: disposal.assetId, returnedAt: null },
    });

    const ops: Prisma.PrismaPromise<any>[] = [];
    if (active) {
      ops.push(
        this.prisma.assetAssignment.update({
          where: { id: active.id },
          data: { returnedAt: now, conditionOnReturn: 'DECOMMISSIONED' },
        }),
      );
    }
    ops.push(
      this.prisma.asset.update({
        where: { id: disposal.assetId },
        data: { status: AssetStatus.RETIRED },
      }),
    );
    ops.push(
      this.prisma.assetDisposal.update({
        where: { id: disposal.id },
        data: {
          status: RequestStatus.APPROVED,
          approvedBy: approverId,
          approvedAt: now,
        },
      }),
    );

    await this.prisma.$transaction(ops);
    return this.findOne(tenantId, id);
  }

  async reject(tenantId: string, id: string, approverId: string) {
    const disposal = await this.requirePending(tenantId, id);
    return this.prisma.assetDisposal.update({
      where: { id: disposal.id },
      data: {
        status: RequestStatus.REJECTED,
        approvedBy: approverId,
        approvedAt: new Date(),
      },
      include: this.include,
    });
  }

  async cancel(tenantId: string, id: string) {
    const disposal = await this.prisma.assetDisposal.findFirst({ where: { id, tenantId } });
    if (!disposal) throw new NotFoundException('Permintaan penghapusan aset tidak ditemukan');
    if (disposal.status !== RequestStatus.PENDING) {
      throw new BadRequestException('Hanya permintaan PENDING yang dapat dibatalkan');
    }
    return this.prisma.assetDisposal.update({
      where: { id },
      data: { status: RequestStatus.CANCELLED },
      include: this.include,
    });
  }

  private async requirePending(tenantId: string, id: string) {
    const disposal = await this.prisma.assetDisposal.findFirst({ where: { id, tenantId } });
    if (!disposal) throw new NotFoundException('Permintaan penghapusan aset tidak ditemukan');
    if (disposal.status !== RequestStatus.PENDING) {
      throw new BadRequestException('Hanya permintaan dengan status PENDING yang dapat diproses');
    }
    return disposal;
  }

  private get include(): Prisma.AssetDisposalInclude {
    return {
      asset: { select: { id: true, code: true, name: true, category: true, status: true } },
      requester: { select: { id: true, fullName: true, employeeId: true } },
      approver: { select: { id: true, fullName: true } },
    };
  }
}