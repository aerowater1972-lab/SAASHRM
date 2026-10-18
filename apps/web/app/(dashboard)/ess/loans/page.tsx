'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEssLoans } from '@/lib/hooks/ess';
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
  ChevronDown,
  CreditCard,
} from 'lucide-react';

const bottomNav = [
  { href: '/ess', label: 'Home', icon: Clock },
  { href: '/ess/leave', label: 'Cuti', icon: CalendarDays },
  { href: '/ess/expense', label: 'Klaim', icon: Wallet },
  { href: '/ess/loans', label: 'Pinjaman', icon: CreditCard },
  { href: '/ess/profile', label: 'Profil', icon: User },
  { href: '/ess/notifications', label: 'Notif', icon: Bell },
];

function formatRupiah(value?: number): string {
  if (value == null) return 'Rp 0';
  return `Rp ${value.toLocaleString('id-ID')}`;
}

function formatDate(value?: string): string {
  if (!value) return '-';
  return new Date(value).toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

const statusConfig: Record<string, { label: string; variant: 'warning' | 'success' | 'destructive' | 'secondary' }> = {
  PENDING: { label: 'Menunggu', variant: 'warning' },
  APPROVED: { label: 'Disetujui', variant: 'success' },
  REJECTED: { label: 'Ditolak', variant: 'destructive' },
  CANCELLED: { label: 'Dibatalkan', variant: 'secondary' },
};

export default function EssLoansPage() {
  const { data, isLoading, error, refetch } = useEssLoans();
  const [expandedLoan, setExpandedLoan] = useState<string | null>(null);
  const pathname = usePathname();

  const loans = (data as any) || [];

  return (
    <div className="mx-auto max-w-md pb-20">
      {/* Header */}
      <Card className="rounded-none border-x-0 border-t-0 p-4 shadow-none">
        <div className="flex items-center gap-3">
          <Link href="/ess" className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-accent">
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <h1 className="text-xl font-bold">Pinjaman</h1>
        </div>
      </Card>

      {/* List */}
      <div className="px-4 py-3">
        {isLoading ? (
          <PageSkeleton />
        ) : error ? (
          <ErrorState onRetry={() => refetch()} />
        ) : loans.length === 0 ? (
          <EmptyState title="Belum ada pinjaman" description="Pengajuan pinjaman Anda akan muncul di sini." />
        ) : (
          <div className="space-y-3">
            {loans.map((loan: any) => (
              <Card key={loan.id} className="p-3">
                <div className="flex items-center justify-between mb-2">
                  <div>
                    <p className="text-sm font-medium">Pinjaman #{loan.id.slice(0, 8)}</p>
                    <p className="text-xs text-muted-foreground">{loan.purpose ?? 'Tanpa keterangan'}</p>
                  </div>
                  <Badge variant={statusConfig[loan.status]?.variant ?? 'secondary'}>
                    {statusConfig[loan.status]?.label ?? loan.status}
                  </Badge>
                </div>
                <div className="grid grid-cols-2 gap-2 mb-3 text-xs">
                  <div className="flex flex-col">
                    <span className="text-muted-foreground">Jumlah</span>
                    <span className="font-medium">{formatRupiah(Number(loan.amount))}</span>
                  </div>
                  <div className="flex flex-col">
                    <span className="text-muted-foreground">Sisa</span>
                    <span className="font-medium">{formatRupiah(Number(loan.remainingBalance ?? loan.amount))}</span>
                  </div>
                  <div className="flex flex-col">
                    <span className="text-muted-foreground">Angsuran</span>
                    <span className="font-medium">{loan.installmentCount} kali</span>
                  </div>
                  <div className="flex flex-col">
                    <span className="text-muted-foreground">Per angsuran</span>
                    <span className="font-medium">{formatRupiah(Number(loan.installmentAmount))}</span>
                  </div>
                </div>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setExpandedLoan(expandedLoan === loan.id ? null : loan.id)}
                  >
                    {expandedLoan === loan.id ? 'Sembunyikan' : 'Lihat Angsuran'} <ChevronDown className="ml-1 h-3 w-3" />
                  </Button>
                </div>
                {expandedLoan === loan.id && (
                  <div className="mt-3 pt-3 border-t">
                    <h3 className="text-xs font-semibold mb-2">Angsuran</h3>
                    <div className="space-y-1">
                      {(loan.installments || []).map((inst: any) => (
                        <Card key={inst.id} className="p-2">
                          <div className="flex items-center justify-between text-sm">
                            <span>{inst.periodName}</span>
                            <div className="flex items-center gap-2">
                              <span className="font-medium">{formatRupiah(Number(inst.amount))}</span>
                              <Badge variant={inst.status === 'PAID' ? 'success' : 'secondary'} className="text-[10px]">
                                {inst.status === 'PAID' ? 'Lunas' : inst.status === 'PENDING' ? 'Menunggu' : inst.status}
                              </Badge>
                              {inst.status === 'PAID' && inst.paidAt && (
                                <span className="text-xs text-muted-foreground">{formatDate(inst.paidAt)}</span>
                              )}
                            </div>
                          </div>
                        </Card>
                      ))}
                      {(loan.installments || []).length === 0 && (
                        <p className="text-xs text-muted-foreground">Belum ada jadwal angsuran.</p>
                      )}
                    </div>
                  </div>
                )}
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