'use client';

import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ErrorState } from '@/components/ui/data-states';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Activity,
  Cpu,
  HardDrive,
  Clock,
  Users,
  Building2,
  DollarSign,
  AlertTriangle,
  LifeBuoy,
  Package,
  Repeat,
  Receipt,
  FileText,
} from 'lucide-react';

const statusVariant: Record<string, 'success' | 'warning' | 'destructive' | 'secondary'> = {
  ACTIVE: 'success',
  TRIAL: 'warning',
  SUSPENDED: 'destructive',
  CANCELLED: 'secondary',
  EXPIRED: 'destructive',
  GRACE: 'warning',
  PAST_DUE: 'warning',
  OPEN: 'warning',
  ACKNOWLEDGED: 'warning',
  RESOLVED: 'success',
  ERROR: 'destructive',
};

function formatCurrency(value: number | null | undefined) {
  if (value == null) return '-';
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(value);
}

function formatNumber(value: number | null | undefined) {
  if (value == null) return '-';
  return new Intl.NumberFormat('id-ID').format(value);
}

function badgeFor(label: string) {
  return (
    <Badge variant={statusVariant[label] ?? 'secondary'}>
      {label}
    </Badge>
  );
}

export default function PlatformOverviewPage() {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['platform', 'overview'],
    queryFn: () => api.get<any>('/admin/platform/overview'),
    refetchInterval: 60_000,
  });

  const platform = data?.platform;
  const tenants = data?.tenants;
  const subscriptions = data?.subscriptions;
  const revenue = data?.revenue;
  const operations = data?.operations;

  if (error) {
    return <ErrorState onRetry={() => refetch()} />;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <LayoutDashboardIcon className="h-6 w-6" /> Platform Overview
          </h1>
          <p className="text-sm text-muted-foreground">
            Ringkasan seluruh tenant, paket, penagihan, dan operasi platform.
          </p>
        </div>
        <Button onClick={() => refetch()} size="sm">
          <ActivityIcon className="mr-2 h-4 w-4" />
          Refresh
        </Button>
      </div>

      {/* Top metrics row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Total Tenant</CardTitle>
            <Building2Icon className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">{formatNumber(tenants?.total)}</div>
            <p className="text-xs text-muted-foreground">
              {tenants?.byStatus?.ACTIVE ?? 0} aktif{' '}
              {tenants?.byStatus?.TRIAL ?? 0} trial{' '}
              {tenants?.byStatus?.SUSPENDED ?? 0} suspended
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">User Aktif 24 Jam</CardTitle>
            <UsersIcon className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">{formatNumber(operations?.activeUsers24h)}</div>
            <p className="text-xs text-muted-foreground">
              {operations?.openSupportTickets ?? 0} tiket,{' '}
              {operations?.openIncidents ?? 0} incident terbuka
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">MRR</CardTitle>
            <DollarSignIcon className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">{formatCurrency(revenue?.mrr)}</div>
            <p className="text-xs text-muted-foreground">
              ARR {formatCurrency(revenue?.arr)}, churn {revenue?.churnRate ?? 0}%
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Tagihan Tertunggak</CardTitle>
            <AlertTriangleIcon className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">
              {operations?.overdueInvoiceCount ?? 0}
            </div>
            <p className="text-xs text-muted-foreground">
              Outstanding {formatCurrency(revenue?.outstandingAmount)}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Platform & Subscriptions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Platform (Proses API)</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-3 gap-4">
              <div className="bg-muted/50 p-3 rounded-lg">
                <div className="text-xs text-muted-foreground">CPU</div>
                <div className="text-xl font-bold">{platform?.cpuUsagePct ?? '-'}%</div>
              </div>
              <div className="bg-muted/50 p-3 rounded-lg">
                <div className="text-xs text-muted-foreground">Memory</div>
                <div className="text-xl font-bold">
                  {platform ? `${(platform.memoryUsedMb / 1024).toFixed(1)} GB` : '-'}
                </div>
              </div>
              <div className="bg-muted/50 p-3 rounded-lg">
                <div className="text-xs text-muted-foreground">Uptime</div>
                <div className="text-xl font-bold">
                  {platform ? `${Math.floor(platform.uptimeSeconds / 3600)}h` : '-'}
                </div>
              </div>
            </div>
            <div className="text-xs text-muted-foreground mt-2">
              {platform?.nodeVersion ? `Node ${platform.nodeVersion}` : '-'} •{' '}
              {platform?.cpuCount ?? '-'} core • load {platform?.loadAverage1m ?? '-'}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Langganan (Subscription)</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid grid-cols-4 gap-2">
              <div>
                <div className="text-xs text-muted-foreground">Aktif</div>
                <div className="text-xl font-bold text-success-foreground">
                  {formatNumber(subscriptions?.active)}
                </div>
              </div>
              <div>
                <div className="text-xs text-muted-foreground">Trial</div>
                <div className="text-xl font-bold text-warning-foreground">
                  {formatNumber(subscriptions?.trial)}
                </div>
              </div>
              <div>
                <div className="text-xs text-muted-foreground">Past Due</div>
                <div className="text-xl font-bold text-destructive-foreground">
                  {formatNumber(subscriptions?.pastDue)}
                </div>
              </div>
              <div>
                <div className="text-xs text-muted-foreground">Total</div>
                <div className="text-xl font-bold">
                  {formatNumber(
                    (Object.values(subscriptions?.byStatus ?? {}) as number[]).reduce(
                      (s: number, n: number) => s + n,
                      0,
                    ),
                  )}
                </div>
              </div>
            </div>
            <div className="mt-4">
              <div className="text-xs text-muted-foreground mb-1">Distribusi Status</div>
              {Object.entries(subscriptions?.byStatus ?? {}).map(([status, count]) => (
                <div key={status} className="flex items-center justify-between py-1 text-sm">
                  <span>{status}</span>
                  <Badge variant={statusVariant[status] ?? 'secondary'}>
                    {formatNumber(count as number)}
                  </Badge>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Revenue & Operations */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Revenue</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-3 gap-4">
              <div className="bg-muted/50 p-3 rounded-lg">
                <div className="text-xs text-muted-foreground">MRR</div>
                <div className="text-xl font-bold">{formatCurrency(revenue?.mrr)}</div>
              </div>
              <div className="bg-muted/50 p-3 rounded-lg">
                <div className="text-xs text-muted-foreground">ARR</div>
                <div className="text-xl font-bold">{formatCurrency(revenue?.arr)}</div>
              </div>
              <div className="bg-muted/50 p-3 rounded-lg">
                <div className="text-xs text-muted-foreground">ARPU</div>
                <div className="text-xl font-bold">{formatCurrency(revenue?.arpu)}</div>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-4">
              <div className="bg-muted/50 p-3 rounded-lg">
                <div className="text-xs text-muted-foreground">Outstanding</div>
                <div className="text-xl font-bold">{formatCurrency(revenue?.outstandingAmount)}</div>
              </div>
              <div className="bg-muted/50 p-3 rounded-lg">
                <div className="text-xs text-muted-foreground">Overdue</div>
                <div className="text-xl font-bold">{formatCurrency(revenue?.overdueAmount)}</div>
              </div>
              <div className="bg-muted/50 p-3 rounded-lg">
                <div className="text-xs text-muted-foreground">Paid 30d</div>
                <div className="text-xl font-bold">{formatCurrency(revenue?.paidLast30Amount)}</div>
              </div>
            </div>
            <div className="text-xs text-muted-foreground">
              Churn: {revenue?.churnRate ?? 0}% • Overdue invoices:{' '}
              {revenue?.overdueInvoices ?? 0}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Operasi</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Metrik</TableHead>
                  <TableHead className="text-right">Nilai</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                <TableRow>
                  <TableCell>Integration Error</TableCell>
                  <TableCell className="text-right font-mono">
                    {operations?.integrationErrors ?? 0}
                  </TableCell>
                </TableRow>
                <TableRow>
                  <TableCell>Open Incidents</TableCell>
                  <TableCell className="text-right font-mono">
                    {operations?.openIncidents ?? 0}
                  </TableCell>
                </TableRow>
                <TableRow>
                  <TableCell>Open Support Tickets</TableCell>
                  <TableCell className="text-right font-mono">
                    {operations?.openSupportTickets ?? 0}
                  </TableCell>
                </TableRow>
                <TableRow>
                  <TableCell>Overdue Invoice Count</TableCell>
                  <TableCell className="text-right font-mono">
                    {operations?.overdueInvoiceCount ?? 0}
                  </TableCell>
                </TableRow>
                <TableRow>
                  <TableCell>Overdue Invoice Amount</TableCell>
                  <TableCell className="text-right font-mono">
                    {formatCurrency(operations?.overdueInvoiceAmount)}
                  </TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>

      {/* Quick navigation */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Pintasan Platform</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <NavCard href="/admin/platform/health" label="Platform Health" icon={<ActivityIcon />} />
            <NavCard href="/admin/platform/incidents" label="Incidents" icon={<AlertTriangleIcon />} />
            <NavCard href="/admin/platform/support" label="Support Tickets" icon={<LifeBuoyIcon />} />
            <NavCard href="/admin/platform/plans" label="Paket" icon={<PackageIcon />} />
            <NavCard href="/admin/platform/subscriptions" label="Langganan" icon={<RepeatIcon />} />
            <NavCard href="/admin/platform/invoices" label="Invoice" icon={<ReceiptIcon />} />
            <NavCard href="/admin/platform/usage" label="Usage" icon={<BarChart3Icon />} />
            <NavCard href="/admin/platform/access-logs" label="Access Logs" icon={<FileTextIcon />} />
          </div>
        </CardContent>
      </Card>

      <p className="text-xs text-muted-foreground">
        Terakhir diperbarui:{' '}
        {data?.generatedAt ? new Date(data.generatedAt).toLocaleString('id-ID') : '-'}
      </p>
    </div>
  );
}

function LayoutDashboardIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <rect width="18" height="18" x="3" y="3" rx="2" ry="2" />
      <line x1="3" y1="9" x2="9" y2="9" />
      <line x1="9" y1="3" x2="9" y2="9" />
      <line x1="15" y1="3" x2="21" y2="3" />
      <line x1="21" y1="3" x2="21" y2="9" />
      <line x1="21" y1="9" x2="21" y2="9" />
      <line x1="15" y1="15" x2="21" y2="15" />
      <line x1="9" y1="21" x2="15" y2="21" />
      <line x1="15" y1="21" x2="15" y2="15" />
      <line x1="9" y1="21" x2="9" y2="15" />
      <line x1="15" y1="15" x2="15" y2="9" />
      <line x1="3" y1="21" x2="9" y2="21" />
      <line x1="3" y1="15" x2="9" y2="15" />
      <line x1="3" y1="9" x2="3" y2="21" />
    </svg>
  );
}

function ActivityIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
    </svg>
  );
}

function Building2Icon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <path d="M13 2V6h8L13 2z" />
      <path d="M1 18v6h10.8c.4 0 .8-.2 1.1-.6l1.6-1.7c.4-.3.6-.8.5-1.3L16 18H22v-5c0-.9-.6-1.6-1.4-1.9l-3-1.1c-.3-.1-.7-.1-1 .1l-3 1.2c-.4.2-.7.6-.7 1.1z" />
      <path d="M3 3v13h18V3H13v6h-8V3z" />
    </svg>
  );
}

function UsersIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13A4 4 0 0 1 20 7.87V21" />
    </svg>
  );
}

function DollarSignIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <line x1="12" y1="1" x2="12" y2="23" />
      <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
    </svg>
  );
}

function AlertTriangleIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <path d="m21.73 18.08-11.39-6.57a1.12 1.12 0 0 1 0-1.94L21.73 5.92a1.12 1.12 0 0 1 1.77.78l2.95 13.6a1.12 1.12 0 0 1-1.26 1.78l-11.39-2.22a1.12 1.12 0 0 1-1.24-.14z" />
    </svg>
  );
}

function LifeBuoyIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <circle cx="12" cy="12" r="10" />
      <path d="M9.09 9.09A6 6 0 0 1 12 13a6 6 0 0 1 2.91-3.91" />
      <path d="M12 13v4" />
      <path d="M12 7v4" />
      <path d="M5 12h4" />
      <path d="M15 12h4" />
    </svg>
  );
}

function PackageIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <line x1="16.5" y1="9.4" x2="7.5" y2="4.29" />
      <path d="m21 16-8-8-8 8v4l8-8z" />
      <path d="M17 11l5 5" />
    </svg>
  );
}

function RepeatIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <path d="M17 2v6a3 3 0 0 1 3 3v2a9 9 0 0 1-9-9V2" />
      <path d="M7 2v6a3 3 0 0 0-3 3v2a9 9 0 0 0 9-9V2" />
    </svg>
  );
}

function ReceiptIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <path d="M4 2v16l2.5-1L4 10l2.5-1L4 6l2.5-1L4 2z" />
    </svg>
  );
}

function FileTextIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <polyline points="14 2 14 8 20 8" />
      <line x1="16" y1="13" x2="8" y2="13" />
      <line x1="16" y1="17" x2="8" y2="17" />
      <polyline points="10 9 9 9 8 9" />
    </svg>
  );
}

function BarChart3Icon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <line x1="18" y1="20" x2="18" y2="10" />
      <line x1="12" y1="20" x2="12" y2="4" />
      <line x1="6" y1="20" x2="6" y2="14" />
    </svg>
  );
}

function CpuIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <rect width="20" height="12" x="2" y="6" rx="2" ry="2" />
      <path d="M6 6h.01M18 6h.01M6 12h.01M18 12h.01M6 18h.01M18 18h.01" />
    </svg>
  );
}

function HardDriveIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <path d="M22 18H2L5 8h17l3 10z" />
      <line x1="2" y1="14" x2="7" y2="14" />
      <line x1="5" y1="4" x2="19" y2="4" />
    </svg>
  );
}

function ClockIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <circle cx="12" cy="12" r="10" />
      <polyline points="12 6 12 12 16 14" />
    </svg>
  );
}

function NavCard({
  href,
  label,
  icon,
}: {
  href: string;
  label: string;
  icon: React.ReactNode;
}) {
  return (
    <Link href={href} className="flex flex-col items-center gap-2 p-3 rounded-lg border bg-muted/50 hover:bg-muted/80 transition-colors">
      <div className="p-2 rounded bg-primary/10 text-primary">{icon}</div>
      <span className="text-xs font-medium">{label}</span>
    </Link>
  );
}

import Link from 'next/link';
