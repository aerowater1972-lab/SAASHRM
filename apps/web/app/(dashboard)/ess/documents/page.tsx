'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEssDocuments } from '@/lib/hooks/ess';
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
  FileText,
  Download,
} from 'lucide-react';

const bottomNav = [
  { href: '/ess', label: 'Home', icon: Clock },
  { href: '/ess/leave', label: 'Cuti', icon: CalendarDays },
  { href: '/ess/expense', label: 'Klaim', icon: Wallet },
  { href: '/ess/documents', label: 'Dokumen', icon: FileText },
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

export default function EssDocumentsPage() {
  const { data, isLoading, error, refetch } = useEssDocuments();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const pathname = usePathname();

  const documents = (data as any) || [];

  return (
    <div className="mx-auto max-w-md pb-20">
      {/* Header */}
      <Card className="rounded-none border-x-0 border-t-0 p-4 shadow-none">
        <div className="flex items-center gap-3">
          <Link href="/ess" className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-accent">
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <h1 className="text-xl font-bold">Dokumen</h1>
        </div>
      </Card>

      {/* List */}
      <div className="px-4 py-3">
        {isLoading ? (
          <PageSkeleton />
        ) : error ? (
          <ErrorState onRetry={() => refetch()} />
        ) : documents.length === 0 ? (
          <EmptyState title="Belum ada dokumen" description="Dokumen perusahaan akan muncul di sini setelah dipublikasikan oleh HR." />
        ) : (
          <div className="space-y-3">
            {documents.map((doc: any) => (
              <Card
                key={doc.id}
                onClick={() => setSelectedId(selectedId === doc.id ? null : doc.id)}
                className={`p-3 cursor-pointer hover:bg-accent transition-colors ${selectedId === doc.id ? 'ring-1 ring-primary' : ''}`}
              >
                <div className="flex items-start justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <FileText className="h-5 w-5 text-primary" />
                    <span className="text-sm font-medium">{doc.title}</span>
                  </div>
                  <Badge variant="secondary" className="text-[10px]">
                    {doc.category?.name ?? 'Umum'}
                  </Badge>
                </div>
                {doc.description && <p className="text-xs text-muted-foreground mb-2">{doc.description}</p>}
                <div className="flex justify-between text-xs text-muted-foreground">
                  <span>{formatDate(doc.publishedAt)}</span>
                  <span className="flex items-center gap-1">
                    <Download className="h-3 w-3" /> Unduh
                  </span>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>

      {/* Detail Dialog */}
      {selectedId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setSelectedId(null)} />
          <div className="bg-white rounded-2xl shadow-2xl p-6 max-w-md w-full mx-4">
            <div className="flex items-center justify-between mb-4">
              <Button variant="ghost" size="icon" onClick={() => setSelectedId(null)}>
                <ArrowLeft className="h-5 w-5" />
              </Button>
              <h1 className="text-lg font-bold">{documents.find((d: any) => d.id === selectedId)?.title}</h1>
            </div>
            <div className="space-y-3 text-sm mb-6">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Kategori</span>
                <span className="font-medium">{documents.find((d: any) => d.id === selectedId)?.category?.name ?? 'Umum'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Diterbitkan</span>
                <span className="font-medium">{formatDate(documents.find((d: any) => d.id === selectedId)?.publishedAt)}</span>
              </div>
            </div>
            <div className="flex gap-2">
              <Button variant="outline" className="flex-1" onClick={() => setSelectedId(null)}>
                Tutup
              </Button>
              <Button className="flex-1" onClick={() => window.open(`/api/v1/documents/${selectedId}/download`, '_blank')}>
                <Download className="mr-2 h-4 w-4" /> Unduh
              </Button>
            </div>
          </div>
        </div>
      )}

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