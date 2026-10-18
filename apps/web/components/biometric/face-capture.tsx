'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import * as faceapi from 'face-api.js';
import { Camera, RotateCcw, X, ScanFace } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { extractFaceEmbedding, ensureFaceModels } from '@/lib/utils/face-embedding';
import {
  createLivenessChallenge,
  verifyLiveness,
  type LivenessAction,
  type FacePurpose,
} from '@/lib/api/biometric';
import { isFacePipelineEnabled, runServerFacePipeline } from '@/lib/utils/face-pipeline';

interface FaceCaptureProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCapture: (result: { photo: string; embedding: number[]; livenessToken?: string }) => void;
  title?: string;
  /** Alur liveness challenge (BLINK/TURN_HEAD) sebelum capture — wajib saat enrollment. */
  requireLiveness?: boolean;
  /**
   * Tujuan sesi pipeline server-side (P0 batch 2): ENROLL, VERIFY, CLOCK_IN, CLOCK_OUT.
   * Dipakai hanya saat pipeline aktif (FACE_PROVIDER != off di server); bila tidak
   * disediakan, default 'VERIFY'.
   */
  facePurpose?: FacePurpose;
}

type Challenge = { challengeId: string; actions: LivenessAction[] };

const ACTION_LABEL: Record<LivenessAction, string> = {
  BLINK: 'Kedipkan mata Anda sekali',
  TURN_HEAD: 'Putar kepala perlahan ke kiri atau kanan',
};

const dist = (a: { x: number; y: number }, b: { x: number; y: number }) =>
  Math.hypot(a.x - b.x, a.y - b.y);

/** Tunggu sampai <video> benar-benar siap (stream aktif & punya dimensi). */
function waitForVideoReady(
  getVideo: () => HTMLVideoElement | null,
  isCancelled: () => boolean,
  timeoutMs = 6000,
): Promise<HTMLVideoElement | null> {
  return new Promise((resolve) => {
    const started = Date.now();
    const tick = () => {
      if (isCancelled()) return resolve(null);
      const v = getVideo();
      if (v && v.readyState >= 2 && v.videoWidth > 0) return resolve(v);
      if (Date.now() - started > timeoutMs) return resolve(null);
      setTimeout(tick, 100);
    };
    tick();
  });
}

/** Eye aspect ratio dari landmark 68-point (indeks per model face-api). */
function eyeAspectRatio(positions: { x: number; y: number }[], idx: number[]): number {
  const [p1, p2, p3, p4, p5, p6] = idx.map((i) => positions[i]);
  const vertical = dist(p2, p6) + dist(p3, p5);
  const horizontal = 2 * dist(p1, p4);
  return horizontal > 0 ? vertical / horizontal : 1;
}

export function FaceCapture({
  open,
  onOpenChange,
  onCapture,
  title = 'Ambil Wajah',
  requireLiveness = false,
  facePurpose = 'VERIFY',
}: FaceCaptureProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [captured, setCaptured] = useState<{ photo: string; embedding: number[] } | null>(null);
  // Model wajah (~7MB) diunduh lazy saat pertama kali — tampilkan status
  // agar tidak terlihat macet di koneksi seluler lambat.
  const [processing, setProcessing] = useState(false);
  // Determinate download % while face models stream in (null = indeterminate).
  const [progressPct, setProgressPct] = useState<number | null>(null);

  // ——— Liveness challenge state ———
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  const [actionIndex, setActionIndex] = useState(0);
  const [livenessToken, setLivenessToken] = useState<string | null>(null);
  const [livenessBusy, setLivenessBusy] = useState(false);
  const challengeRef = useRef<Challenge | null>(null);
  const actionIndexRef = useRef(0);
  const livenessTokenRef = useRef<string | null>(null);
  const busyRef = useRef(false);
  const eyesClosedRef = useRef(false);
  const eventsRef = useRef<Array<{ action: LivenessAction; at: number }>>([]);
  const loopRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // ——— Server-side face pipeline (P0 batch 2) ———
  // serverMode: null = belum dicek; true = server yang menilai liveness (FACE_PROVIDER
  // != off); false = alur liveness client legacy. serverBusy = pipeline sedang berjalan;
  // serverFailed = pipeline gagal (hentikan auto-retry; sediakan tombol coba lagi).
  const [serverMode, setServerMode] = useState<boolean | null>(null);
  const [serverBusy, setServerBusy] = useState(false);
  const [serverFailed, setServerFailed] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  // Bump untuk memicu ulang pipeline saat user menekan "Coba lagi".
  const [serverAttempt, setServerAttempt] = useState(0);

  const stopLoop = useCallback(() => {
    if (loopRef.current) {
      clearInterval(loopRef.current);
      loopRef.current = null;
    }
  }, []);

  const completeAction = useCallback(
    async (action: LivenessAction) => {
      const ch = challengeRef.current;
      if (!ch || livenessTokenRef.current || busyRef.current) return;
      if (ch.actions[actionIndexRef.current] !== action) return;
      eventsRef.current.push({ action, at: Date.now() });
      const next = actionIndexRef.current + 1;
      actionIndexRef.current = next;
      setActionIndex(next);
      if (next < ch.actions.length) return;

      busyRef.current = true;
      setLivenessBusy(true);
      try {
        const res = await verifyLiveness({ challengeId: ch.challengeId, events: eventsRef.current });
        livenessTokenRef.current = res.token;
        setLivenessToken(res.token);
        stopLoop();
      } catch {
        // Challenge gagal (mis. terlalu cepat) — minta challenge baru.
        eventsRef.current = [];
        actionIndexRef.current = 0;
        setActionIndex(0);
        try {
          const fresh = await createLivenessChallenge();
          const nextCh: Challenge = { challengeId: fresh.challengeId, actions: fresh.actions };
          setChallenge(nextCh);
          challengeRef.current = nextCh;
        } catch {
          setError('Liveness gagal — coba lagi');
          stopLoop();
        }
      } finally {
        busyRef.current = false;
        setLivenessBusy(false);
      }
    },
    [stopLoop],
  );

  /** Evaluasi gesture liveness dari landmark: EAR (blink) + offset hidung (turn head). */
  const evaluateGesture = useCallback(
    (positions: { x: number; y: number }[]) => {
      const ch = challengeRef.current;
      const expected = ch?.actions[actionIndexRef.current];
      if (!expected || busyRef.current || livenessTokenRef.current) return;

      if (expected === 'BLINK') {
        const earL = eyeAspectRatio(positions, [36, 37, 38, 39, 40, 41]);
        const earR = eyeAspectRatio(positions, [42, 43, 44, 45, 46, 47]);
        if (earL < 0.2 || earR < 0.2) {
          eyesClosedRef.current = true;
        } else if (eyesClosedRef.current && earL > 0.22 && earR > 0.22) {
          eyesClosedRef.current = false;
          void completeAction('BLINK');
        }
      } else if (expected === 'TURN_HEAD') {
        const nose = positions[30];
        const eyeL = positions[36];
        const eyeR = positions[45];
        const interocular = Math.max(dist(eyeL, eyeR), 1);
        const offset = (nose.x - (eyeL.x + eyeR.x) / 2) / interocular;
        if (Math.abs(offset) > 0.15) {
          void completeAction('TURN_HEAD');
        }
      }
    },
    [completeAction],
  );

  useEffect(() => {
    if (!open) {
      stopLoop();
      return;
    }
    setCaptured(null);
    setError(null);
    setProgressPct(null);
    setLivenessToken(null);
    livenessTokenRef.current = null;
    eventsRef.current = [];
    actionIndexRef.current = 0;
    setActionIndex(0);
    setServerMode(null);
    setServerBusy(false);
    setServerFailed(false);
    setServerError(null);
    setServerAttempt(0);

    let cancelled = false;
    navigator.mediaDevices
      ?.getUserMedia({ video: { facingMode: 'user', width: 480, height: 480 }, audio: false })
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => undefined);
        }
      })
      .catch(() => setError('Tidak dapat mengakses kamera. Izinkan akses kamera di browser.'));

    return () => {
      cancelled = true;
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    };
  }, [open, stopLoop]);

  // Ambil tantangan liveness saat modal dibuka (jika diminta).
  // P0 batch 2: bila pipeline server-side aktif (FACE_PROVIDER != off), liveness
  // dinilai SERVER lewat `runServerFacePipeline` — alur gesture client dilewati.
  useEffect(() => {
    if (!open || !requireLiveness) return;
    let cancelled = false;
    (async () => {
      const ok = await ensureFaceModels();
      if (!ok && !cancelled) {
        setError('Gagal memuat model wajah untuk liveness. Coba muat ulang halaman.');
        return;
      }
      // Deteksi mode pipeline server (gagal cek → jatuh ke alur client legacy).
      let enabled = false;
      try {
        enabled = await isFacePipelineEnabled();
      } catch {
        enabled = false;
      }
      if (cancelled) return;
      setServerMode(enabled);
      if (enabled) return; // pipeline server dijalankan di efek terpisah

      try {
        const res = await createLivenessChallenge();
        if (cancelled) return;
        const ch: Challenge = { challengeId: res.challengeId, actions: res.actions };
        setChallenge(ch);
        challengeRef.current = ch;
      } catch {
        if (!cancelled) setError('Gagal memuat tantangan liveness');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, requireLiveness]);

  // Pipeline server-side: tunggu video siap, unggah frame, ambil token server-verified.
  // Berjalan sekali per percobaan; `serverAttempt` dipakai untuk "Coba lagi".
  useEffect(() => {
    if (!open || !requireLiveness || serverMode !== true) return;
    if (livenessToken) return; // sudah dapat token
    let cancelled = false;
    (async () => {
      setServerBusy(true);
      setServerError(null);
      setServerFailed(false);
      try {
        const video = await waitForVideoReady(() => videoRef.current, () => cancelled);
        if (cancelled) return;
        if (!video) {
          setServerError('Kamera belum siap. Pastikan izin kamera diberikan, lalu coba lagi.');
          setServerFailed(true);
          return;
        }
        const res = await runServerFacePipeline(video, facePurpose);
        if (cancelled) return;
        livenessTokenRef.current = res.livenessToken;
        setLivenessToken(res.livenessToken);
      } catch (e) {
        if (!cancelled) {
          setServerError(
            e instanceof Error ? e.message : 'Verifikasi liveness gagal — coba lagi',
          );
          setServerFailed(true);
        }
      } finally {
        if (!cancelled) setServerBusy(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, requireLiveness, serverMode, livenessToken, facePurpose, serverAttempt]);

  // Loop deteksi landmark kontinu selama tantangan belum selesai.
  useEffect(() => {
    if (!open || !requireLiveness || !challenge || livenessToken) return;
    const run = async () => {
      if (busyRef.current || livenessTokenRef.current) return;
      const video = videoRef.current;
      if (!video || video.readyState < 2 || video.videoWidth === 0) return;
      try {
        const det = await faceapi
          .detectSingleFace(
            video,
            new faceapi.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.5 }),
          )
          .withFaceLandmarks();
        if (det) evaluateGesture(det.landmarks.positions);
      } catch {
        // frame gagal — coba lagi di tick berikutnya
      }
    };
    loopRef.current = setInterval(run, 200);
    return () => {
      if (loopRef.current) clearInterval(loopRef.current);
      loopRef.current = null;
    };
  }, [open, requireLiveness, challenge, livenessToken, evaluateGesture]);

  const handleCapture = async () => {
    const video = videoRef.current;
    if (!video || processing) return;

    setProcessing(true);
    setProgressPct(null);
    setError(null);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth || 480;
      canvas.height = video.videoHeight || 480;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

      const photo = canvas.toDataURL('image/jpeg', 0.7);
      const result = await extractFaceEmbedding(canvas, (p) => {
        setProgressPct(p.percent);
      });
      if (!result.ok) {
        const msg =
          result.reason === 'no-face'
            ? 'Wajah tidak terdeteksi. Pastikan wajah terlihat jelas di kamera.'
            : 'Gagal memuat model wajah. Coba muat ulang halaman.';
        setError(msg);
        return;
      }
      setCaptured({ photo, embedding: result.embedding });
    } finally {
      setProcessing(false);
    }
  };

  const handleRetake = () => {
    setCaptured(null);
  };

  const handleConfirm = () => {
    if (captured) {
      onCapture({ ...captured, livenessToken: livenessTokenRef.current ?? undefined });
    }
  };

  const livenessDone = !requireLiveness || !!livenessToken;
  const currentAction =
    requireLiveness && challenge && !livenessDone
      ? challenge.actions[Math.min(actionIndex, challenge.actions.length - 1)]
      : null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Camera className="h-4 w-4" /> {title}
          </DialogTitle>
        </DialogHeader>

        <div className="relative aspect-square w-full overflow-hidden rounded-lg bg-black">
          {!captured ? (
            <video ref={videoRef} className="h-full w-full object-cover" muted playsInline />
          ) : (
            <img src={captured.photo} alt="captured" className="h-full w-full object-cover" />
          )}
          {error && (
            <div className="absolute inset-0 flex justify-center bg-black/70 p-4 text-center text-xs text-white">
              {error}
            </div>
          )}
        </div>

        {/* Instruksi tantangan liveness */}
        {requireLiveness && (
          <div className="flex items-center gap-2 rounded-md border p-2 text-xs" aria-live="polite">
            <ScanFace className="h-4 w-4 shrink-0 text-muted-foreground" />
            {serverMode ? (
              serverFailed ? (
                <div className="flex w-full items-center justify-between gap-2">
                  <span className="text-destructive">{serverError ?? 'Verifikasi liveness gagal.'}</span>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setServerAttempt((n) => n + 1)}
                    disabled={serverBusy}
                  >
                    Coba lagi
                  </Button>
                </div>
              ) : livenessDone ? (
                <span className="text-green-600">Liveness selesai — silakan ambil foto.</span>
              ) : serverBusy ? (
                <span className="text-muted-foreground">Memverifikasi liveness di server…</span>
              ) : (
                <span className="text-muted-foreground">Menyiapkan verifikasi wajah server…</span>
              )
            ) : livenessDone ? (
              <span className="text-green-600">Liveness selesai — silakan ambil foto.</span>
            ) : livenessBusy ? (
              <span className="text-muted-foreground">Memverifikasi gerakan…</span>
            ) : currentAction ? (
              <span>
                <strong>
                  Langkah {actionIndex + 1}/{challenge?.actions.length}:
                </strong>{' '}
                {ACTION_LABEL[currentAction]}
              </span>
            ) : (
              <span className="text-muted-foreground">Menyiapkan tantangan liveness…</span>
            )}
          </div>
        )}

        {!captured ? (
          <div className="space-y-2">
            <Button
              onClick={handleCapture}
              disabled={!!error || processing || !livenessDone}
              className="w-full"
              aria-live="polite"
            >
              <Camera className="mr-2 h-4 w-4" /> {processing ? 'Memproses…' : 'Ambil Foto'}
            </Button>
            {processing && (
              <div
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={progressPct !== null && progressPct >= 0 ? progressPct : undefined}
                aria-label="Mengunduh model wajah"
                className="h-1.5 w-full overflow-hidden rounded-full bg-muted"
              >
                <div
                  className={`h-full rounded-full bg-primary transition-[width] ${progressPct === null || progressPct < 0 ? 'w-1/3 animate-pulse' : ''}`}
                  style={progressPct !== null && progressPct >= 0 ? { width: `${progressPct}%` } : undefined}
                />
              </div>
            )}
            {processing && (
              <p className="text-center text-xs text-muted-foreground" aria-live="polite">
                {progressPct !== null && progressPct >= 0
                  ? `Mengunduh model wajah… ${progressPct}%`
                  : 'Menyiapkan model wajah…'}
              </p>
            )}
          </div>
        ) : (
          <div className="flex gap-2">
            <Button variant="outline" onClick={handleRetake} className="flex-1">
              <RotateCcw className="mr-2 h-4 w-4" /> Ulangi
            </Button>
            <Button onClick={handleConfirm} className="flex-1">
              <X className="mr-2 h-4 w-4" /> Gunakan
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
