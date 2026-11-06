import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '@common/prisma/prisma.service';
import {
  CreateUnionRegistryDto,
  UpdateUnionRegistryDto,
  CreateUnionOfficerDto,
  UpdateUnionOfficerDto,
  CreateUnionMemberDto,
  UpdateUnionMemberDto,
  UnionStatus,
} from '../dto/union-registry.dto';

@Injectable()
export class UnionRegistryService {
  constructor(private readonly prisma: PrismaService) {}

  // ========================================================================
  // Union Registry
  // ========================================================================

  async findAllRegistries(tenantId: string, filters: { status?: UnionStatus; search?: string }) {
    const where: any = { tenantId };
    if (filters.status) where.status = filters.status;
    if (filters.search) {
      where.OR = [
        { name: { contains: filters.search, mode: 'insensitive' } },
        { registrationNo: { contains: filters.search, mode: 'insensitive' } },
      ];
    }
    return this.prisma.unionRegistry.findMany({
      where,
      include: { officers: { include: { employee: { select: { id: true, fullName: true, employeeId: true } } } }, members: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findRegistryById(tenantId: string, id: string) {
    const registry = await this.prisma.unionRegistry.findFirst({
      where: { id, tenantId },
      include: { officers: { include: { employee: { select: { id: true, fullName: true, employeeId: true } } } }, members: { include: { employee: { select: { id: true, fullName: true, employeeId: true } } } } },
    });
    if (!registry) throw new NotFoundException('Serikat pekerja tidak ditemukan');
    return registry;
  }

  async createRegistry(tenantId: string, dto: CreateUnionRegistryDto) {
    const existing = await this.prisma.unionRegistry.findFirst({
      where: { tenantId, registrationNo: dto.registrationNo },
    });
    if (existing) {
      throw new ConflictException('Nomor registrasi sudah terdaftar');
    }
    return this.prisma.unionRegistry.create({
      data: {
        tenantId,
        name: dto.name,
        registrationNo: dto.registrationNo,
        registrationDate: new Date(dto.registrationDate),
        expiryDate: dto.expiryDate ? new Date(dto.expiryDate) : null,
        status: dto.status ?? UnionStatus.ACTIVE,
        address: dto.address,
        phone: dto.phone,
        email: dto.email,
        website: dto.website,
        affiliation: dto.affiliation,
        notes: dto.notes,
      },
    });
  }

  async updateRegistry(tenantId: string, id: string, dto: UpdateUnionRegistryDto) {
    const registry = await this.findRegistryById(tenantId, id);
    return this.prisma.unionRegistry.update({
      where: { id },
      data: {
        name: dto.name,
        expiryDate: dto.expiryDate ? new Date(dto.expiryDate) : registry.expiryDate,
        status: dto.status,
        address: dto.address,
        phone: dto.phone,
        email: dto.email,
        website: dto.website,
        affiliation: dto.affiliation,
        notes: dto.notes,
      },
    });
  }

  async deleteRegistry(tenantId: string, id: string) {
    await this.findRegistryById(tenantId, id);
    await this.prisma.unionRegistry.delete({ where: { id } });
    return { deleted: true };
  }

  // ========================================================================
  // Union Officers
  // ========================================================================

  async getOfficers(tenantId: string, unionId: string) {
    return this.prisma.unionOfficer.findMany({
      where: { tenantId, unionId, isActive: true },
      include: { employee: { select: { id: true, fullName: true, employeeId: true, email: true } } },
      orderBy: { appointedDate: 'asc' },
    });
  }

  async addOfficer(tenantId: string, unionId: string, dto: CreateUnionOfficerDto) {
    // Verify union exists
    await this.findRegistryById(tenantId, unionId);

    // Verify employee exists and is active
    const employee = await this.prisma.employee.findFirst({
      where: { id: dto.employeeId, tenantId, deletedAt: null, status: 'ACTIVE' as any },
    });
    if (!employee) throw new NotFoundException('Karyawan tidak ditemukan atau tidak aktif');

    // Check if already an officer
    const existing = await this.prisma.unionOfficer.findFirst({
      where: { tenantId, unionId, employeeId: dto.employeeId, isActive: true },
    });
    if (existing) {
      throw new ConflictException('Karyawan sudah menjadi pengurus serikat ini');
    }

    return this.prisma.unionOfficer.create({
      data: {
        tenantId,
        unionId,
        employeeId: dto.employeeId,
        position: dto.position,
        appointedDate: new Date(dto.appointedDate),
        isActive: true,
      },
      include: { employee: { select: { id: true, fullName: true, employeeId: true } } },
    });
  }

  async updateOfficer(tenantId: string, unionId: string, officerId: string, dto: UpdateUnionOfficerDto) {
    const officer = await this.prisma.unionOfficer.findFirst({
      where: { id: officerId, tenantId, unionId },
    });
    if (!officer) throw new NotFoundException('Pengurus tidak ditemukan');

    return this.prisma.unionOfficer.update({
      where: { id: officerId },
      data: {
        position: dto.position,
        appointedDate: dto.appointedDate ? new Date(dto.appointedDate) : officer.appointedDate,
        resignedDate: dto.resignedDate ? new Date(dto.resignedDate) : officer.resignedDate,
        isActive: dto.isActive ?? officer.isActive,
      },
      include: { employee: { select: { id: true, fullName: true, employeeId: true } } },
    });
  }

  async removeOfficer(tenantId: string, unionId: string, officerId: string) {
    const officer = await this.prisma.unionOfficer.findFirst({
      where: { id: officerId, tenantId, unionId },
    });
    if (!officer) throw new NotFoundException('Pengurus tidak ditemukan');

    // Soft delete by setting isActive to false and resignedDate
    return this.prisma.unionOfficer.update({
      where: { id: officerId },
      data: { isActive: false, resignedDate: new Date() },
    });
  }

  // ========================================================================
  // Union Members
  // ========================================================================

  async getMembers(tenantId: string, unionId: string) {
    return this.prisma.unionMember.findMany({
      where: { tenantId, unionId, isActive: true },
      include: { employee: { select: { id: true, fullName: true, employeeId: true, email: true } } },
      orderBy: { joinedDate: 'asc' },
    });
  }

  async addMember(tenantId: string, unionId: string, dto: CreateUnionMemberDto) {
    // Verify union exists
    await this.findRegistryById(tenantId, unionId);

    // Verify employee exists and is active
    const employee = await this.prisma.employee.findFirst({
      where: { id: dto.employeeId, tenantId, deletedAt: null, status: 'ACTIVE' as any },
    });
    if (!employee) throw new NotFoundException('Karyawan tidak ditemukan atau tidak aktif');

    // Check if already a member
    const existing = await this.prisma.unionMember.findFirst({
      where: { tenantId, unionId, employeeId: dto.employeeId, isActive: true },
    });
    if (existing) {
      throw new ConflictException('Karyawan sudah menjadi anggota serikat ini');
    }

    // Update employee's union status
    await this.prisma.employee.update({
      where: { id: dto.employeeId },
      data: { unionStatus: 'MEMBER' },
    });

    return this.prisma.unionMember.create({
      data: {
        tenantId,
        unionId,
        employeeId: dto.employeeId,
        joinedDate: new Date(dto.joinedDate),
        isActive: true,
      },
      include: { employee: { select: { id: true, fullName: true, employeeId: true } } },
    });
  }

  async updateMember(tenantId: string, unionId: string, memberId: string, dto: UpdateUnionMemberDto) {
    const member = await this.prisma.unionMember.findFirst({
      where: { id: memberId, tenantId, unionId },
    });
    if (!member) throw new NotFoundException('Anggota tidak ditemukan');

    if (dto.resignedDate && dto.isActive === false) {
      // Update employee union status to NONE
      await this.prisma.employee.update({
        where: { id: member.employeeId },
        data: { unionStatus: 'NONE' },
      });
    }

    return this.prisma.unionMember.update({
      where: { id: memberId },
      data: {
        resignedDate: dto.resignedDate ? new Date(dto.resignedDate) : member.resignedDate,
        isActive: dto.isActive ?? member.isActive,
      },
      include: { employee: { select: { id: true, fullName: true, employeeId: true } } },
    });
  }

  async removeMember(tenantId: string, unionId: string, memberId: string) {
    const member = await this.prisma.unionMember.findFirst({
      where: { id: memberId, tenantId, unionId },
    });
    if (!member) throw new NotFoundException('Anggota tidak ditemukan');

    // Update employee union status
    await this.prisma.employee.update({
      where: { id: member.employeeId },
      data: { unionStatus: 'NONE' },
    });

    return this.prisma.unionMember.update({
      where: { id: memberId },
      data: { isActive: false, resignedDate: new Date() },
    });
  }

  // ========================================================================
  // Compliance & Statistics
  // ========================================================================

  async getStats(tenantId: string) {
    const [registries, officers, members] = await Promise.all([
      this.prisma.unionRegistry.findMany({ where: { tenantId }, select: { status: true } }),
      this.prisma.unionOfficer.findMany({ where: { tenantId, isActive: true }, select: { unionId: true } }),
      this.prisma.unionMember.findMany({ where: { tenantId, isActive: true }, select: { unionId: true } }),
    ]);

    const registriesByStatus = registries.reduce((acc, r) => {
      acc[r.status] = (acc[r.status] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    const officersByUnion = officers.reduce((acc, o) => {
      acc[o.unionId] = (acc[o.unionId] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    const membersByUnion = members.reduce((acc, m) => {
      acc[m.unionId] = (acc[m.unionId] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    return {
      totalRegistries: registries.length,
      registriesByStatus,
      totalActiveOfficers: officers.length,
      totalActiveMembers: members.length,
      officersByUnion,
      membersByUnion,
    };
  }

  async checkRegistrationsExpiring(tenantId: string, daysAhead: number = 30) {
    const expiryDate = new Date();
    expiryDate.setDate(expiryDate.getDate() + daysAhead);

    const expiring = await this.prisma.unionRegistry.findMany({
      where: {
        tenantId,
        status: 'ACTIVE',
        expiryDate: { not: null, lte: expiryDate },
      },
      select: { id: true, name: true, registrationNo: true, expiryDate: true },
    });

    return { expiring, count: expiring.length };
  }
}