import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayNotEmpty,
  IsArray,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';

export const FACE_PURPOSES = ['ENROLL', 'VERIFY', 'CLOCK_IN', 'CLOCK_OUT'] as const;

export class StartFaceSessionDto {
  @ApiProperty({
    enum: FACE_PURPOSES,
    description: 'Tujuan sesi: ENROLL | VERIFY | CLOCK_IN | CLOCK_OUT',
  })
  @IsIn(FACE_PURPOSES as unknown as string[])
  purpose!: (typeof FACE_PURPOSES)[number];
}

export class FaceFrameDto {
  @ApiProperty({ description: 'Frame base64 (data-URL atau base64 polos)' })
  @IsString()
  @MaxLength(2_000_000)
  data!: string;

  @ApiPropertyOptional({ description: 'Epoch ms saat frame ditangkap klien' })
  @IsOptional()
  @IsNumber()
  at?: number;
}

export class CompleteFaceSessionDto {
  @ApiProperty({ description: 'sessionId dari POST face/session/start' })
  @IsString()
  sessionId!: string;

  @ApiProperty({
    description: 'Rangkaian frame wajah (>= minFrames) untuk penilaian liveness server',
    type: [FaceFrameDto],
  })
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => FaceFrameDto)
  frames!: FaceFrameDto[];
}
