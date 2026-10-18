'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEssAnnouncements } from '@/lib/hooks/ess';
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
  Megaphone,
} from 'lucide-react';

const bottomNav = [
  { href: '/ess', label: 'Home', icon: Clock },
  { href: '/ess/leave', label: 'Cuti', icon: CalendarDays },
  { href: '/ess/expense', label: 'Klaim', icon: Wallet },
  { href: '/ess/announcements', label: 'Pengumuman', icon: Megaphone },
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

const typeConfig: Record<string, { label: string; color: string }> = {
  GENERAL: { label: 'Umum', color: 'text-muted-foreground' },
  URGENT: { label: 'Mendesak', color: 'text-destructive' },
  POLICY: { label: 'Kebijakan', color: 'text-primary' },
  EVENT: { label: 'Acara', color: 'text-amber-600' },
};

export default function EssAnnouncementsPage() {
  const { data, isLoading, error, refetch } = useEssAnnouncements({ limit: '50' });
  const pathname = usePathname();

  const announcements = (data as any) || [];

  return (
    <div className="mx-auto max-w-md pb-20">
      {/* Header */}
      <Card className="rounded-none border-x-0 border-t-0 p-4 shadow-none">
        <div className="flex items-center gap-3">
          <Link href="/ess" className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-accent">
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <div className="flex items-center gap-2">
            <Megaphone className="h-5 w-5 text-primary" />
            <h1 className="text-xl font-bold">Pengumuman</h1>
          </div>
        </div>
      </Card>

      {/* List */}
      <div className="px-4 py-3">
        {isLoading ? (
          <PageSkeleton />
        ) : error ? (
          <ErrorState onRetry={() => refetch()} />
        ) : announcements.length === 0 ? (
          <EmptyState title="Belum ada pengumuman" description="Pengumuman perusahaan akan muncul di sini." />
        ) : (
          <div className="space-y-3">
            {announcements.map((a: any) => (
              <Card key={a.id} className="p-3">
                <div className="flex items-start justify-between mb-2">
                  <div>
                    <span className={`text-xs font-medium ${typeConfig[a.type]?.color ?? 'text-muted-foreground'}`}>
                      {typeConfig[a.type]?.label ?? a.type}
                    </span>
                    <h3 className="text-sm font-medium">{a.title}</h3>
                  </div>
                </div>
                <p className="text-sm text-muted-foreground mb-2">{a.content?.slice(0, 200)}...</p>
                <div className="flex justify-between text-xs text-muted-foreground">
                  <span>{formatDate(a.publishAt)}</span>
                  <span>{a.priority === 'URGENT' ? 'Prioritas Tinggi' : 'Normal'}</span>
                </div>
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