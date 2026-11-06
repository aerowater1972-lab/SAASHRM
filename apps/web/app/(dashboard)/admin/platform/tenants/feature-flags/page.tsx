'use client';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export default function FeatureFlagsPage() {
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold tracking-tight">Feature Flags</h1>
      <Card>
        <CardHeader>
          <CardTitle>Feature Flags per Tenant</CardTitle>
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