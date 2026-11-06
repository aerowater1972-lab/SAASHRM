import { Module } from '@nestjs/common';
// @ts-ignore - Module resolution depends on tsconfig paths configuration
import { BiometricCryptoService } from './biometric-crypto.service';
// @ts-ignore - Module resolution depends on tsconfig paths configuration
import { AWSKmsService } from '../../common/kms/aws-kms.service';

@Module({
  providers: [
    BiometricCryptoService,
    AWSKmsService,
  ],
  exports: [
    BiometricCryptoService,
    AWSKmsService,
  ],
})
export class BiometricsModule {}