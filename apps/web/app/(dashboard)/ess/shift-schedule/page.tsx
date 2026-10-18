'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  useEssShiftRoster,
  useEssHolidays,
} from '@/lib/hooks/ess';
import { useEssDirectory, useEssSwapRequests, useEssRequestSwap, useEssDecideSwap } from '@/lib/hooks/ess';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { ErrorState, EmptyState, PageSkeleton } from '@/components/ui/data-states';
import {
  ArrowLeft,
  Clock,
  CalendarDays,
  Wallet,
  User,
  Bell,
  ChevronRight,
  Sun,
} from 'lucide-react';

const bottomNav = [
  { href: '/ess', label: 'Home', icon: Clock },
  { href: '/ess/leave', label: 'Cuti', icon: CalendarDays },
  { href: '/ess/expense', label: 'Klaim', icon: Wallet },
  { href: '/ess/shift-schedule', label: 'Jadwal', icon: Sun },
  { href: '/ess/profile', label: 'Profil', icon: User },
  { href: '/ess/notifications', label: 'Notif', icon: Bell },
];

function formatDate(value?: string): string {
  if (!value) return '-';
  return new Date(value).toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function formatTime(value?: string): string {
  if (!value) return '-';
  return value.slice(0, 5);
}

export default function EssShiftSchedulePage() {
  const today = new Date().toISOString().split('T')[0];
  const pathname = usePathname();
  const endDate = new Date();
  endDate.setDate(endDate.getDate() + 30);
  const endStr = endDate.toISOString().split('T')[0];

  const { data: roster, isLoading, error, refetch } = useEssShiftRoster({ startDate: today, endDate: endStr });
  const { data: holidays } = useEssHolidays(new Date().getFullYear());

  const entries: any[] = (roster as any) || [];
  const { data: directory } = useEssDirectory({ limit: 50 });
  const teammates: any[] = Array.isArray(directory) ? (directory as any) : [];
  const { data: swaps = [] } = useEssSwapRequests();
  const requestSwap = useEssRequestSwap();
  const decideSwap = useEssDecideSwap();
  const [swapForm, setSwapForm] = useState({ rosterEntryId: '', targetEmployeeId: '', date: today, reason: '' });
  const [swapMsg, setSwapMsg] = useState('');

  return (
    <div className="mx-auto max-w-md pb-20">
      {/* Header */}
      <Card className="rounded-none border-x-0 border-t-0 p-4 shadow-none">
        <div className="flex items-center gap-3">
          <Link href="/ess" className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-accent">
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <div className="flex items-center gap-2">
            <Sun className="h-5 w-5 text-primary" />
            <h1 className="text-xl font-bold">Jadwal Shift</h1>
          </div>
        </div>
      </Card>

      {/* Upcoming Shifts */}
      <div className="px-4 py-3">
        <h2 className="text-sm font-semibold mb-3">Jadwal 30 Hari Ke Depan</h2>
        {isLoading ? (
          <PageSkeleton />
        ) : error ? (
          <ErrorState onRetry={() => refetch()} />
        ) : entries.length === 0 ? (
          <EmptyState title="Belum ada jadwal shift" description="Jadwal shift Anda akan muncul di sini setelah diterbitkan oleh HR." />
        ) : (
          <div className="space-y-2">
            {entries.map((e: any) => (
              <Card key={e.id} className="p-3">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-medium">{formatDate(e.date)}</span>
                  <Badge variant="secondary" className="text-xs">
                    {e.shift?.code ?? '—'}
                  </Badge>
                </div>
                <div className="flex justify-between text-xs text-muted-foreground mb-1">
                  <span>{formatTime(e.shift?.startTime)} — {formatTime(e.shift?.endTime)}</span>
                  {e.shift?.breakStart && e.shift?.breakEnd && (
                    <span>Istirahat: {formatTime(e.shift.breakStart)}–{formatTime(e.shift.breakEnd)}</span>
                  )}
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>

      {/* Swap */}
      <div className="px-4 py-3">
        <h2 className="text-sm font-semibold mb-3">Tukar Shift</h2>
        <Card className="p-3 space-y-2">
          <div className="space-y-1">
            <Label>Jadwal Saya</Label>
            <Select value={swapForm.rosterEntryId || '__none__'} onValueChange={(v) => setSwapForm({ ...swapForm, rosterEntryId: v === '__none__' ? '' : v })}>
              <SelectTrigger><SelectValue placeholder="Pilih jadwal shift" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="__none__" disabled>Pilih jadwal shift</SelectItem>
                {entries.map((e: any) => (
                  <SelectItem key={e.id} value={e.id}>
                    {formatDate(e.date)} • {e.shift?.code ?? '—'} ({formatTime(e.shift?.startTime)}–{formatTime(e.shift?.endTime)})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label>Tukar Dengan</Label>
            <Select value={swapForm.targetEmployeeId || '__none__'} onValueChange={(v) => setSwapForm({ ...swapForm, targetEmployeeId: v === '__none__' ? '' : v })}>
              <SelectTrigger><SelectValue placeholder="Pilih karyawan" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="__none__" disabled>Pilih karyawan</SelectItem>
                {teammates.map((emp: any) => (
                  <SelectItem key={emp.id} value={emp.id}>
                    {emp.firstName} {emp.lastName} ({emp.employeeNumber || emp.email})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1"><Label>Tanggal</Label><Input type="date" value={swapForm.date} onChange={(e) => setSwapForm({ ...swapForm, date: e.target.value })} /></div>
          <div className="space-y-1"><Label>Alasan</Label><Input value={swapForm.reason} onChange={(e) => setSwapForm({ ...swapForm, reason: e.target.value })} placeholder="Opsional" /></div>
          {swapMsg && <p className="text-xs text-muted-foreground">{swapMsg}</p>}
          <Button onClick={async () => { setSwapMsg(''); try { await requestSwap.mutateAsync({ rosterEntryId: swapForm.rosterEntryId, data: { targetEmployeeId: swapForm.targetEmployeeId, date: swapForm.date, reason: swapForm.reason || undefined } }); setSwapMsg('Permintaan terkirim.'); setSwapForm({ rosterEntryId: '', targetEmployeeId: '', date: today, reason: '' }); } catch (e: any) { setSwapMsg(e.message); } }}>Ajukan</Button>
          {(swaps as any[]).length > 0 && (
            <div className="space-y-2 pt-2">
              {(swaps as any[]).slice(0, 5).map((s: any) => (
                <div key={s.id} className="flex items-center justify-between text-xs border rounded-md p-2">
                  <span>{new Date(s.date).toLocaleDateString('id-ID')} • {s.status}</span>
                  <span className="flex gap-1">
                    {s.status === 'PENDING' && (<><Button size="sm" variant="outline" onClick={() => decideSwap.mutateAsync({ id: s.id, action: 'target-approve' })}>OK</Button><Button size="sm" variant="outline" onClick={() => decideSwap.mutateAsync({ id: s.id, action: 'target-reject' })}>Tolak</Button></>)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Holidays */}
      <div className="px-4 py-3">
        <h2 className="text-sm font-semibold mb-3">Kalender Libur</h2>
        <div className="space-y-2">
          {(holidays as unknown as any[])?.slice(0, 5).map((h: any) => (
            <Card key={h.id} className="p-3">
              <div className="flex items-center justify-between text-sm">
                <span className="font-medium">{h.name}</span>
                <span className="text-muted-foreground">{formatDate(h.date)}</span>
              </div>
            </Card>
          ))}
          {(holidays as unknown as any[])?.length === 0 && (
            <p className="text-xs text-muted-foreground">Belum ada kalender libur terpublish.</p>
          )}
        </div>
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