'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, Trash2, Edit3 } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table';
import { TableSkeleton, EmptyState } from '@/components/ui/data-states';
import { useToast } from '@/lib/toast';
import { useEventCalendar, useCreateEventCalendar, useDeleteEventCalendar } from '@/lib/hooks/use-event-calendar';
import type { EventCalendar, EventTypeCode } from '@/lib/api/event-calendar';
import { eventTypeLabels } from '@/lib/api/event-calendar';
import { RequirePermission } from '@/components/require-permission';
import { usePermission } from '@/lib/hooks/use-permission';

function formatDate(v?: string | null) {
  if (!v) return '—';
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
}

function EventCalendarInner() {
  const router = useRouter();
  const { toast } = useToast();
  const [typeFilter, setTypeFilter] = useState<EventTypeCode>('OTHER');
  const [showNew, setShowNew] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [eventType, setEventType] = useState<EventTypeCode>('OTHER');
  const [eventDate, setEventDate] = useState('');
  const [isRecurring, setIsRecurring] = useState(false);
  const [reminderDays, setReminderDays] = useState<string>('7');
  const [relatedEmployeeId, setRelatedEmployeeId] = useState('');
  const { allowed: canCreate } = usePermission('event-calendar:manage');
  const { allowed: canManage } = usePermission('event-calendar:manage');
  const { data: events, isLoading, error, refetch } = useEventCalendar({
    type: typeFilter || undefined,
    page: '1',
    limit: '50',
  });
  const createEvent = useCreateEventCalendar();
  const deleteEvent = useDeleteEventCalendar();
  const items: EventCalendar[] = events ?? [];
  const resetForm = () => {
    setTitle(''); setDescription(''); setEventType('OTHER'); setEventDate('');
    setIsRecurring(false); setReminderDays('7'); setRelatedEmployeeId('');
  };
  const handleCreate = () => {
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
        onSuccess: () => { setShowNew(false); resetForm(); refetch(); toast('Event berhasil dibuat', 'success'); },
        onError: (e: Error) => { toast(`Gagal membuat event: ${e.message}`, 'error'); },
      }
    );
  };
  const handleDelete = (id: string) => {
    if (!confirm('Hapus event ini?')) return;
    deleteEvent.mutate(id, {
      onSuccess: () => { toast('Event dihapus', 'success'); refetch(); },
      onError: (e: Error) => { toast(`Gagal menghapus: ${e.message}`, 'error'); },
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Event Calendar</h1>
          <p className="text-sm text-muted-foreground">
            Kelola acara dan pengingat kalender karyawan
          </p>
        </div>
        {canCreate && (
          <Button onClick={() => setShowNew(true)} disabled={createEvent.isPending}>
            <Plus className="mr-2 h-4 w-4" /> Tambah Event
          </Button>
        )}
      </div>

      <div className="flex flex-wrap gap-3">
        <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value as EventTypeCode)} className="h-10 rounded-md border border-input bg-background px-3 py-2 text-sm">
          <option value="OTHER">Semua tipe</option>
          {Object.entries(eventTypeLabels).map(([key, label]) => (
            <option key={key} value={key as EventTypeCode}>{label}</option>
          ))}
        </select>
      </div>

      {isLoading && <TableSkeleton rows={5} columns={6} />}
      {error && <div className="text-destructive">Gagal memuat data event.</div>}
      {!isLoading && (!items || items.length === 0) && (
        <EmptyState title="Belum ada event kalendar" description="Buat event kalendar pertama untuk memulai pengingat." action={{ label: 'Buat Event', onClick: () => setShowNew(true) }} />
      )}
      {!isLoading && items && items.length > 0 && (
        <Card>
          <CardHeader><CardTitle>Daftar Event</CardTitle></CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Judul</TableHead><TableHead>Tipe</TableHead><TableHead>Tanggal</TableHead><TableHead>Pengingat</TableHead><TableHead>Karyawan</TableHead><TableHead className="text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((ev: EventCalendar) => (
                  <TableRow key={ev.id}>
                    <TableCell className="font-medium">{ev.title}</TableCell>
                    <TableCell><Badge variant="secondary">{eventTypeLabels[ev.type] ?? ev.type}</Badge></TableCell>
                    <TableCell>{formatDate(ev.eventDate)}</TableCell>
                    <TableCell>{ev.reminderDaysAhead && ev.reminderDaysAhead.length > 0 ? ev.reminderDaysAhead.map((d) => `${d} hari`).join(', ') : '—'}</TableCell>
                    <TableCell>{ev.relatedEmployee?.fullName ?? '—'}</TableCell>
                    <TableCell className="text-right">
                      <Button size="icon" variant="ghost" onClick={() => router.push(`/event-calendar/${ev.id}`)} aria-label="Lihat detail"><Edit3 className="h-4 w-4" /></Button>
                      {canManage && (
                        <Button size="icon" variant="ghost" onClick={() => handleDelete(ev.id)} aria-label="Hapus"><Trash2 className="h-4 w-4" /></Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {showNew && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setShowNew(false)}>
          <Card className="w-full max-w-lg" onClick={(e) => e.stopPropagation()}>
            <CardContent className="space-y-3 p-6">
              <h2 className="text-lg font-semibold">Event Baru</h2>
              <Input placeholder="Judul event" value={title} onChange={(e) => setTitle(e.target.value)} />
              <textarea className="w-full rounded-md border px-3 py-2 text-sm" placeholder="Deskripsi (opsional)…" value={description} onChange={(e) => setDescription(e.target.value)} />
              <div className="grid grid-cols-2 gap-2">
                <select aria-label="Tipe event" className="rounded-md border px-3 py-2 text-sm" value={eventType} onChange={(e) => setEventType(e.target.value as EventTypeCode)}>
                  {Object.entries(eventTypeLabels).map(([key, label]) => (
                    <option key={key} value={key as EventTypeCode}>{label}</option>
                  ))}
                </select>
                <select aria-label="Pengingat (hari)" className="rounded-md border px-3 py-2 text-sm" value={reminderDays} onChange={(e) => setReminderDays(e.target.value)}>
                  {[1, 3, 7, 14, 30].map((d) => (<option key={d} value={String(d)}>{d} hari sebelum</option>))}
                  <option value="0">Tanpa pengingat</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Input type="date" aria-label="Tanggal event" value={eventDate} onChange={(e) => setEventDate(e.target.value)} />
                <label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={isRecurring} onChange={(e) => setIsRecurring(e.target.checked)} /> Ulang (recurring)</label>
              </div>
              <Input placeholder="ID karyawan terkait (opsional)" value={relatedEmployeeId} onChange={(e) => setRelatedEmployeeId(e.target.value)} />
              {createEvent.error && <p className="text-sm text-destructive">{ (createEvent.error as Error).message }</p>}
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setShowNew(false)}>Batal</Button>
                <Button onClick={handleCreate} disabled={createEvent.isPending || !title.trim() || !eventDate}>{createEvent.isPending ? 'Menyimpan…' : 'Simpan'}</Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}

export default function EventCalendarPage() {
  return (
    <RequirePermission permission="event-calendar:view">
      <EventCalendarInner />
    </RequirePermission>
  );
}