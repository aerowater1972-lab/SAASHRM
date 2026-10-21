'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useTenants } from '@/lib/hooks/admin';
import { useAssignSubscription } from '@/lib/hooks/billing';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type { SubscriptionPlan, BillingCycle } from '@/lib/api/billing';

const assignSchema = z.object({
  tenantId: z.string().min(1, 'Pilih tenant'),
  planId: z.string().min(1, 'Pilih paket'),
  billingCycle: z.enum(['MONTHLY', 'ANNUAL']),
  trialDays: z.number().int().min(0),
});
export type AssignInput = z.infer<typeof assignSchema>;

interface AssignSubscriptionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  plans: SubscriptionPlan[];
  tenants: Array<{ id: string; name: string }>;
  onSubmit: (data: AssignInput) => void;
  pending?: boolean;
}

export function AssignSubscriptionDialog({
  open,
  onOpenChange,
  plans,
  tenants,
  onSubmit,
  pending,
}: AssignSubscriptionDialogProps) {
  const form = useForm<AssignInput>({
    resolver: zodResolver(assignSchema),
    defaultValues: {
      tenantId: '',
      planId: '',
      billingCycle: 'MONTHLY',
      trialDays: 0,
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Pasang Paket Tenant</DialogTitle>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="sub-tenant">Tenant</Label>
            <Select
              value={form.watch('tenantId')}
              onValueChange={(v) => form.setValue('tenantId', v)}
            >
              <SelectTrigger id="sub-tenant">
                <SelectValue placeholder="Pilih tenant" />
              </SelectTrigger>
              <SelectContent>
                {tenants.map((t) => (
                  <SelectItem key={t.id} value={t.id}>
                    {t.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {form.formState.errors.tenantId && (
              <p className="text-xs text-destructive">
                {form.formState.errors.tenantId.message}
              </p>
            )}
          </div>
          <div className="space-y-2">
            <Label htmlFor="sub-plan">Paket</Label>
            <Select
              value={form.watch('planId')}
              onValueChange={(v) => form.setValue('planId', v)}
            >
              <SelectTrigger id="sub-plan">
                <SelectValue placeholder="Pilih paket" />
              </SelectTrigger>
              <SelectContent>
                {plans.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.name} ({p.code})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {form.formState.errors.planId && (
              <p className="text-xs text-destructive">
                {form.formState.errors.planId.message}
              </p>
            )}
          </div>
          <div className="space-y-2">
            <Label htmlFor="sub-cycle">Siklus Penagihan</Label>
            <Select
              value={form.watch('billingCycle')}
              onValueChange={(v) =>
                form.setValue('billingCycle', v as BillingCycle)
              }
            >
              <SelectTrigger id="sub-cycle">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="MONTHLY">Bulanan</SelectItem>
                <SelectItem value="ANNUAL">Tahunan</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="sub-trial">Masa Trial (hari, 0 = tanpa trial)</Label>
            <Input
              id="sub-trial"
              type="number"
              min={0}
              {...form.register('trialDays', { valueAsNumber: true })}
            />
          </div>
          <Button type="submit" disabled={pending} className="w-full">
            {pending ? 'Menyimpan…' : 'Pasang Paket'}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
