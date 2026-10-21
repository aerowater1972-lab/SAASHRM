'use client';

import { useParams, useRouter } from 'next/navigation';
import { useFormAnalytics, useForm } from '@/lib/hooks/use-forms';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { PageSkeleton, ErrorState, EmptyState } from '@/components/ui/data-states';
import { ArrowLeft, BarChart3, CheckCircle2, Users, Percent } from 'lucide-react';

export default function FormAnalyticsPage() {
  const params = useParams<{ id: string }>();
  const formId = params.id;
  const router = useRouter();

  const { data: form, isLoading: loadingForm } = useForm(formId);
  const { data: analytics, isLoading, error, refetch } = useFormAnalytics(formId);

  if (loadingForm || isLoading) return <PageSkeleton />;
  if (error) return <ErrorState message={(error as any)?.message || 'Gagal memuat analitik'} onRetry={() => refetch()} />;
  if (!analytics) return <EmptyState description="Tidak ada data analitik." />;

  const statCards = [
    { label: 'Total Respon', value: analytics.totalResponses, icon: BarChart3 },
    { label: 'Responden Unik', value: analytics.uniqueRespondents, icon: Users },
    { label: 'Tingkat Penyelesaian', value: `${analytics.completionRate}%`, icon: Percent },
    {
      label: 'Rentang Waktu',
      value: analytics.firstResponseAt
        ? `${new Date(analytics.firstResponseAt).toLocaleDateString('id-ID')} — ${analytics.lastResponseAt ? new Date(analytics.lastResponseAt).toLocaleDateString('id-ID') : '-'}`
        : 'Belum ada respon',
      icon: CheckCircle2,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="icon" aria-label="Kembali" onClick={() => router.back()}><ArrowLeft className="h-5 w-5" /></Button>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Analitik — {analytics.form.title}</h1>
            <p className="text-sm text-muted-foreground">
              Distribusi jawaban per pertanyaan
              {analytics.form.isAnonymous ? ' · Respons anonim' : ''}
            </p>
          </div>
        </div>
        <Button variant="outline" onClick={() => router.push(`/forms/${formId}/responses`)}>
          Lihat Semua Respon
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {statCards.map((s) => (
          <Card key={s.label}>
            <CardContent className="pt-6">
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">{s.label}</span>
                <s.icon className="h-4 w-4 text-muted-foreground" />
              </div>
              <div className="mt-2 text-2xl font-bold">{s.value}</div>
            </CardContent>
          </Card>
        ))}
      </div>

      {analytics.fields.length === 0 ? (
        <Card>
          <CardContent className="py-10">
            <EmptyState description="Form ini belum memiliki pertanyaan." />
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {analytics.fields.map((f) => (
            <Card key={f.id}>
              <CardHeader className="pb-2">
                <div className="flex items-start justify-between gap-2">
                  <CardTitle className="text-sm leading-snug">{f.label}</CardTitle>
                  <Badge variant="outline" className="shrink-0">{f.fieldType}</Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex gap-4 text-xs text-muted-foreground">
                  <span>Terjawab: <b className="text-foreground">{f.answered}</b></span>
                  <span>Dilewati: <b className="text-foreground">{f.skipped}</b></span>
                  {f.average !== undefined && <span>Rata-rata: <b className="text-foreground">{f.average}</b></span>}
                  {f.min !== undefined && f.max !== undefined && (
                    <span>Min–Maks: <b className="text-foreground">{f.min}–{f.max}</b></span>
                  )}
                </div>

                {f.distribution && f.distribution.length > 0 && (
                  <div className="space-y-2">
                    {f.distribution.map((d) => (
                      <div key={d.value} className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span>{d.value}</span>
                          <span className="text-muted-foreground">{d.count} ({d.percentage}%)</span>
                        </div>
                        <div className="h-2 w-full rounded-full bg-muted">
                          <div
                            className="h-2 rounded-full bg-primary"
                            style={{ width: `${Math.min(100, d.percentage)}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {f.samples && f.samples.length > 0 && (
                  <div className="space-y-1">
                    <p className="text-xs font-medium text-muted-foreground">Contoh jawaban:</p>
                    <ul className="space-y-1">
                      {f.samples.map((s, i) => (
                        <li key={i} className="rounded bg-muted/50 px-2 py-1 text-xs italic">“{s}”</li>
                      ))}
                    </ul>
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
