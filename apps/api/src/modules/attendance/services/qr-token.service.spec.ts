import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { QrTokenService } from './qr-token.service';

describe('QrTokenService', () => {
  let service: QrTokenService;

  const mockConfig = {
    get: jest.fn((key: string, defaultValue?: any) => defaultValue),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        QrTokenService,
        { provide: ConfigService, useValue: mockConfig },
      ],
    }).compile();

    service = module.get<QrTokenService>(QrTokenService);
  });

  describe('issue', () => {
    it('mengembalikan token berformat window.hmac, expiresAt di masa depan', () => {
      const issued = service.issue('tenant-a');
      expect(issued.token).toMatch(/^\d+\.[0-9a-f]+$/);
      expect(issued.window).toBe(Math.floor(Date.now() / issued.intervalMs));
      expect(new Date(issued.expiresAt).getTime()).toBeGreaterThan(Date.now());
    });

    it('token tenant berbeda menghasilkan signature berbeda', () => {
      const a = service.issue('tenant-a');
      const b = service.issue('tenant-b');
      expect(a.token).not.toBe(b.token);
    });
  });

  describe('consume', () => {
    it('menerima token yang baru di-issue (tenant sama)', () => {
      const { token } = service.issue('tenant-a');
      expect(() => service.consume('tenant-a', 'emp-1', token)).not.toThrow();
    });

    it('menolak ketika token tidak dibawa (method QR tanpa qrToken)', () => {
      expect(() => service.consume('tenant-a', 'emp-1')).toThrow(ForbiddenException);
    });

    it('menolak signature yang dimanipulasi', () => {
      const { token } = service.issue('tenant-a');
      const tampered = token.replace(/\.[0-9a-f]+$/, '.deadbeef');
      expect(() => service.consume('tenant-a', 'emp-1', tampered)).toThrow(UnauthorizedException);
    });

    it('menolak token tenant lain', () => {
      const { token } = service.issue('tenant-a');
      expect(() => service.consume('tenant-b', 'emp-1', token)).toThrow(UnauthorizedException);
    });

    it('menolak token jendela lama (kedaluwarsa)', () => {
      const stale = `${Math.floor(Date.now() / 120_000) - 5}.${'0'.repeat(64)}`;
      expect(() => service.consume('tenant-a', 'emp-1', stale)).toThrow(UnauthorizedException);
    });

    it('single-use: karyawan yang sama tidak bisa memakai token dua kali', () => {
      const { token } = service.issue('tenant-a');
      service.consume('tenant-a', 'emp-1', token);
      expect(() => service.consume('tenant-a', 'emp-1', token)).toThrow(ForbiddenException);
    });

    it('karyawan berbeda boleh memakai token QR yang sama (kiosk bersama)', () => {
      const { token } = service.issue('tenant-a');
      service.consume('tenant-a', 'emp-1', token);
      expect(() => service.consume('tenant-a', 'emp-2', token)).not.toThrow();
    });
  });

  describe('toDataUrl', () => {
    it('merender data URL SVG dari token', async () => {
      const { token } = service.issue('tenant-a');
      const dataUrl = await service.toDataUrl(token);
      expect(dataUrl).toMatch(/^data:image\/svg\+xml;base64,/);
    });
  });
});
