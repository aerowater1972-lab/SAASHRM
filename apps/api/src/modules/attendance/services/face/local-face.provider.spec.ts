import { LocalFaceProvider } from './local-face.provider';
import { MockFaceProvider } from './mock-face.provider';

const frames = (datas: string[]) => ({
  tenantId: 't',
  employeeId: 'e',
  purpose: 'ENROLL' as const,
  frames: datas.map((data, i) => ({ data, at: 1000 + i })),
});

// Payload base64 sintetis yang cukup panjang + berbeda antar frame.
const synth = (seed: string, len = 400) =>
  Array.from({ length: len }, (_, i) => String.fromCharCode(65 + ((seed.charCodeAt(i % seed.length) + i * 7) % 60))).join('');

describe('LocalFaceProvider (liveness lokal tanpa vendor)', () => {
  const provider = new LocalFaceProvider(128, 3, 0.7);

  it('frame identik berulang → ditolak sebagai photo-spoof', async () => {
    const same = synth('photo-statis');
    const res = await provider.assess(frames([same, same, same]));
    expect(res.live).toBe(false);
    expect(res.embedding).toBeNull();
    expect(res.reason).toMatch(/identik|foto/i);
  });

  it('frame hidup bervariasi → live + embedding ternormalisasi', async () => {
    const res = await provider.assess(frames([synth('gerak-a'), synth('gerak-b-beda'), synth('gerak-c-lain')]));
    expect(res.live).toBe(true);
    expect(res.embedding).toHaveLength(128);
    const norm = Math.sqrt((res.embedding as number[]).reduce((s, v) => s + v * v, 0));
    expect(norm).toBeCloseTo(1, 5);
  });

  it('frame kosong → ditolak dengan pesan ramah', async () => {
    const res = await provider.assess(frames(['', '', '']));
    expect(res.live).toBe(false);
    expect(res.reason).toBeTruthy();
  });

  it('tidak pernah melempar untuk input rusak', async () => {
    await expect(provider.assess(frames([]))).resolves.toMatchObject({ live: false });
  });
});

describe('Factory default (FACE_PROVIDER unset)', () => {
  it('default ke local, bukan off — liveness berjalan otomatis', async () => {
    const { createFaceProvider } = await import('./face-provider.factory');
    const config = { get: jest.fn((key: string, def?: any) => def) } as any;
    const p = createFaceProvider(config);
    expect(p.name).toBe('local-heuristic');
    expect(p.configured).toBe(true);
  });

  it('FACE_PROVIDER=mock tetap menghasilkan mock (dev/test)', async () => {
    const { createFaceProvider } = await import('./face-provider.factory');
    const config = { get: jest.fn((key: string, def?: any) => (key === 'FACE_PROVIDER' ? 'mock' : def)) } as any;
    const p = createFaceProvider(config);
    expect(p).toBeInstanceOf(MockFaceProvider);
  });
});
