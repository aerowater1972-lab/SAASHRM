import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsNumber, IsOptional, ValidateIf } from 'class-validator';

export class UpdateAntiSpoofSettingsDto {
  @ApiPropertyOptional({
    description: 'Max acceptable GPS accuracy in meters. Send null to clear the override.',
    nullable: true,
  })
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsNumber()
  maxGpsAccuracy?: number | null;

  @ApiPropertyOptional({
    description: 'Max acceptable client clock skew in milliseconds. Send null to clear the override.',
    nullable: true,
  })
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsNumber()
  maxClockSkewMs?: number | null;

  @ApiPropertyOptional({
    description: 'Max plausible travel speed in km/h between check-ins. Send null to clear the override.',
    nullable: true,
  })
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsNumber()
  maxTravelSpeedKmh?: number | null;

  @ApiPropertyOptional({
    description:
      'Hard-block: tolak absensi mencurigakan alih-alih hanya menandainya untuk review HR (default false). Send null to clear.',
    nullable: true,
  })
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsBoolean()
  hardBlock?: boolean | null;

  @ApiPropertyOptional({
    description:
      'Minimum face match score (0-1) required for FACE verification to succeed. Send null to clear override (falls back to FACE_MATCH_THRESHOLD env).',
    nullable: true,
  })
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsNumber()
  faceMatchThreshold?: number | null;

  @ApiPropertyOptional({
    description:
      'Minimum liveness score (0-1) required for a server face pipeline session to be considered LIVE. Send null to clear override (provider decision only).',
    nullable: true,
  })
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsNumber()
  minLivenessScore?: number | null;
}
