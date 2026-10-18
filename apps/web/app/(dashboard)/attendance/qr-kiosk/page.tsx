'use client';

import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { QrCode, RefreshCw, Loader2 } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { ErrorState } from '@/components/ui/data-states';
import { fetchAttendanceQrToken } from '@/lib/api/attendance';

/**
 * QR Absensi Kiosk (gap parity G4 audit Talenta — "QR attendance").
 * Menampilkan QR token HMAC yang ber rotasi otomatis; karyawan scan dengan
 * tombol "Scan QR Absensi" di aplikasi mobile. Token single-use per karyawan
 * per jendela — divalidasi server saat clock-in/clock-out method=QR.
 */
export default function AttendanceQrKioskPage() {
  const [remainingSec, setRemainingSec] = useState<number | null>(null);

  const { data, isLoading, isError, error, refetch, isFetching } = useQuery({
    queryKey: ['attendance-qr-token'],
    queryFn: fetchAttendanceQrToken,
    // Refetch 15 detik sebelum token kedaluwarsa (server putar otomatis).
    refetchInterval: (query) => {
      const expiresAt = query.state.data?.expiresAt;
      if (!expiresAt) return 30_000;
      const ms = new Date(expiresAt).getTime() - Date.now() - 15_000;
      return Math.max(5_000, ms);
    },
    refetchIntervalInBackground: true,
  });

  useEffect(() => {
    if (!data?.expiresAt) return;
    const tick = () => {
      const ms = new Date(data.expiresAt).getTime() - Date.now();
      setRemainingSec(ms > 0 ? Math.ceil(ms / 1000) : 0);
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [data?.expiresAt]);

  if (isError) {
    return <ErrorState message={(error as Error)?.message ?? 'Gagal memuat token QR'} />;
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">QR Absensi Kiosk</h1>
        <p className="text-sm text-muted-foreground">
          Tampilkan QR ini di pintu/kantor — karyawan scan dengan aplikasi mobile untuk clock-in/out
        </p>
      </div>

      <Card className="max-w-md mx-auto text-center">
        <CardHeader>
          <CardTitle className="flex items-center justify-center gap-2 text-base">
            <QrCode className="h-4 w-4" /> QR Clock-In/Out
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {isLoading ? (
            <div className="flex justify-center py-10">
              <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
            </div>
          ) : data?.qrDataUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={data.qrDataUrl}
              alt="QR Absensi"
              width={280}
              height={280}
              className="mx-auto rounded-md border"
            />
          ) : (
            <p className="py-10 text-sm text-muted-foreground">QR tidak tersedia</p>
          )}

          {remainingSec != null && (
            <p className="text-sm text-muted-foreground">
              Token berikutnya dalam <span className="font-semibold tabular-nums">{remainingSec}s</span>{' '}
              (rotasi otomatis, sekali pakai per karyawan)
            </p>
          )}

          <Button variant="outline" onClick={() => refetch()} disabled={isFetching}>
            {isFetching ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <RefreshCw className="mr-2 h-4 w-4" />
            )}
            Muat Ulang Sekarang
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
