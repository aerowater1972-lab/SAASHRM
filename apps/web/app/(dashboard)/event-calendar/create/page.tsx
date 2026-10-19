'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { useToast } from '@/lib/toast';
import { useCreateEventCalendar } from '@/lib/hooks/use-event-calendar';
import type { EventTypeCode } from '@/lib/api/event-calendar';
import { eventTypeLabels } from '@/lib/api/event-calendar';
import { RequirePermission } from '@/components/require-permission';
import { usePermission } from '@/lib/hooks/use-permission';

function EventCalendarCreateInner() {
  const router = useRouter();
  const { toast } = useToast();
  const { allowed: canCreate } = usePermission('event-calendar:manage');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [eventType, setEventType] = useState<EventTypeCode>('OTHER');
  const [eventDate, setEventDate] = useState('');
  const [isRecurring, setIsRecurring] = useState(false);
  const [reminderDays, setReminderDays] = useState<string>('7');
  const [relatedEmployeeId, setRelatedEmployeeId] = useState('');
  const createEvent = useCreateEventCalendar();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !eventDate) return;
    createEvent.mutate(
      {
        title: title.trim(),
        description: description.trim() || undefined,
        type: eventType,
        eventDate,
        isRecurring,
        reminderDaysAhead: reminderDays ? [parseInt(reminderDays, 10)] : [],
        relatedEmployeeId: relatedEmployeeId || undefined,
      },
      {
        onSuccess: () => { toast('Event berhasil dibuat', 'success'); router.push('/event-calendar'); },
        onError: (e: Error) => { toast(`Gagal membuat event: ${e.message}`, 'error'); },
      }
    );
  };

  if (!canCreate) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[300px] text-center">
        <p className="text-muted-foreground">Anda tidak memiliki izin untuk membuat event.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" onClick={() => router.push('/event-calendar')}>
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <h1 className="text-2xl font-bold tracking-tight">Buat Event</h1>
      </div>

      <Card>
        <CardHeader><CardTitle>Form Event Baru</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <form onSubmit={handleSubmit}>
            <div className="space-y-4">
              <div>
                <Label>Judul Event</Label>
                <Input placeholder="Contoh: Ulang Tahun Karyawan" value={title} onChange={(e) => setTitle(e.target.value)} required />
              </div>
              <div>
                <Label>Deskripsi</Label>
                <textarea className="w-full rounded-md border px-3 py-2 text-sm" placeholder="Deskripsi singkat tentang event ini…" value={description} onChange={(e) => setDescription(e.target.value)} />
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
                <Input placeholder="Masukkan ID karyawan terkait" value={relatedEmployeeId} onChange={(e) => setRelatedEmployeeId(e.target.value)} />
              </div>
              {createEvent.error && <p className="text-sm text-destructive">{ (createEvent.error as Error).message }</p>}
              <div className="flex justify-end gap-2 pt-4">
                <Button type="button" variant="outline" onClick={() => router.push('/event-calendar')}>Batal</Button>
                <Button type="submit" disabled={createEvent.isPending || !title.trim() || !eventDate}>{createEvent.isPending ? 'Menyimpan…' : 'Simpan Event'}</Button>
              </div>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

export default function EventCalendarCreatePage() {
  return (
    <RequirePermission permission="event-calendar:view">
      <EventCalendarCreateInner />
    </RequirePermission>
  );
}