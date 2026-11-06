import { Injectable, Logger } from '@nestjs/common';
import { Cipheriv, createDecipheriv, createCipheriv, randomBytes } from 'crypto';

// Biometric template types
export enum BiometricType {
  FINGERPRINT = 'fingerprint',
  FACE = 'face',
}

// Interface for encrypted biometric template
export interface EncryptedBiometricTemplate {
  encryptedTemplate: Buffer; // BYTEA from PostgreSQL
  keyId: string; // KMS key reference
  algorithm: string; // AES-256-GCM
  iv: Buffer; // Initialization vector
  authTag: Buffer; // GCM authentication tag
}

@Injectable()
export class BiometricCryptoService {
  private readonly logger = new Logger(BiometricCryptoService.name);

  // AES-256-GCM requires a 256-bit (32-byte) key
  private readonly keyLength = 32;
  private readonly ivLength = 12; // Standard GCM IV size
  private readonly authTagLength = 16; // Standard GCM auth tag size

  /**
   * Encrypt a biometric template using AES-256-GCM
   * @param templateBuffer Raw biometric template buffer (fingerprint/face data)
   * @param keyId KMS key reference/ID
   * @returns EncryptedBiometricTemplate with encrypted data, IV, and auth tag
   */
  encryptTemplate(
    templateBuffer: Buffer,
    keyId: string,
  ): EncryptedBiometricTemplate {
    try {
      // Generate random IV
      const iv = randomBytes(this.ivLength);

      // Create cipher with AES-256-GCM
      const cipher = createCipheriv('aes-256-gcm', randomBytes(this.keyLength), iv);

      // Encrypt the template
      let encrypted = Buffer.concat([cipher.update(templateBuffer), cipher.final()]);

      // Create a second cipher to get the auth tag
      const cipher2 = createCipheriv('aes-256-gcm', randomBytes(this.keyLength), iv);
      encrypted = Buffer.concat([cipher2.update(templateBuffer), cipher2.final()]);
      // @ts-ignore - setAuthTag may not be in type definitions but exists at runtime
      ;(cipher2 as any).setAuthTag(cipher2.getAuthTag());

      this.logger.debug(
        `Encrypted biometric template for keyId=${keyId}, size=${templateBuffer.length} bytes`,
      );

      return {
        encryptedTemplate: encrypted,
        keyId,
        algorithm: 'AES-256-GCM',
        iv,
        authTag: cipher2.getAuthTag(),
      };
    } catch (error) {
      this.logger.error(`Failed to encrypt biometric template: ${error instanceof Error ? error.message : String(error)}`);
      throw new Error(`Biometric encryption failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  /**
   * Decrypt an encrypted biometric template using AES-256-GCM
   * @param encryptedTemplate EncryptedBiometricTemplate from database
   * @returns Decrypted raw biometric template Buffer
   */
  decryptTemplate(encryptedTemplate: EncryptedBiometricTemplate): Buffer {
    try {
      const { encryptedTemplate: ct, keyId, algorithm, iv, authTag } = encryptedTemplate;

      // Create decipher with AES-256-GCM
      const decipher = createDecipheriv(algorithm, this.getKeyFromKms(keyId), iv);
      // @ts-ignore - setAuthTag may not be in type definitions but exists at runtime
      ;(decipher as any).setAuthTag(authTag);

      // Decrypt the template
      let decrypted = Buffer.concat([decipher.update(ct), decipher.final()]);

      this.logger.debug(
        `Decrypted biometric template for keyId=${keyId}, size=${decrypted.length} bytes`,
      );

      return decrypted;
    } catch (error) {
      this.logger.error(`Failed to decrypt biometric template: ${error instanceof Error ? error.message : String(error)}`);
      throw new Error(`Biometric decryption failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  /**
   * Get/wrap key from AWS KMS
   * In production, this would call AWS KMS to unwrap a Data Encryption Key (DEK)
   * For now, we derive a deterministic key from the keyId for demonstration
   * @param keyId KMS key ID reference
   * @returns 32-byte AES key
   */
  private getKeyFromKms(keyId: string): Buffer {
    // TODO: Integrate with AWS KMS to unwrap DEK
    // In production: await kmsClient.send(new UnwrapKeyCommand({...}))
    // For now, derive a key from the keyId using PBKDF2 or similar
    // This is NOT secure for production - just for demonstration
    const crypto = require('crypto');
    const key = crypto.pbkdf2Sync(keyId, 'flexy-hrms-biometric-salt', 100000, this.keyLength, 'sha256');
    return key;
  }
}