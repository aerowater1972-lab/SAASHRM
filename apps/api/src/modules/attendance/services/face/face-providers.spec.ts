import { MockFaceProvider } from './mock-face.provider';
import { HttpFaceProvider } from './http-face.provider';

const REQ = (frames: string[]) => ({
  tenantId: 't',
  employeeId: 'e',
  purpose: 'ENROLL' as const,
  frames: frames.map((data, i) => ({ data, at: 1000 + i })),
});

describe('MockFaceProvider', () => {
  const provider = new MockFaceProvider(128, 3, 0.9);

  it('menolak bila frame < minimum', async () => {
    const res = await provider.assess(REQ(['a', 'b']));
    expect(res.live).toBe(false);
    expect(res.embedding).toBeNull();
  });

  it('frame cukup → live + embedding 128-d L2-normalized deterministik', async () => {
    const res = await provider.assess(REQ(['a', 'b', 'c']));
    expect(res.live).toBe(true);
    expect(res.embedding).toHaveLength(128);
    const norm = Math.sqrt((res.embedding as number[]).reduce((s, v) => s + v * v, 0));
    expect(norm).toBeCloseTo(1, 5);
    // Deterministik: frame sama → embedding sama.
    const again = await provider.assess(REQ(['a', 'b', 'c']));
    expect(again.embedding).toEqual(res.embedding);
  });

  it('strip prefix data-URL sebelum hash', async () => {
    const a = await provider.assess(REQ(['data:image/jpeg;base64,ZZZ', 'b', 'c']));
    const b = await provider.assess(REQ(['ZZZ', 'b', 'c']));
    expect(a.embedding).toEqual(b.embedding);
  });
});

describe('HttpFaceProvider', () => {
  const cfg = {
    baseUrl: 'https://vendor.example',
    apiKey: 'key',
    authHeaderName: 'Authorization',
    authScheme: 'Bearer ',
    livenessPath: '/liveness',
    minScore: 0.7,
    embeddingDim: 128,
  };
  const unitVec = (dim = 128) => Array.from({ length: dim }, (_, i) => (i === 0 ? 1 : 0));

  afterEach(() => jest.restoreAllMocks());

  it('memetakan respons live+embedding dari vendor', async () => {
    jest.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      text: async () => JSON.stringify({ live: true, score: 0.97, embedding: unitVec() }),
    } as any);
    const p = new HttpFaceProvider(cfg);
    const res = await p.assess(REQ(['a', 'b', 'c']));
    expect(res.live).toBe(true);
    expect(res.score).toBe(0.97);
    expect(res.embedding).toHaveLength(128);
  });

  it('vendor menolak (live=false) → live=false, tanpa embedding', async () => {
    jest.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      text: async () => JSON.stringify({ live: false, score: 0.1, reason: 'spoof' }),
    } as any);
    const p = new HttpFaceProvider(cfg);
    const res = await p.assess(REQ(['a', 'b', 'c']));
    expect(res.live).toBe(false);
    expect(res.embedding).toBeNull();
  });

  it('kegagalan transport → tidak melempar, live=false (fail-closed)', async () => {
    jest.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('network down'));
    const p = new HttpFaceProvider(cfg);
    const res = await p.assess(REQ(['a', 'b', 'c']));
    expect(res.live).toBe(false);
    expect(res.reason).toContain('network down');
  });

  it('mewajibkan https pada baseUrl', async () => {
    const fetchSpy = jest.spyOn(globalThis, 'fetch');
    const p = new HttpFaceProvider({ ...cfg, baseUrl: 'http://insecure.example' });
    const res = await p.assess(REQ(['a', 'b', 'c']));
    expect(res.live).toBe(false);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('embedding dimensi salah dari vendor diabaikan (null)', async () => {
    jest.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      text: async () => JSON.stringify({ live: true, score: 0.9, embedding: [1, 2, 3] }),
    } as any);
    const p = new HttpFaceProvider(cfg);
    const res = await p.assess(REQ(['a', 'b', 'c']));
    expect(res.live).toBe(true);
    expect(res.embedding).toBeNull();
  });
});
