import { Module } from '@nestjs/common';
import { BiometricCryptoService } from './biometric-crypto.service';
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