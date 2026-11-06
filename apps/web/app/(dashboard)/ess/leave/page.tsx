'use client';

import { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  useLeaveRequests,
  useLeaveTypes,
  useCreateLeaveRequest,
  useCancelLeaveRequest,
} from '@/lib/hooks/leave';
import { useEssLeaveBalances } from '@/lib/hooks/ess';
import { leaveRequestSchema, type LeaveRequestInput } from '@/lib/schemas/leave';
import { uploadLeaveDocument } from '@/lib/api/leave';
import type { LeaveRequest, LeaveType, RequestStatus } from '@/lib/types';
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
} from '@/components/ui/dialog';
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from '@/components/ui/select';
import { PageSkeleton, ErrorState, EmptyState } from '@/components/ui/data-states';
import {
  ChevronLeft,
  Clock,
  CalendarDays,
  Wallet,
  User,
  Bell,
  Plus,
  ChevronRight,
  RefreshCw,
  Trash2,
} from 'lucide-react';

const bottomNav = [
  { href: '/ess', label: 'Home', icon: Clock, active: false },
  { href: '/ess/leave', label: 'Cuti', icon: CalendarDays, active: true },
  { href: '/ess/expense', label: 'Klaim', icon: Wallet, active: false },
  { href: '/ess/profile', label: 'Profil', icon: User, active: false },
  { href: '/ess/notifications', label: 'Notif', icon: Bell, active: false },
];

const statusConfig: Record<
  RequestStatus,
  { label: string; variant: 'warning' | 'success' | 'destructive' | 'secondary' }
> = {
  PENDING: { label: 'Menunggu', variant: 'warning' },
  APPROVED: { label: 'Disetujui', variant: 'success' },
  REJECTED: { label: 'Ditolak', variant: 'destructive' },
  CANCELLED: { label: 'Dibatalkan', variant: 'secondary' },
};

function formatDate(value: string): string {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
}

export default function EssLeavePage() {
  const { data, isLoading, error, refetch } = useLeaveRequests();
  const { data: leaveTypes = [] } = useLeaveTypes();
  const { data: balancesData } = useEssLeaveBalances();
  const createLeaveRequest = useCreateLeaveRequest();
  const cancelLeaveRequest = useCancelLeaveRequest();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [formError, setFormError] = useState('');
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [docName, setDocName] = useState('');
  const [docUploading, setDocUploading] = useState(false);

  // Pull-to-refresh state
  const [pullDistance, setPullDistance] = useState(0);
  const [isPulling, setIsPulling] = useState(false);
  const [refreshTriggered, setRefreshTriggered] = useState(false);
  const touchStartRef = useRef<{ y: number; x: number; time: number } | null>(null);
  const pullThreshold = 80;

  const handleTouchStart = (e: React.TouchEvent) => {
    if (window.scrollY === 0) {
      touchStartRef.current = { y: e.touches[0].clientY, x: 0, time: Date.now() };
      setIsPulling(true);
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!touchStartRef.current || !isPulling) return;
    const deltaY = e.touches[0].clientY - touchStartRef.current.y;
    if (deltaY > 0) {
      e.preventDefault();
      const distance = Math.min(deltaY * 0.5, pullThreshold * 1.5);
      setPullDistance(distance);
      if (distance >= pullThreshold) {
        setRefreshTriggered(true);
      }
    }
  };

  const handleTouchEnd = async () => {
    if (!touchStartRef.current || !isPulling) return;
    if (pullDistance >= pullThreshold && refreshTriggered) {
      await refetch();
      // Haptic feedback if available
      if ('vibrate' in navigator) navigator.vibrate(50);
    }
    setPullDistance(0);
    setIsPulling(false);
    setRefreshTriggered(false);
    touchStartRef.current = null;
    // Small delay to allow animation
    setTimeout(() => setRefreshTriggered(false), 300);
  };

  // Swipe to cancel state
  const [swipeOffsets, setSwipeOffsets] = useState<Record<string, number>>({});
  const swipeThreshold = 80;

  const form = useForm<LeaveRequestInput>({
    resolver: zodResolver(leaveRequestSchema),
    defaultValues: { leaveTypeId: '', startDate: '', endDate: '', reason: '', documentUrl: '' },
  });

  async function handleDocChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setDocUploading(true); setFormError('');
    try {
      const res = await uploadLeaveDocument(file);
      form.setValue('documentUrl', res.documentUrl, { shouldValidate: true });
      setDocName(res.fileName || file.name);
    } catch (err) { setFormError(err instanceof Error ? err.message : 'Gagal mengunggah lampiran'); }
    finally { setDocUploading(false); }
  }

  const requests: LeaveRequest[] = data?.data ?? [];

  // P1(g): saldo cuti real-time di halaman ESS. Bentuk item mengikuti
  // LeaveService.getBalances (jatah, terpakai, menunggu, carry, hutang, sisa).
  type BalanceItem = {
    leaveType?: { name?: string; code?: string };
    totalEntitled: number | string;
    totalUsed: number | string;
    totalPending: number | string;
    carryForward: number | string;
    debt?: number | string;
    available?: number | string;
  };
  const balances: BalanceItem[] = Array.isArray(balancesData)
    ? (balancesData as BalanceItem[])
    : Array.isArray((balancesData as any)?.data)
      ? ((balancesData as any).data as BalanceItem[])
      : [];

  async function onSubmit(values: LeaveRequestInput) {
    if (new Date(values.endDate) < new Date(values.startDate)) {
      form.setError('endDate', { message: 'Tanggal selesai harus setelah tanggal mulai' });
      return;
    }
    setFormError('');
    try {
      await createLeaveRequest.mutateAsync(values);
      setDialogOpen(false);
      form.reset({ leaveTypeId: '', startDate: '', endDate: '', reason: '', documentUrl: '' });
      setDocName('');
      refetch();
    } catch (e) {
      setFormError(e instanceof Error ? e.message : 'Gagal mengajukan cuti');
    }
  }

  async function handleCancel(id: string) {
    setCancellingId(id);
    try {
      await cancelLeaveRequest.mutateAsync(id);
      refetch();
    } catch {
      /* ignore */
    } finally {
      setCancellingId(null);
      setSwipeOffsets({});
    }
  }

  const handleSwipeMove = (id: string, deltaX: number) => {
    // Only allow left swipe (negative deltaX)
    if (deltaX < 0) {
      setSwipeOffsets(prev => ({ ...prev, [id]: Math.max(deltaX, -120) }));
    }
  };

  const handleSwipeEnd = (id: string) => {
    const offset = swipeOffsets[id] || 0;
    if (offset <= -swipeThreshold) {
      handleCancel(id);
    } else {
      setSwipeOffsets(prev => ({ ...prev, [id]: 0 }));
    }
  };

  const header = (
    <Card className="rounded-none border-x-0 border-t-0 p-4 shadow-none">
      <div className="flex items-center gap-3">
        <Link
          href="/ess"
          className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-accent"
          aria-label="Kembali"
        >
          <ChevronLeft className="h-5 w-5" />
        </Link>
        <h1 className="text-lg font-bold">Cuti Saya</h1>
      </div>
    </Card>
  );

  const nav = (
    <div className="fixed inset-x-0 bottom-0 mx-auto max-w-md border-t bg-background">
      <div className="flex justify-around py-2">
        {bottomNav.map((item) => (
          <Link key={item.label} href={item.href}>
            <div
              className={`flex flex-col items-center gap-0.5 px-3 py-1 ${
                item.active ? 'text-primary' : 'text-muted-foreground'
              }`}
            >
              <item.icon className="h-5 w-5" />
              <span className="text-[10px]">{item.label}</span>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );

  if (isLoading) {
    return (
      <div className="mx-auto max-w-md pb-20">
        {header}
        <div className="p-4">
          <PageSkeleton />
        </div>
        {nav}
      </div>
    );
  }

  if (error) {
    return (
      <div className="mx-auto max-w-md pb-20">
        {header}
        <div className="p-4">
          <ErrorState onRetry={() => refetch()} />
        </div>
        {nav}
      </div>
    );
  }

  return (
    <div
      className="mx-auto max-w-md pb-20 touch-none"
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      style={{ touchAction: 'pan-y' }}
    >
      {/* Pull-to-refresh indicator */}
      {isPulling && (
        <div
          className="fixed top-0 left-0 right-0 h-12 flex items-center justify-center z-50 pointer-events-none"
          style={{ transform: `translateY(${Math.min(pullDistance, 80)}px)` }}
        >
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <RefreshCw
              className={`h-5 w-5 transition-transform ${
                refreshTriggered ? 'animate-spin' : ''
              }`}
              style={{ transform: `rotate(${Math.min(pullDistance / 80, 1) * 180}deg)` }}
            />
            <span>
              {refreshTriggered
                ? 'Lepaskan untuk refresh'
                : `Tarik ke bawah (${Math.round((pullDistance / 80) * 100)}%)`}
            </span>
          </div>
        </div>
      )}

      <div className="mx-auto max-w-md pb-20">
        {header}

      <div className="px-4 py-4">
        <Button className="w-full gap-2" onClick={() => setDialogOpen(true)}>
          <Plus className="h-4 w-4" />
          Ajukan Cuti
        </Button>
      </div>

      {balances.length > 0 && (
        <div className="space-y-2 px-4 pb-2">
          <h2 className="text-sm font-semibold text-muted-foreground">Saldo Cuti Saya</h2>
          <div className="grid grid-cols-2 gap-2">
            {balances.map((b, idx) => (
              <Card key={`${b.leaveType?.code ?? idx}`} className="p-3">
                <p className="truncate text-xs font-medium text-muted-foreground">
                  {b.leaveType?.name ?? b.leaveType?.code ?? 'Cuti'}
                </p>
                <p className="mt-1 text-2xl font-bold">
                  {Number(b.available ?? b.totalEntitled ?? 0)}
                  <span className="ml-1 text-xs font-normal text-muted-foreground">hari</span>
                </p>
                <p className="mt-0.5 text-[10px] text-muted-foreground">
                  Terpakai {Number(b.totalUsed ?? 0)} · Menunggu {Number(b.totalPending ?? 0)}
                  {Number(b.carryForward ?? 0) > 0 ? ` · Carry ${Number(b.carryForward)}` : ''}
                </p>
              </Card>
            ))}
          </div>
        </div>
      )}

      <div className="space-y-3 px-4">
        {requests.length === 0 ? (
          <EmptyState
            title="Belum ada pengajuan cuti"
            description="Ajukan cuti pertama Anda dengan menekan tombol Ajukan Cuti."
          />
        ) : (
          requests.map((req) => {
            const cfg = statusConfig[req.status] ?? statusConfig.PENDING;
            const swipeOffset = swipeOffsets[req.id] || 0;
            const isSwiping = swipeOffset !== 0;
            return (
              <Card
                key={req.id}
                className="p-4 relative overflow-hidden transition-transform duration-200 ease-out"
                style={{ transform: `translateX(${swipeOffset}px)` }}
                onTouchStart={(e) => {
                  if (req.status === 'PENDING') {
                    touchStartRef.current = { y: e.touches[0].clientY, x: e.touches[0].clientX, time: Date.now() };
                  }
                }}
                onTouchMove={(e) => {
                  if (req.status !== 'PENDING') return;
                  const deltaX = e.touches[0].clientX - (touchStartRef.current?.x || 0);
                  if (deltaX < -10) {
                    e.preventDefault();
                    handleSwipeMove(req.id, deltaX);
                  }
                }}
                onTouchEnd={() => handleSwipeEnd(req.id)}
              >
                {/* Swipe-to-cancel indicator */}
{req.status === 'PENDING' && (
                    <div
                      className="absolute right-4 top-1/2 -translate-y-1/2 opacity-0 group-hover:opacity-100 transition-opacity"
                      style={{ opacity: Math.min(Math.abs(swipeOffsets[req.id] || 0) / 80, 1) }}
                    >
                      <Trash2 className="h-5 w-5 text-red-500" />
                      <span className="ml-1 text-xs text-red-500 font-medium">Geser untuk batal</span>
                    </div>
                  )}
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">
                      {req.leaveType?.name ?? 'Cuti'}
                    </p>
                    <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                      <CalendarDays className="h-3.5 w-3.5 shrink-0" />
                      {formatDate(req.startDate)}
                      <ChevronRight className="h-3 w-3 shrink-0" />
                      {formatDate(req.endDate)}
                    </p>
                    {req.reason && (
                      <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{req.reason}</p>
                    )}
                  </div>
                  <Badge variant={cfg.variant}>{cfg.label}</Badge>
                </div>

                {req.status === 'PENDING' && (
                  <div className="mt-3 flex justify-end">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={cancellingId === req.id}
                      onClick={() => handleCancel(req.id)}
                    >
                      {cancellingId === req.id ? 'Membatalkan...' : 'Batal'}
                    </Button>
                  </div>
                )}
              </Card>
            );
          })
        )}
      </div>

      <Dialog
        open={dialogOpen}
        onOpenChange={(o) => {
          setDialogOpen(o);
          if (!o) {
            setFormError('');
            form.reset({ leaveTypeId: '', startDate: '', endDate: '', reason: '' });
          }
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Ajukan Cuti</DialogTitle>
          </DialogHeader>

          {formError && (
            <div className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">{formError}</div>
          )}

          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <div className="space-y-2">
              <Label>Jenis Cuti</Label>
              <Controller
                control={form.control}
                name="leaveTypeId"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger>
                      <SelectValue placeholder="Pilih jenis cuti" />
                    </SelectTrigger>
                    <SelectContent>
                      {(leaveTypes as LeaveType[]).map((lt) => (
                        <SelectItem key={lt.id} value={lt.id}>
                          {lt.name} ({lt.code})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
              {form.formState.errors.leaveTypeId && (
                <p className="text-xs text-destructive">{form.formState.errors.leaveTypeId.message}</p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Input label="Tanggal Mulai" type="date" {...form.register('startDate')} />
                {form.formState.errors.startDate && (
                  <p className="text-xs text-destructive">{form.formState.errors.startDate.message}</p>
                )}
              </div>
              <div className="space-y-1">
                <Input label="Tanggal Selesai" type="date" {...form.register('endDate')} />
                {form.formState.errors.endDate && (
                  <p className="text-xs text-destructive">{form.formState.errors.endDate.message}</p>
                )}
              </div>
            </div>

            <div className="space-y-2">
              <Label>Alasan</Label>
              <textarea aria-label="Alasan"
                rows={3}
                className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                {...form.register('reason')}
              />
              {form.formState.errors.reason && (
                <p className="text-xs text-destructive">{form.formState.errors.reason.message}</p>
              )}
            </div>

            {/* P0(b): lampiran pendukung — wajib bila jenis cuti requiresDocument */}
            <div className="space-y-2">
              <Label htmlFor="ess-leave-doc">Lampiran (PDF/JPG/PNG/WEBP, maks 5MB)</Label>
              <Input id="ess-leave-doc" type="file" accept=".pdf,.jpg,.jpeg,.png,.webp" onChange={handleDocChange} disabled={docUploading} />
              {docUploading && <p className="text-xs text-muted-foreground">Mengunggah…</p>}
              {docName && !docUploading && <p className="text-xs text-muted-foreground">Terlampir: {docName}</p>}
              <input type="hidden" {...form.register('documentUrl')} />
            </div>

            <div className="flex gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                className="flex-1"
                onClick={() => setDialogOpen(false)}
              >
                Batal
              </Button>
              <Button type="submit" className="flex-1" disabled={form.formState.isSubmitting}>
                {form.formState.isSubmitting ? 'Mengirim...' : 'Kirim'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {nav}
        </div>
      </div>
  );
}
