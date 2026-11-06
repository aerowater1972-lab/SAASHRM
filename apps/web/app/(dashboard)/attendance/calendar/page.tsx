'use client';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export default function AttendanceCalendarPage() {
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold tracking-tight">Kalender Absensi</h1>
      <Card>
        <CardHeader>
          <CardTitle>Kalender Absensi</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">
            Halaman kalender absensi sedang dalam pengembangan.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}