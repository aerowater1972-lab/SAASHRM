'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePipeline, useUpdateApplicationStage } from '@/lib/hooks/recruitment';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { ErrorState, EmptyState } from '@/components/ui/data-states';
import { User, Clock, FileText, Briefcase, CheckCircle, XCircle } from 'lucide-react';

const STAGES = [
  { key: 'NEW', label: 'Applied' },
  { key: 'SCREENING', label: 'Screening' },
  { key: 'INTERVIEW', label: 'Interview' },
  { key: 'OFFER', label: 'Offer' },
  { key: 'ACCEPTED', label: 'Hired' },
  { key: 'REJECTED', label: 'Rejected' },
];

const statusVariant: Record<string, 'success' | 'warning' | 'destructive' | 'secondary' | 'info'> = {
  NEW: 'info',
  SCREENING: 'warning',
  INTERVIEW: 'warning',
  OFFER: 'success',
  ACCEPTED: 'success',
  REJECTED: 'destructive',
};

const canOffer = (app: any) => app.status === 'INTERVIEW';
const canAccept = (app: any) => app.status === 'OFFER';
const canReject = (app: any) => app.status === 'NEW' || app.status === 'SCREENING' || app.status === 'INTERVIEW';

export default function RecruitmentKanbanPage() {
  const { data: pipeline, isLoading, error, refetch } = usePipeline();
  const updateStage = useUpdateApplicationStage();
  const [dragId, setDragId] = useState<string | null>(null);

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Recruitment Pipeline</h1>
          <p className="text-sm text-muted-foreground">Kelola kandidat di setiap tahap rekrutmen</p>
        </div>
        <div className="flex gap-4 overflow-x-auto pb-4">
          {STAGES.map((s) => (
            <div key={s.key} className="min-w-[220px] flex-1 space-y-3">
              <Skeleton className="h-8 w-full" />
              <Skeleton className="h-24 w-full" />
              <Skeleton className="h-24 w-full" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (error) return <ErrorState onRetry={() => refetch()} />;

  const columns = STAGES.map((stage) => ({
    ...stage,
    items: (pipeline?.[stage.key] as any[]) ?? [],
  }));

  const totalCards = columns.reduce((acc, c) => acc + c.items.length, 0);

  if (totalCards === 0) {
    return <EmptyState title="Pipeline kosong" description="Belum ada kandidat di pipeline rekrutmen." />;
  }

  const handleAction = async (appId: string, newStatus: string) => {
    if (!dragId) return;
    await updateStage.mutateAsync({ id: dragId, status: newStatus });
    setDragId(null);
  };

  const handleDrop = async (stageKey: string) => {
    if (!dragId) return;
    await updateStage.mutateAsync({ id: dragId, status: stageKey });
    setDragId(null);
  };

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Recruitment Pipeline</h1>
        <p className="text-sm text-muted-foreground">Kelola kandidat di setiap tahap rekrutmen</p>
      </div>

      <div className="flex gap-4 overflow-x-auto pb-4">
        {columns.map((col) => (
          <div
            key={col.key}
            onDragOver={(e) => e.preventDefault()}
            onDrop={() => handleDrop(col.key)}
            className="flex min-w-[240px] flex-1 flex-col rounded-lg bg-muted/40 p-3"
          >
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-semibold">{col.label}</h2>
              <Badge variant="secondary" className="text-xs">{col.items.length}</Badge>
            </div>

            <div className="space-y-2">
              {col.items.map((app: any) => (
                <Card
                  key={app.id}
                  draggable
                  onDragStart={() => setDragId(app.id)}
                  className="cursor-grab p-3 active:cursor-grabbing"
                >
                  <div className="flex items-center gap-2">
                    <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/10">
                      <User className="h-4 w-4 text-primary" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">
                        {app.candidate?.firstName} {app.candidate?.lastName}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {app.jobPosting?.title ?? '—'}
                      </p>
                    </div>
                  </div>

                  <div className="mt-2 flex items-center justify-between">
                    <span className="text-xs text-muted-foreground">
                      {app.appliedAt
                        ? new Date(app.appliedAt).toLocaleDateString('id-ID')
                        : ''}
                    </span>
                    {col.key === 'OFFER' && (
                      <Badge variant="warning" className="text-[10px]">Menunggu e-signature</Badge>
                    )}
                  </div>

                  <div className="mt-2 flex flex-wrap gap-1">
                    {canOffer(app) && (
                      <Button variant="default" size="sm" className="text-[10px]" onClick={() => handleAction(app.id, 'OFFER')}>
                        <Briefcase className="mr-1 h-3 w-3" /> Offer
                      </Button>
                    )}
                    {canAccept(app) && (
                      <Button variant="success" size="sm" className="text-[10px]" onClick={() => handleAction(app.id, 'ACCEPTED')}>
                        <CheckCircle className="mr-1 h-3 w-3" /> Take
                      </Button>
                    )}
                    {canReject(app) && (
                      <Button variant="destructive" size="sm" className="text-[10px]" onClick={() => handleAction(app.id, 'REJECTED')}>
                        <XCircle className="mr-1 h-3 w-3" /> Reject
                      </Button>
                    )}
                    <Link href={`/applications/${app.id}`}>
                      <Button variant="outline" size="sm" className="text-[10px]">Detail</Button>
                    </Link>
                  </div>
                </Card>
              ))}

              {col.items.length === 0 && (
                <p className="py-4 text-center text-xs text-muted-foreground">Tidak ada kandidat</p>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
