import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '@common/prisma/prisma.service';
import { paginate } from '@common/prisma/pagination.util';
import { RequestStatus, AssetStatus, Prisma } from '@prisma/client';
import {
  CreateAssetTransferDto,
  AssetTransferQueryDto,
} from '../dto/asset-workflows.dto';

@Injectable()
export class AssetTransferService {
  constructor(private readonly prisma: PrismaService) {}

  async create(tenantId: string, requestedBy: string, dto: CreateAssetTransferDto) {
    if (!requestedBy) {
      throw new BadRequestException('Pengguna tidak terhubung ke karyawan');
    }
    const asset = await this.prisma.asset.findFirst({
      where: { id: dto.assetId, tenantId, deletedAt: null },
    });
    if (!asset) throw new NotFoundException('Aset tidak ditemukan');
    if (asset.status === AssetStatus.RETIRED || asset.status === AssetStatus.LOST) {
      throw new BadRequestException(
        `Aset tidak dapat dipindahkan (status: ${asset.status.toLowerCase()})`,
      );
    }

    // Pemegang saat ini (open assignment) menjadi asal mutasi
    const active = await this.prisma.assetAssignment.findFirst({
      where: { assetId: asset.id, returnedAt: null },
    });
    const fromEmployeeId = active?.employeeId ?? null;

    if (dto.toEmployeeId) {
      const toEmployee = await this.prisma.employee.findFirst({
        where: { id: dto.toEmployeeId, tenantId },
        select: { id: true },
      });
      if (!toEmployee) throw new NotFoundException('Karyawan tujuan tidak ditemukan');
      if (dto.toEmployeeId === fromEmployeeId) {
        throw new BadRequestException('Aset sudah dipegang oleh karyawan tersebut');
      }
    }

    return this.prisma.assetTransfer.create({
      data: {
        tenantId,
        assetId: asset.id,
        fromEmployeeId,
        toEmployeeId: dto.toEmployeeId ?? null,
        reason: dto.reason,
        notes: dto.notes,
        requestedBy,
        status: RequestStatus.PENDING,
      },
      include: this.include,
    });
  }

  async findAll(tenantId: string, query: AssetTransferQueryDto) {
    const where: Prisma.AssetTransferWhereInput = { tenantId };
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
      this.prisma.assetTransfer,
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
    const transfer = await this.prisma.assetTransfer.findFirst({
      where: { id, tenantId },
      include: this.include,
    });
    if (!transfer) throw new NotFoundException('Permintaan mutasi aset tidak ditemukan');
    return transfer;
  }

  /** Setujui mutasi: tutup penugasan berjalan, buka penugasan baru ke pemegang tujuan. */
  async approve(tenantId: string, id: string, approverId: string) {
    const transfer = await this.requirePending(tenantId, id);
    const now = new Date();

    const active = await this.prisma.assetAssignment.findFirst({
      where: { assetId: transfer.assetId, returnedAt: null },
    });

    const ops: Prisma.PrismaPromise<any>[] = [];
    if (active) {
      ops.push(
        this.prisma.assetAssignment.update({
          where: { id: active.id },
          data: { returnedAt: now, notes: `Dipindahkan ke ${transfer.toEmployeeId ?? 'stok'}` },
        }),
      );
    }
    if (transfer.toEmployeeId) {
      ops.push(
        this.prisma.assetAssignment.create({
          data: { assetId: transfer.assetId, employeeId: transfer.toEmployeeId, notes: transfer.reason },
        }),
      );
      ops.push(
        this.prisma.asset.update({
          where: { id: transfer.assetId },
          data: { status: AssetStatus.ASSIGNED },
        }),
      );
    } else {
      ops.push(
        this.prisma.asset.update({
          where: { id: transfer.assetId },
          data: { status: AssetStatus.AVAILABLE },
        }),
      );
    }
    ops.push(
      this.prisma.assetTransfer.update({
        where: { id: transfer.id },
        data: {
          status: RequestStatus.APPROVED,
          approvedBy: approverId,
          approvedAt: now,
          transferredAt: now,
        },
      }),
    );

    await this.prisma.$transaction(ops);
    return this.findOne(tenantId, id);
  }

  async reject(tenantId: string, id: string, approverId: string) {
    const transfer = await this.requirePending(tenantId, id);
    return this.prisma.assetTransfer.update({
      where: { id: transfer.id },
      data: {
        status: RequestStatus.REJECTED,
        approvedBy: approverId,
        approvedAt: new Date(),
      },
      include: this.include,
    });
  }

  async cancel(tenantId: string, id: string) {
    const transfer = await this.prisma.assetTransfer.findFirst({ where: { id, tenantId } });
    if (!transfer) throw new NotFoundException('Permintaan mutasi aset tidak ditemukan');
    if (transfer.status !== RequestStatus.PENDING) {
      throw new BadRequestException('Hanya permintaan PENDING yang dapat dibatalkan');
    }
    return this.prisma.assetTransfer.update({
      where: { id },
      data: { status: RequestStatus.CANCELLED },
      include: this.include,
    });
  }

  private async requirePending(tenantId: string, id: string) {
    const transfer = await this.prisma.assetTransfer.findFirst({ where: { id, tenantId } });
    if (!transfer) throw new NotFoundException('Permintaan mutasi aset tidak ditemukan');
    if (transfer.status !== RequestStatus.PENDING) {
      throw new BadRequestException('Hanya permintaan dengan status PENDING yang dapat diproses');
    }
    return transfer;
  }

  private get include(): Prisma.AssetTransferInclude {
    return {
      asset: { select: { id: true, code: true, name: true, category: true, status: true } },
      fromEmployee: { select: { id: true, fullName: true, employeeId: true } },
      toEmployee: { select: { id: true, fullName: true, employeeId: true } },
      requester: { select: { id: true, fullName: true } },
      approver: { select: { id: true, fullName: true } },
    };
  }
}