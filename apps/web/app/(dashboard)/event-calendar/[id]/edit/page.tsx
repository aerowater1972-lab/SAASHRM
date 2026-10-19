'use client';

import { useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { useToast } from '@/lib/toast';
import { useEventCalendarDetail, useUpdateEventCalendar } from '@/lib/hooks/use-event-calendar';
import type { EventCalendar, EventTypeCode } from '@/lib/api/event-calendar';
import { eventTypeLabels } from '@/lib/api/event-calendar';
import { RequirePermission } from '@/components/require-permission';
import { usePermission } from '@/lib/hooks/use-permission';

function EventCalendarEditInner() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { toast } = useToast();
  const { allowed: canManage } = usePermission('event-calendar:manage');
  const id = params.id;
  const { data: ev, isLoading, error } = useEventCalendarDetail(id);
  const updateEvent = useUpdateEventCalendar();
  const [title, setTitle] = useState(ev?.title ?? '');
  const [description, setDescription] = useState(ev?.description ?? '');
  const [eventType, setEventType] = useState<EventTypeCode>(ev?.type ?? 'OTHER');
  const [eventDate, setEventDate] = useState(ev?.eventDate ?? '');
  const [isRecurring, setIsRecurring] = useState(ev?.isRecurring ?? false);
  const [reminderDays, setReminderDays] = useState(ev?.reminderDaysAhead?.[0]?.toString() ?? '7');
  const [relatedEmployeeId, setRelatedEmployeeId] = useState(ev?.relatedEmployeeId ?? '');
  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[300px] text-center">
        <p className="text-muted-foreground">Memuat…</p>
      </div>
    );
  }
  if (error || !ev) {
    return <div className="text-destructive">Gagal memuat event.</div>;
  }
  if (!canManage) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[300px] text-center">
        <p className="text-muted-foreground">Anda tidak memiliki izin untuk mengedit event ini.</p>
      </div>
    );
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !eventDate) return;
    updateEvent.mutate(
      {
        id,
        data: {
          title: title.trim(),
          description: description.trim() || undefined,
          type: eventType,
          eventDate,
          isRecurring,
          reminderDaysAhead: reminderDays ? [parseInt(reminderDays, 10)] : [],
          relatedEmployeeId: relatedEmployeeId || undefined,
        },
      },
      {
        onSuccess: () => { toast('Event diperbarui', 'success'); router.push(`/event-calendar/${id}`); },
        onError: (e: Error) => { toast(`Gagal memperbarui: ${e.message}`, 'error'); },
      }
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" onClick={() => router.push(`/event-calendar/${id}`)}>
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <h1 className="text-2xl font-bold tracking-tight">Edit Event</h1>
      </div>

      <Card>
        <CardHeader><CardTitle>Perbarui Event</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <form onSubmit={handleSubmit}>
            <div className="space-y-4">
              <div>
                <Label>Judul Event</Label>
                <Input value={title} onChange={(e) => setTitle(e.target.value)} required />
              </div>
              <div>
                <Label>Deskripsi</Label>
                <textarea className="w-full rounded-md border px-3 py-2 text-sm" value={description} onChange={(e) => setDescription(e.target.value)} />
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div>
                  <Label>Tipe Event</Label>
                  <select className="w-full rounded-md border px-3 py-2 text-sm" value={eventType} onChange={(e) => setEventType(e.target.value as EventTypeCode)}>
                    {Object.entries(eventTypeLabels).map(([key, label]) => (
                      <option key={key} value={key as EventTypeCode}>{label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <Label>Tanggal</Label>
                  <Input type="date" value={eventDate} onChange={(e) => setEventDate(e.target.value)} required />
                </div>
                <div>
                  <Label>Pengingat (hari)</Label>
                  <select className="w-full rounded-md border px-3 py-2 text-sm" value={reminderDays} onChange={(e) => setReminderDays(e.target.value)}>
                    {[1, 3, 7, 14, 30].map((d) => (<option key={d} value={String(d)}>{d} hari sebelum</option>))}
                    <option value="0">Tanpa pengingat</option>
                  </select>
                </div>
                <div className="flex items-end">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input type="checkbox" checked={isRecurring} onChange={(e) => setIsRecurring(e.target.checked)} /> Ulang (recurring)
                  </label>
                </div>
              </div>
              <div>
                <Label>ID Karyawan Terkait (Opsional)</Label>
                <Input value={relatedEmployeeId} onChange={(e) => setRelatedEmployeeId(e.target.value)} />
              </div>
              {updateEvent.isError && (
                <p className="text-sm text-destructive">{ (updateEvent.error as Error)?.message }</p>
              )}
              <div className="flex justify-end gap-2 pt-4">
                <Button type="button" variant="outline" onClick={() => router.push(`/event-calendar/${id}`)}>Batal</Button>
                <Button type="submit" disabled={updateEvent.isPending || !title.trim() || !eventDate}>{updateEvent.isPending ? 'Menyimpan…' : 'Simpan Perubahan'}</Button>
              </div>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

export default function EventCalendarEditPage() {
  return (
    <RequirePermission permission="event-calendar:view">
      <EventCalendarEditInner />
    </RequirePermission>
  );
}