'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  useOvertimeRequests,
  useCreateOvertimeRequest,
} from '@/lib/hooks/ess';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { ErrorState, EmptyState, PageSkeleton } from '@/components/ui/data-states';
import {
  ArrowLeft,
  Clock,
  CalendarDays,
  Wallet,
  User,
  Bell,
  Plus,
  Loader2,
  ChevronRight,
  Timer,
} from 'lucide-react';

const bottomNav = [
  { href: '/ess', label: 'Home', icon: Clock },
  { href: '/ess/leave', label: 'Cuti', icon: CalendarDays },
  { href: '/ess/expense', label: 'Klaim', icon: Wallet },
  { href: '/ess/overtime', label: 'Lembur', icon: Timer },
  { href: '/ess/profile', label: 'Profil', icon: User },
  { href: '/ess/notifications', label: 'Notif', icon: Bell },
];

const statusConfig: Record<string, { label: string; variant: 'warning' | 'success' | 'destructive' | 'secondary' }> = {
  PENDING: { label: 'Menunggu', variant: 'warning' },
  APPROVED: { label: 'Disetujui', variant: 'success' },
  REJECTED: { label: 'Ditolak', variant: 'destructive' },
  CANCELLED: { label: 'Dibatalkan', variant: 'secondary' },
};

function formatDate(value?: string): string {
  if (!value) return '-';
  return new Date(value).toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

export default function EssOvertimePage() {
  const today = new Date().toISOString().split('T')[0];
  const pathname = usePathname();
  const { data, isLoading, error, refetch } = useOvertimeRequests({ startDate: today, endDate: today });
  const createMut = useCreateOvertimeRequest();

  const requests = (data as any) || [];

  const [open, setOpen] = useState(false);

  return (
    <div className="mx-auto max-w-md pb-20">
      {/* Header */}
      <Card className="rounded-none border-x-0 border-t-0 p-4 shadow-none">
        <div className="flex items-center gap-3">
          <Link href="/ess" className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-accent">
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <h1 className="text-xl font-bold">Lembur</h1>
        </div>
      </Card>

      {/* Action */}
      <div className="px-4 py-3">
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button className="w-full">
              <Plus className="mr-2 h-4 w-4" />
              Ajukan Lembur
            </Button>
          </DialogTrigger>
          <DialogContent className="max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Ajukan Pengajuan Lembur</DialogTitle>
            </DialogHeader>
            <form>
              <div className="space-y-3 p-4">
                <div className="space-y-1">
                  <Label htmlFor="overtime-date">Tanggal</Label>
                  <Input id="overtime-date" type="date" defaultValue={today} />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="overtime-start">Waktu Mulai</Label>
                  <Input id="overtime-start" type="time" defaultValue="17:00" />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="overtime-end">Waktu Selesai</Label>
                  <Input id="overtime-end" type="time" defaultValue="20:00" />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="overtime-reason">Alasan</Label>
                  <textarea
                    id="overtime-reason"
                    rows={3}
                    placeholder="Alasan lembur"
                    className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                  />
                </div>
              </div>
              <div className="flex gap-2 pt-2">
                <Button type="button" variant="outline" className="flex-1" onClick={() => setOpen(false)}>
                  Batal
                </Button>
                <Button type="submit" className="flex-1" disabled={createMut.isPending}>
                  {createMut.isPending ? 'Mengirim...' : 'Kirim'}
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      {/* Requests List */}
      <div className="px-4 py-3">
        <h2 className="text-sm font-semibold mb-3">Pengajuan Saya</h2>
        {isLoading ? (
          <PageSkeleton />
        ) : error ? (
          <ErrorState onRetry={() => refetch()} />
        ) : requests.length === 0 ? (
          <EmptyState title="Belum ada pengajuan lembur" description="Mulai mengajukan lembur dengan menekan tombol di atas." />
        ) : (
          <div className="space-y-2">
            {requests.map((r: any) => (
              <Card key={r.id} className="p-3">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-medium">{formatDate(r.date)}</span>
                  <Badge variant={statusConfig[r.status]?.variant ?? 'secondary'}>{statusConfig[r.status]?.label ?? r.status}</Badge>
                </div>
                <div className="flex justify-between text-xs text-muted-foreground mb-1">
                  <span>{r.startTime?.slice(0, 5) ?? '-'} — {r.endTime?.slice(0, 5) ?? '-'}</span>
                  <span>{r.totalMinutes ?? 0} menit</span>
                </div>
                <p className="text-xs">{r.reason ?? '-'}</p>
              </Card>
            ))}
          </div>
        )}
      </div>

      {/* Bottom Navigation */}
      <div className="fixed inset-x-0 bottom-0 mx-auto max-w-md border-t bg-background">
        <div className="flex justify-around py-2">
          {bottomNav.map((item) => (
            <Link key={item.label} href={item.href}>
              <div className={`flex flex-col items-center gap-0.5 px-3 py-1 ${pathname === item.href ? 'text-primary' : 'text-muted-foreground'}`}>
                <item.icon className="h-5 w-5" />
                <span className="text-[10px]">{item.label}</span>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}