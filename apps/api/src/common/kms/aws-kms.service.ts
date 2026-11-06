import { Injectable, Logger } from '@nestjs/common';
import { KMSClient } from '@aws-sdk/client-kms';
import { KMS_KEY_ID } from './kms.constants';

@Injectable()
export class AWSKmsService {
  private readonly kmsClient: KMSClient;
  private readonly logger = new Logger(AWSKmsService.name);

  constructor() {
    this.kmsClient = new KMSClient({
      region: 'ap-southeast-1',
    });
  }

  /**
   * Unwrap/decrypt a Data Encryption Key (DEK) using KMS
   * @param encryptedDEK The encrypted DEK from the database (Buffer)
   * @returns The unwrapped DEK (Buffer)
   */
  async unwrapDataKey(encryptedDEK: Buffer): Promise<Buffer> {
    try {
      // @ts-ignore - SDK type version mismatch
      const result: any = await this.kmsClient.send({
        // @ts-ignore - SDK type version mismatch
        OperationName: 'UnwrapKey',
        KeyId: KMS_KEY_ID,
        CiphertextBlob: encryptedDEK,
        KeySpec: 'AES_256',
      });

      const unwrappedKey = result.Plaintext;
      if (!unwrappedKey) {
        throw new Error('No plaintext key returned from KMS');
      }

      this.logger.debug(
        `Successfully unwrapped DEK from KMS keyId=${KMS_KEY_ID}, key length=${unwrappedKey.length} bytes`,
      );

      return Buffer.from(unwrappedKey);
    } catch (error) {
      this.logger.error(
        `Failed to unwrap DEK from KMS: ${error instanceof Error ? error.message : String(error)}`,
      );
      throw new Error(`KMS unwrap failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  /**
   * Generate a new Data Encryption Key (DEK) from KMS
   * @returns Object containing the plaintext DEK and its encrypted version
   */
  async generateDataKey(): Promise<{ plaintextDEK: Buffer; encryptedDEK: Buffer; keyId: string; keyVersionId: string }> {
    try {
      // @ts-ignore - SDK type version mismatch
      const result: any = await this.kmsClient.send({
        // @ts-ignore - SDK type version mismatch
        OperationName: 'GenerateDataKey',
        KeyId: KMS_KEY_ID,
        KeySpec: 'AES_256',
      });

      const plaintextDEK = result.Plaintext;
      const encryptedDEK = result.CiphertextBlob;
      const keyId = result.KeyId;
      const keyVersionId = result.KeyVersionId;

      if (!plaintextDEK) {
        throw new Error('No plaintext key returned from KMS');
      }

      this.logger.debug(
        `Generated new DEK from KMS, plaintext length=${plaintextDEK.length} bytes`,
      );

      return {
        plaintextDEK: Buffer.from(plaintextDEK),
        encryptedDEK: Buffer.from(encryptedDEK),
        keyId: keyId,
        keyVersionId: keyVersionId,
      };
    } catch (error) {
      this.logger.error(
        `Failed to generate data key from KMS: ${error instanceof Error ? error.message : String(error)}`,
      );
      throw new Error(`KMS generate data key failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  /**
   * Encrypt a biometric template using a DEK wrapped by KMS
   * @param templateBuffer Raw biometric template buffer
   * @param encryptedDEK Encrypted DEK from KMS (stored in DB)
   * @returns Encrypted biometric template { iv, encryptedTemplate, authTag }
   */
  async encryptWithKms(templateBuffer: Buffer, encryptedDEK: Buffer): Promise<{
    iv: Buffer;
    encryptedTemplate: Buffer;
    authTag: Buffer;
  }> {
    try {
      const dek = await this.unwrapDataKey(encryptedDEK);

      const iv = require('crypto').randomBytes(12); // 12 bytes for GCM

      const cipher = require('crypto').createCipheriv('aes-256-gcm', dek, iv);

      let encrypted = Buffer.concat([cipher.update(templateBuffer), cipher.final()]);
      const authTag = Buffer.from(cipher.getAuthTag());

      return {
        iv,
        encryptedTemplate: encrypted,
        authTag,
      };
    } catch (error) {
      this.logger.error(`Failed to encrypt biometric template with KMS: ${error instanceof Error ? error.message : String(error)}`);
      throw new Error(`KMS encryption failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  /**
   * Decrypt a biometric template that was encrypted with KMS-wrapped DEK
   * @param iv Initialization vector
   * @param encryptedTemplate Encrypted biometric template
   * @param authTag GCM authentication tag
   * @param encryptedDEK Encrypted DEK from KMS (stored in DB)
   * @returns Decrypted raw biometric template buffer
   */
  async decryptWithKms(
    iv: Buffer,
    encryptedTemplate: Buffer,
    authTag: Buffer,
    encryptedDEK: Buffer,
  ): Promise<Buffer> {
    try {
      const dek = await this.unwrapDataKey(encryptedDEK);

      const decipher = require('crypto').createDecipheriv('aes-256-gcm', dek, iv);
      // @ts-ignore - setAuthTag method type
      ;(decipher as any).setAuthTag(authTag);

      let decrypted = Buffer.concat([decipher.update(encryptedTemplate), decipher.final()]);

      return decrypted;
    } catch (error) {
      this.logger.error(`Failed to decrypt biometric template with KMS: ${error instanceof Error ? error.message : String(error)}`);
      throw new Error(`KMS decryption failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
}