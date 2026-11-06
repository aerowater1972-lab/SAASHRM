import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, IsDateString, IsEnum, IsInt, Min } from 'class-validator';

export enum UnionStatus {
  ACTIVE = 'ACTIVE',
  EXPIRED = 'EXPIRED',
  SUSPENDED = 'SUSPENDED',
  DISSOLVED = 'DISSOLVED',
}

export class CreateUnionRegistryDto {
  @ApiProperty({ description: 'Nama serikat pekerja' })
  @IsString()
  name!: string;

  @ApiProperty({ description: 'Nomor registrasi resmi (SK Menteri/Disnaker)' })
  @IsString()
  registrationNo!: string;

  @ApiProperty({ description: 'Tanggal registrasi' })
  @IsDateString()
  registrationDate!: string;

  @ApiPropertyOptional({ description: 'Tanggal kedaluwarsa registrasi' })
  @IsOptional()
  @IsDateString()
  expiryDate?: string;

  @ApiPropertyOptional({ enum: UnionStatus, default: UnionStatus.ACTIVE })
  @IsOptional()
  @IsEnum(UnionStatus)
  status?: UnionStatus;

  @ApiPropertyOptional({ description: 'Alamat serikat' })
  @IsOptional()
  @IsString()
  address?: string;

  @ApiPropertyOptional({ description: 'Nomor telepon' })
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiPropertyOptional({ description: 'Email serikat' })
  @IsOptional()
  @IsString()
  email?: string;

  @ApiPropertyOptional({ description: 'Website serikat' })
  @IsOptional()
  @IsString()
  website?: string;

  @ApiPropertyOptional({ description: 'Affiliasi ke federasi/konfederasi (KSPI, KSBSI, dll)' })
  @IsOptional()
  @IsString()
  affiliation?: string;

  @ApiPropertyOptional({ description: 'Catatan' })
  @IsOptional()
  @IsString()
  notes?: string;
}

export class UpdateUnionRegistryDto {
  @ApiPropertyOptional({ description: 'Nama serikat pekerja' })
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional({ description: 'Tanggal kedaluwarsa registrasi' })
  @IsOptional()
  @IsDateString()
  expiryDate?: string;

  @ApiPropertyOptional({ enum: UnionStatus })
  @IsOptional()
  @IsEnum(UnionStatus)
  status?: UnionStatus;

  @ApiPropertyOptional({ description: 'Alamat serikat' })
  @IsOptional()
  @IsString()
  address?: string;

  @ApiPropertyOptional({ description: 'Nomor telepon' })
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiPropertyOptional({ description: 'Email serikat' })
  @IsOptional()
  @IsString()
  email?: string;

  @ApiPropertyOptional({ description: 'Website serikat' })
  @IsOptional()
  @IsString()
  website?: string;

  @ApiPropertyOptional({ description: 'Affiliasi ke federasi/konfederasi' })
  @IsOptional()
  @IsString()
  affiliation?: string;

  @ApiPropertyOptional({ description: 'Catatan' })
  @IsOptional()
  @IsString()
  notes?: string;
}

export class CreateUnionOfficerDto {
  @ApiProperty({ description: 'ID karyawan yang dijabat' })
  @IsString()
  employeeId!: string;

  @ApiProperty({ description: 'Jabatan (KETUA, SEKRETARIS, BENDAHARA, ANGGOTA_DPP, dll)' })
  @IsString()
  position!: string;

  @ApiProperty({ description: 'Tanggal pengangkatan' })
  @IsDateString()
  appointedDate!: string;
}

export class UpdateUnionOfficerDto {
  @ApiPropertyOptional({ description: 'Jabatan' })
  @IsOptional()
  @IsString()
  position?: string;

  @ApiPropertyOptional({ description: 'Tanggal pengangkatan' })
  @IsOptional()
  @IsDateString()
  appointedDate?: string;

  @ApiPropertyOptional({ description: 'Tanggal berhenti' })
  @IsOptional()
  @IsDateString()
  resignedDate?: string;

  @ApiPropertyOptional({ description: 'Status aktif' })
  @IsOptional()
  isActive?: boolean;
}

export class CreateUnionMemberDto {
  @ApiProperty({ description: 'ID karyawan yang menjadi anggota' })
  @IsString()
  employeeId!: string;

  @ApiProperty({ description: 'Tanggal bergabung' })
  @IsDateString()
  joinedDate!: string;
}

export class UpdateUnionMemberDto {
  @ApiPropertyOptional({ description: 'Tanggal keluar' })
  @IsOptional()
  @IsDateString()
  resignedDate?: string;

  @ApiPropertyOptional({ description: 'Status aktif' })
  @IsOptional()
  isActive?: boolean;
}