'use client';

import { useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useForm, useFormResponses, useExportFormCsv } from '@/lib/hooks/use-forms';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { PageSkeleton, ErrorState, EmptyState } from '@/components/ui/data-states';
import { ArrowLeft, Download, BarChart3 } from 'lucide-react';

export default function FormResponsesPage() {
  const params = useParams<{ id: string }>();
  const formId = params.id;
  const router = useRouter();
  const [page, setPage] = useState(1);

  const { data: form, isLoading: loadingForm } = useForm(formId);
  const { data, isLoading, error, refetch } = useFormResponses(formId, { page, limit: 20 });
  const exportCsv = useExportFormCsv();

  if (loadingForm || isLoading) return <PageSkeleton />;
  if (error) return <ErrorState message={(error as any)?.message || 'Gagal memuat respon'} onRetry={() => refetch()} />;

  const responses = data?.data ?? [];
  const totalPages = data?.meta?.totalPages ?? 1;
  const fieldLabel = (fieldId: string) =>
    form?.fields?.find((f: any) => f.id === fieldId)?.label ?? fieldId;

  async function handleExport() {
    try {
      const blob = await exportCsv.mutateAsync(formId);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `form-respon-${formId}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      /* error surfaced via mutation state */
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="icon" aria-label="Kembali" onClick={() => router.back()}><ArrowLeft className="h-5 w-5" /></Button>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Respon — {form?.title}</h1>
            <p className="text-sm text-muted-foreground">
              {data?.meta?.total ?? 0} respon
              {form?.isAnonymous ? ' · Mode anonim (identitas disembunyikan)' : ''}
            </p>
          </div>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => router.push(`/forms/${formId}/analytics`)}>
            <BarChart3 className="mr-2 h-4 w-4" />Analitik
          </Button>
          <Button variant="outline" onClick={handleExport} disabled={exportCsv.isPending}>
            <Download className="mr-2 h-4 w-4" />{exportCsv.isPending ? 'Mengekspor...' : 'Ekspor CSV'}
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader><CardTitle className="text-sm">Daftar Respon</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          {responses.length === 0 ? (
            <EmptyState description="Belum ada respon untuk form ini." />
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Waktu Kirim</TableHead>
                    <TableHead>Pengisi</TableHead>
                    <TableHead>Jawaban</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {responses.map((r: any) => (
                    <TableRow key={r.id}>
                      <TableCell className="whitespace-nowrap text-xs">
                        {new Date(r.submittedAt).toLocaleString('id-ID')}
                      </TableCell>
                      <TableCell>
                        <Badge variant={r.respondentName ? 'secondary' : 'outline'}>
                          {r.respondentName || 'Anonim'}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <dl className="space-y-1 text-xs">
                          {Object.entries(r.answers ?? {}).map(([fid, val]) => (
                            <div key={fid} className="flex gap-2">
                              <dt className="w-48 shrink-0 text-muted-foreground">{fieldLabel(fid)}:</dt>
                              <dd className="font-medium">
                                {Array.isArray(val) ? val.join(', ') : String(val ?? '')}
                              </dd>
                            </div>
                          ))}
                        </dl>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>

              <div className="flex items-center justify-between">
                <span className="text-xs text-muted-foreground">Halaman {page} dari {totalPages}</span>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Sebelumnya</Button>
                  <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>Selanjutnya</Button>
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
