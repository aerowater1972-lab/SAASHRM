'use client';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export default function SubscriptionsPage() {
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold tracking-tight">Subscriptions</h1>
      <Card>
        <CardHeader>
          <CardTitle>Manajemen Subscription Tenant</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">
            Halaman ini sedang dalam pengembangan.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}