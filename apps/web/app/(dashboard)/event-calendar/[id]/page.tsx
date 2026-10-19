'use client';

import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, Trash2, Edit3, Calendar, Users, Bell } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { TableSkeleton } from '@/components/ui/data-states';
import { useToast } from '@/lib/toast';
import { useEventCalendarDetail, useDeleteEventCalendar } from '@/lib/hooks/use-event-calendar';
import type { EventCalendar } from '@/lib/api/event-calendar';
import { eventTypeLabels } from '@/lib/api/event-calendar';

import { RequirePermission } from '@/components/require-permission';
import { usePermission } from '@/lib/hooks/use-permission';

function formatDate(v?: string | null) {
  if (!v) return '—';
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', weekday: 'long' });
}

function formatDateTime(v?: string | null) {
  if (!v) return '—';
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export default function EventCalendarDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { toast } = useToast();
  const id = params.id;

  const { allowed: canManage } = usePermission('event-calendar:manage');

  const { data: ev, isLoading, error } = useEventCalendarDetail(id);
  const deleteEvent = useDeleteEventCalendar();

  if (isLoading) return <TableSkeleton rows={5} columns={3} />;
  if (error) return <div className="text-destructive">Gagal memuat detail event.</div>;
  if (!ev) return null;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" aria-label="Kembali" onClick={() => router.push('/event-calendar')}>
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-bold tracking-tight">{ev.title}</h1>
              <Badge variant="secondary">{eventTypeLabels[ev.type] ?? ev.type}</Badge>
            </div>
            <p className="text-sm text-muted-foreground">
              oleh {ev.createdBy?.fullName ?? '—'} · {formatDateTime(ev.createdAt)}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={() => router.push(`/event-calendar/${ev.id}/edit`)}>
            <Edit3 className="mr-2 h-4 w-4" /> Edit
          </Button>
          <Button variant="outline" onClick={() => handleDelete()}>
            <Trash2 className="mr-2 h-4 w-4" /> Hapus
          </Button>
        </div>
      </div>

      <Card>
        <CardContent className="p-6 space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
            <div>
              <div className="text-muted-foreground text-xs">Tanggal</div>
              <div className="font-medium">{formatDate(ev.eventDate)}</div>
            </div>
            <div>
              <div className="text-muted-foreground text-xs">Ulang</div>
              <div className="font-medium">{ev.isRecurring ? 'Ya' : 'Tidak'}</div>
            </div>
            <div>
              <div className="text-muted-foreground text-xs">Pengingat</div>
              <div className="font-medium">
                {ev.reminderDaysAhead && ev.reminderDaysAhead.length > 0
                  ? ev.reminderDaysAhead.join(', ') + ' hari'
                  : '—'}
              </div>
            </div>
            <div>
              <div className="text-muted-foreground text-xs">Karyawan</div>
              <div className="font-medium">{ev.relatedEmployee?.fullName ?? '—'}</div>
            </div>
          </div>

          {ev.description && (
            <div>
              <div className="text-muted-foreground text-xs mb-1">Deskripsi</div>
              <div className="whitespace-pre-wrap text-sm leading-relaxed">{ev.description}</div>
            </div>
          )}

          <div className="flex items-center gap-3 pt-4 border-t">
            <div className="flex items-center gap-2 text-sm">
              <Calendar className="h-4 w-4" /> {formatDateTime(ev.eventDate)}
            </div>
            {ev.relatedEmployee && (
              <div className="flex items-center gap-2 text-sm">
                <Users className="h-4 w-4" /> {ev.relatedEmployee.fullName} ({ev.relatedEmployee.email})
              </div>
            )}
            <div className="flex items-center gap-2 text-sm">
              <Bell className="h-4 w-4" />
              Reminder {ev.reminderDaysAhead?.join(', ') ?? 0} hari sebelum
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );

  function handleDelete() {
    if (!confirm('Hapus event ini?')) return;
    deleteEvent.mutate(id, {
      onSuccess: () => {
        toast('Event dihapus', 'success');
        router.push('/event-calendar');
      },
      onError: (e: Error) => {
        toast(`Gagal menghapus: ${e.message}`, 'error');
      },
    });
  }
}