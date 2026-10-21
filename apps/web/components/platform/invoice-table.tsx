'use client';

import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import type { Invoice, InvoiceStatus } from '@/lib/api/billing';

const statusVariant: Record<string, 'success' | 'warning' | 'destructive' | 'secondary'> = {
  DRAFT: 'secondary',
  OPEN: 'warning',
  PAID: 'success',
  VOID: 'secondary',
  OVERDUE: 'destructive',
};

export function formatIDR(value: number | string): string {
  const n = typeof value === 'string' ? parseFloat(value) : value;
  if (!Number.isFinite(n)) return '-';
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(n);
}

export function formatDate(value?: string | null): string {
  if (!value) return '-';
  return new Date(value).toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

interface InvoiceTableProps {
  invoices: Invoice[];
  pending?: boolean;
  onMarkPaid: (id: string) => void;
  onMarkOverdue: (id: string) => void;
  onVoid: (id: string) => void;
}

export function InvoiceTable({
  invoices,
  pending,
  onMarkPaid,
  onMarkOverdue,
  onVoid,
}: InvoiceTableProps) {
  return (
    <div className="rounded-md border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Nomor</TableHead>
            <TableHead>Tenant</TableHead>
            <TableHead>Jatuh Tempo</TableHead>
            <TableHead>Jumlah</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="text-right">Aksi</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {invoices.map((inv) => (
            <TableRow key={inv.id}>
              <TableCell className="font-mono text-xs">{inv.number}</TableCell>
              <TableCell>{inv.tenant?.name ?? inv.tenantId}</TableCell>
              <TableCell>{formatDate(inv.dueAt)}</TableCell>
              <TableCell className="font-medium">{formatIDR(inv.amount)}</TableCell>
              <TableCell>
                <Badge variant={(statusVariant[inv.status] || 'secondary') as any}>
                  {inv.status}
                </Badge>
                {inv.paymentRef && (
                  <p className="text-xs text-muted-foreground mt-1">
                    {inv.paymentRef}
                  </p>
                )}
              </TableCell>
              <TableCell className="text-right">
                <div className="flex justify-end gap-1">
                  {inv.status !== 'PAID' && inv.status !== 'VOID' && (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={pending}
                      onClick={() => onMarkPaid(inv.id)}
                    >
                      Tandai Lunas
                    </Button>
                  )}
                  {inv.status === 'OPEN' && (
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={pending}
                      onClick={() => onMarkOverdue(inv.id)}
                    >
                      Menunggak
                    </Button>
                  )}
                  {inv.status !== 'VOID' && inv.status !== 'PAID' && (
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={pending}
                      onClick={() => onVoid(inv.id)}
                    >
                      Void
                    </Button>
                  )}
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
