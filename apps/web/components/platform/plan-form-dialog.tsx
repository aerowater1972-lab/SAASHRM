'use client';

import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import type { SubscriptionPlan } from '@/lib/api/billing';

export const planSchema = z.object({
  code: z.string().min(2, 'Kode minimal 2 karakter').max(50),
  name: z.string().min(2, 'Nama minimal 2 karakter').max(100),
  priceMonthly: z.number().min(0),
  priceAnnual: z.number().min(0),
  maxEmployees: z.number().int().min(0),
  maxStorageMb: z.number().int().min(0),
  features: z
    .object({
      payroll: z.boolean(),
      attendance: z.boolean(),
      recruitment: z.boolean(),
      analytics: z.boolean(),
      apiAccess: z.boolean(),
    })
    .optional(),
});

export type PlanInput = z.infer<typeof planSchema>;

interface PlanFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  plan?: SubscriptionPlan | null;
  onSubmit: (data: PlanInput) => void;
  pending?: boolean;
}

export function PlanFormDialog({
  open,
  onOpenChange,
  plan,
  onSubmit,
  pending,
}: PlanFormDialogProps) {
  const form = useForm<PlanInput>({
    resolver: zodResolver(planSchema),
    values: plan
      ? {
          code: plan.code,
          name: plan.name,
          priceMonthly: Number(plan.priceMonthly),
          priceAnnual: Number(plan.priceAnnual),
          maxEmployees: plan.maxEmployees,
          maxStorageMb: plan.maxStorageMb,
          features: {
            payroll: Boolean(plan.features?.payroll),
            attendance: Boolean(plan.features?.attendance),
            recruitment: Boolean(plan.features?.recruitment),
            analytics: Boolean(plan.features?.analytics),
            apiAccess: Boolean(plan.features?.apiAccess),
          },
        }
      : {
          code: '',
          name: '',
          priceMonthly: 0,
          priceAnnual: 0,
          maxEmployees: 0,
          maxStorageMb: 0,
          features: {
            payroll: true,
            attendance: true,
            recruitment: false,
            analytics: false,
            apiAccess: false,
          },
        },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{plan ? 'Ubah Paket' : 'Buat Paket Baru'}</DialogTitle>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="plan-code">Kode Paket</Label>
            <Input
              id="plan-code"
              placeholder="e.g. PROFESSIONAL"
              disabled={!!plan}
              {...form.register('code')}
            />
            {form.formState.errors.code && (
              <p className="text-xs text-destructive">
                {form.formState.errors.code.message}
              </p>
            )}
          </div>
          <div className="space-y-2">
            <Label htmlFor="plan-name">Nama Paket</Label>
            <Input
              id="plan-name"
              placeholder="e.g. Professional"
              {...form.register('name')}
            />
            {form.formState.errors.name && (
              <p className="text-xs text-destructive">
                {form.formState.errors.name.message}
              </p>
            )}
          </div>
          <div className="space-y-2">
            <Label htmlFor="plan-price-monthly">Harga Bulanan (IDR)</Label>
            <Input
              id="plan-price-monthly"
              type="number"
              min={0}
              {...form.register('priceMonthly', { valueAsNumber: true })}
            />
            {form.formState.errors.priceMonthly && (
              <p className="text-xs text-destructive">
                {form.formState.errors.priceMonthly.message}
              </p>
            )}
          </div>
          <div className="space-y-2">
            <Label htmlFor="plan-price-annual">Harga Tahunan (IDR)</Label>
            <Input
              id="plan-price-annual"
              type="number"
              min={0}
              {...form.register('priceAnnual', { valueAsNumber: true })}
            />
            {form.formState.errors.priceAnnual && (
              <p className="text-xs text-destructive">
                {form.formState.errors.priceAnnual.message}
              </p>
            )}
          </div>
          <div className="space-y-2">
            <Label htmlFor="plan-max-employees">Maks karyawan (0 = tanpa batas)</Label>
            <Input
              id="plan-max-employees"
              type="number"
              min={0}
              {...form.register('maxEmployees', { valueAsNumber: true })}
            />
            {form.formState.errors.maxEmployees && (
              <p className="text-xs text-destructive">
                {form.formState.errors.maxEmployees.message}
              </p>
            )}
          </div>
          <div className="space-y-2">
            <Label htmlFor="plan-max-storage">Maks storage (MB, 0 = tanpa batas)</Label>
            <Input
              id="plan-max-storage"
              type="number"
              min={0}
              {...form.register('maxStorageMb', { valueAsNumber: true })}
            />
            {form.formState.errors.maxStorageMb && (
              <p className="text-xs text-destructive">
                {form.formState.errors.maxStorageMb.message}
              </p>
            )}
          </div>
          <div className="space-y-2">
            <Label>Fitur Paket</Label>
            <div className="grid grid-cols-2 gap-2 rounded-lg border p-3 text-sm">
              {[
                ['payroll', 'Payroll'],
                ['attendance', 'Attendance'],
                ['recruitment', 'Recruitment'],
                ['analytics', 'Analytics'],
                ['apiAccess', 'API Access'],
              ].map(([key, label]) => (
                <label key={key} className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    className="h-4 w-4 rounded border-input"
                    {...form.register(`features.${key}` as any)}
                  />
                  <span>{label}</span>
                </label>
              ))}
            </div>
          </div>
          <Button type="submit" disabled={pending} className="w-full">
            {pending ? 'Menyimpan...' : 'Simpan'}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
