'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import {
  useEssProfile,
  useEssPreferences,
  useUpdateEssPreferences,
  useUpdateEssProfile,
  useOwnProfileChangeRequests,
} from '@/lib/hooks/ess';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Skeleton } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/ui/data-states';
import { Clock, CalendarDays, Wallet, User, Bell, ChevronLeft, Pencil, X, Check } from 'lucide-react';

interface ProfileData {
  fullName?: string;
  employeeId?: string;
  idCardNumber?: string;
  email?: string;
  phone?: string;
  alternativePhone?: string;
  birthDate?: string;
  birthPlace?: string;
  gender?: string;
  religion?: string;
  maritalStatus?: string;
  address?: string;
  city?: string;
  province?: string;
  postalCode?: string;
  emergencyContact?: string;
  emergencyPhone?: string;
  taxIdNumber?: string;
  socialSecurityNumber?: string;
  startDate?: string;
  profilePicture?: string;
}

interface PreferencesData {
  emailNotifications?: boolean;
  pushNotifications?: boolean;
}

interface ChangeRequest {
  id: string;
  fields: Record<string, string>;
  status: string;
  requestedAt: string;
  note?: string | null;
}

// Bidang dasar: diperbarui langsung. Bidang sensitif: butuh persetujuan HR (BR-02).
const BASIC_FIELDS = [
  { key: 'fullName', label: 'Nama Lengkap', type: 'text' },
  { key: 'phone', label: 'Telepon', type: 'text' },
  { key: 'alternativePhone', label: 'Telepon Alternatif', type: 'text' },
  { key: 'birthDate', label: 'Tanggal Lahir', type: 'date' },
  { key: 'birthPlace', label: 'Tempat Lahir', type: 'text' },
  { key: 'religion', label: 'Agama', type: 'text' },
  { key: 'address', label: 'Alamat', type: 'text' },
  { key: 'city', label: 'Kota', type: 'text' },
  { key: 'province', label: 'Provinsi', type: 'text' },
  { key: 'postalCode', label: 'Kode Pos', type: 'text' },
  { key: 'emergencyContact', label: 'Kontak Darurat', type: 'text' },
  { key: 'emergencyPhone', label: 'Telepon Darurat', type: 'text' },
] as const;

function getInitials(name?: string) {
  if (!name) return '?';
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');
}

function formatDate(value?: string) {
  if (!value) return '-';
  const d = new Date(value);
  if (isNaN(d.getTime())) return value;
  return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
}

export default function EssProfilePage() {
  const { data: rawProfile, isLoading: profileLoading, error: profileError, refetch: refetchProfile } = useEssProfile();
  const { data: rawPrefs, isLoading: prefsLoading, error: prefsError, refetch: refetchPrefs } = useEssPreferences();
  const updatePrefs = useUpdateEssPreferences();
  const updateProfile = useUpdateEssProfile();
  const { data: changeRequests = [] } = useOwnProfileChangeRequests();

  // Riwayat jabatan terkini (posisi & departemen) untuk tampilan profil.
  const { data: employments } = useQuery({
    queryKey: ['ess', 'profile', 'employment'],
    queryFn: () => api.get<any[]>('/ess/profile/employment'),
  });
  const latestEmployment = employments?.[0];

  const profile = rawProfile as ProfileData | undefined;
  const prefs = (rawPrefs ?? {}) as PreferencesData;

  const [emailNotifications, setEmailNotifications] = useState<boolean>(false);
  const [pushNotifications, setPushNotifications] = useState<boolean>(false);
  const [saved, setSaved] = useState<boolean>(false);

  // Mode edit profil mandiri (ESS).
  const [editMode, setEditMode] = useState(false);
  const [form, setForm] = useState<Record<string, string>>({});
  const [sensitive, setSensitive] = useState<{ taxIdNumber?: string; socialSecurityNumber?: string }>({});
  const [flash, setFlash] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (rawPrefs) {
      setEmailNotifications(!!prefs.emailNotifications);
      setPushNotifications(!!prefs.pushNotifications);
      setSaved(false);
    }
  }, [rawPrefs, prefs.emailNotifications, prefs.pushNotifications]);

  const isLoading = profileLoading || prefsLoading;
  const error = profileError || prefsError;

  const handleSave = async () => {
    try {
      await updatePrefs.mutateAsync({ emailNotifications, pushNotifications });
      setSaved(true);
    } catch {
      /* ignore */
    }
  };

  const startEdit = () => {
    if (!profile) return;
    const next: Record<string, string> = {};
    for (const f of BASIC_FIELDS) {
      const v = (profile as Record<string, unknown>)[f.key];
      if (f.key === 'birthDate' && typeof v === 'string') {
        next[f.key] = v.slice(0, 10);
      } else {
        next[f.key] = typeof v === 'string' ? v : '';
      }
    }
    setForm(next);
    setSensitive({});
    setFormError(null);
    setFlash(null);
    setEditMode(true);
  };

  const cancelEdit = () => {
    setEditMode(false);
    setFormError(null);
  };

  const handleProfileSave = async () => {
    setFormError(null);
    const payload: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(form)) {
      if (value !== '' && value != null) payload[key] = value;
    }
    if (sensitive.taxIdNumber?.trim()) payload.taxIdNumber = sensitive.taxIdNumber.trim();
    if (sensitive.socialSecurityNumber?.trim()) {
      payload.socialSecurityNumber = sensitive.socialSecurityNumber.trim();
    }

    if (Object.keys(payload).length === 0) {
      setFormError('Tidak ada perubahan untuk disimpan.');
      return;
    }

    try {
      const res = await updateProfile.mutateAsync(payload);
      await refetchProfile();
      setEditMode(false);
      setFlash(
        res?.message ??
          (res?.pendingSensitiveChanges
            ? 'Data dasar diperbarui. Perubahan NPWP/BPJS menunggu persetujuan HR Admin.'
            : 'Profil berhasil diperbarui.'),
      );
    } catch (e) {
      setFormError(e instanceof Error ? e.message : 'Gagal memperbarui profil');
    }
  };

  const profileRows: { label: string; value?: string }[] = [
    { label: 'NIK', value: profile?.idCardNumber },
    { label: 'Email', value: profile?.email },
    { label: 'Telepon', value: profile?.phone },
    { label: 'Telepon Alternatif', value: profile?.alternativePhone },
    { label: 'Tempat, Tanggal Lahir', value: [profile?.birthPlace, formatDate(profile?.birthDate)].filter(Boolean).join(', ') },
    { label: 'Jenis Kelamin', value: profile?.gender === 'MALE' ? 'Laki-laki' : profile?.gender === 'FEMALE' ? 'Perempuan' : undefined },
    { label: 'Agama', value: profile?.religion },
    { label: 'Status Nikah', value: profile?.maritalStatus },
    { label: 'Alamat', value: [profile?.address, profile?.city, profile?.province].filter(Boolean).join(', ') },
    { label: 'Kode Pos', value: profile?.postalCode },
    { label: 'Kontak Darurat', value: [profile?.emergencyContact, profile?.emergencyPhone].filter(Boolean).join(' — ') },
    { label: 'NPWP', value: profile?.taxIdNumber },
    { label: 'BPJS', value: profile?.socialSecurityNumber },
    { label: 'Posisi', value: latestEmployment?.position?.name },
    { label: 'Departemen', value: latestEmployment?.department?.name },
    { label: 'Tanggal Bergabung', value: formatDate(profile?.startDate) },
  ];


  return (
    <div className="mx-auto max-w-md pb-20">
      {/* Header */}
      <div className="sticky top-0 z-10 flex items-center gap-2 border-b bg-background px-4 py-3">
        <Link href="/ess" aria-label="Kembali">
          <ChevronLeft className="h-6 w-6 text-foreground" />
        </Link>
        <h1 className="text-lg font-bold">Profil</h1>
      </div>

      {isLoading ? (
        <div className="space-y-4 p-4">
          <Skeleton className="h-28 w-full rounded-xl" />
          <Skeleton className="h-64 w-full rounded-xl" />
          <Skeleton className="h-32 w-full rounded-xl" />
        </div>
      ) : error ? (
        <ErrorState
          onRetry={() => {
            refetchProfile();
            refetchPrefs();
          }}
        />
      ) : (
        <>
          {/* Profile Card */}
          <Card className="rounded-none border-x-0 border-t-0 p-5 shadow-none">
            <div className="flex flex-col items-center text-center">
              <Avatar className="h-20 w-20">
                <AvatarFallback className="bg-primary/10 text-xl font-bold text-primary">
                  {getInitials(profile?.fullName)}
                </AvatarFallback>
              </Avatar>
              <h2 className="mt-3 text-xl font-bold">{profile?.fullName ?? 'Karyawan'}</h2>
              <p className="text-sm text-muted-foreground">{profile?.employeeId ?? '-'}</p>
            </div>
          </Card>

          {/* Flash message hasil simpan */}
          {flash && (
            <div className="mx-4 mb-2 rounded-md border border-green-200 bg-green-50 px-4 py-2 text-xs text-green-800 dark:border-green-900 dark:bg-green-950 dark:text-green-200">
              {flash}
            </div>
          )}

          {/* Detail Card */}
          <div className="px-4 py-2">
            <Card className="p-4">
              <div className="mb-2 flex items-center justify-between">
                <h3 className="text-sm font-semibold">Data Profil</h3>
                {!editMode ? (
                  <Button size="sm" variant="outline" onClick={startEdit}>
                    <Pencil className="mr-1 h-4 w-4" />
                    Edit Profil
                  </Button>
                ) : (
                  <div className="flex gap-2">
                    <Button size="sm" variant="outline" onClick={cancelEdit} disabled={updateProfile.isPending}>
                      <X className="mr-1 h-4 w-4" />
                      Batal
                    </Button>
                    <Button size="sm" onClick={handleProfileSave} disabled={updateProfile.isPending}>
                      <Check className="mr-1 h-4 w-4" />
                      {updateProfile.isPending ? 'Menyimpan…' : 'Simpan'}
                    </Button>
                  </div>
                )}
              </div>

              {formError && (
                <p className="mb-2 rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive">
                  {formError}
                </p>
              )}

              {!editMode ? (
                <div className="divide-y">
                  {profileRows.map((row) => (
                    <div key={row.label} className="flex items-center justify-between px-1 py-3">
                      <span className="text-sm text-muted-foreground">{row.label}</span>
                      <span className="max-w-[60%] truncate text-sm font-medium text-right">{row.value ?? '-'}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="space-y-3">
                  {BASIC_FIELDS.map((f) => (
                    <div key={f.key} className="space-y-1">
                      <Label htmlFor={f.key} className="text-xs text-muted-foreground">
                        {f.label}
                      </Label>
                      <Input
                        id={f.key}
                        type={f.type}
                        value={form[f.key] ?? ''}
                        onChange={(e) => setForm((prev) => ({ ...prev, [f.key]: e.target.value }))}
                        className="h-9"
                      />
                    </div>
                  ))}
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <Label htmlFor="gender" className="text-xs text-muted-foreground">Jenis Kelamin</Label>
                      <select
                        id="gender"
                        value={form.gender ?? ''}
                        onChange={(e) => setForm((prev) => ({ ...prev, gender: e.target.value }))}
                        className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                      >
                        <option value="">—</option>
                        <option value="MALE">Laki-laki</option>
                        <option value="FEMALE">Perempuan</option>
                      </select>
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="maritalStatus" className="text-xs text-muted-foreground">Status Nikah</Label>
                      <select
                        id="maritalStatus"
                        value={form.maritalStatus ?? ''}
                        onChange={(e) => setForm((prev) => ({ ...prev, maritalStatus: e.target.value }))}
                        className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                      >
                        <option value="">—</option>
                        <option value="SINGLE">Single</option>
                        <option value="MARRIED">Menikah</option>
                        <option value="DIVORCED">Cerai</option>
                        <option value="WIDOWED">Duda/Janda</option>
                      </select>
                    </div>
                  </div>

                  <div className="rounded-md border border-amber-200 bg-amber-50 p-3 dark:border-amber-900 dark:bg-amber-950">
                    <p className="mb-2 text-xs font-medium text-amber-800 dark:text-amber-200">
                      Data Sensitif — perubahan memerlukan persetujuan HR Admin
                    </p>
                    <div className="space-y-2">
                      <div className="space-y-1">
                        <Label htmlFor="taxIdNumber" className="text-xs text-muted-foreground">
                          NPWP {profile?.taxIdNumber ? `(saat ini: ${profile.taxIdNumber})` : ''}
                        </Label>
                        <Input
                          id="taxIdNumber"
                          value={sensitive.taxIdNumber ?? ''}
                          onChange={(e) => setSensitive((prev) => ({ ...prev, taxIdNumber: e.target.value }))}
                          placeholder="Kosongkan bila tidak berubah"
                          className="h-9"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="socialSecurityNumber" className="text-xs text-muted-foreground">
                          BPJS {profile?.socialSecurityNumber ? `(saat ini: ${profile.socialSecurityNumber})` : ''}
                        </Label>
                        <Input
                          id="socialSecurityNumber"
                          value={sensitive.socialSecurityNumber ?? ''}
                          onChange={(e) =>
                            setSensitive((prev) => ({ ...prev, socialSecurityNumber: e.target.value }))
                          }
                          placeholder="Kosongkan bila tidak berubah"
                          className="h-9"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </Card>
          </div>

          {/* Status permintaan perubahan sensitif (BR-02) */}
          {changeRequests.length > 0 && (
            <div className="px-4 py-2">
              <Card className="p-4">
                <h3 className="mb-3 text-sm font-semibold">Riwayat Permintaan Perubahan</h3>
                <div className="space-y-3">
                  {changeRequests.slice(0, 5).map((cr) => (
                    <div key={cr.id} className="flex items-start justify-between gap-2 text-sm">
                      <div>
                        <p className="text-xs text-muted-foreground">{formatDate(cr.requestedAt)}</p>
                        {Object.entries(cr.fields ?? {}).map(([key, value]) => (
                          <p key={key} className="text-xs">
                            {key === 'taxIdNumber' ? 'NPWP' : key === 'socialSecurityNumber' ? 'BPJS' : key}:{' '}
                            {String(value)}
                          </p>
                        ))}
                        {cr.note && (
                          <p className="mt-0.5 text-xs italic text-muted-foreground">Catatan HR: {cr.note}</p>
                        )}
                      </div>
                      <Badge
                        variant={
                          cr.status === 'APPROVED' ? 'success' : cr.status === 'PENDING' ? 'warning' : 'secondary'
                        }
                        className="shrink-0 text-xs"
                      >
                        {cr.status === 'APPROVED' ? 'Disetujui' : cr.status === 'PENDING' ? 'Menunggu' : 'Ditolak'}
                      </Badge>
                    </div>
                  ))}
                </div>
              </Card>
            </div>
          )}

          {/* Preferences Card */}
          <div className="px-4 py-2">
            <Card className="p-4">
              <h3 className="mb-3 text-sm font-semibold">Preferensi</h3>
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <Label htmlFor="email-notif" className="text-sm">Notifikasi Email</Label>
                    <p className="text-xs text-muted-foreground">Terima pemberitahuan via email</p>
                  </div>
                  <Switch
                    id="email-notif"
                    checked={emailNotifications}
                    onCheckedChange={setEmailNotifications}
                  />
                </div>

                <div className="flex items-center justify-between">
                  <div>
                    <Label htmlFor="push-notif" className="text-sm">Notifikasi Push</Label>
                    <p className="text-xs text-muted-foreground">Terima pemberitahuan push di perangkat</p>
                  </div>
                  <Switch
                    id="push-notif"
                    checked={pushNotifications}
                    onCheckedChange={setPushNotifications}
                  />
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between">
                <div>
                  {saved && !updatePrefs.isPending && (
                    <Badge variant="secondary" className="text-xs">Tersimpan</Badge>
                  )}
                </div>
                <Button onClick={handleSave} disabled={updatePrefs.isPending}>
                  {updatePrefs.isPending ? 'Menyimpan...' : 'Simpan'}
                </Button>
              </div>
            </Card>
          </div>
        </>
      )}

      {/* Bottom Navigation */}
      <div className="fixed inset-x-0 bottom-0 mx-auto max-w-md border-t bg-background">
        <div className="flex justify-around py-2">
          {[
            { href: '/ess', label: 'Home', icon: Clock, active: false },
            { href: '/ess/leave', label: 'Cuti', icon: CalendarDays, active: false },
            { href: '/ess/expense', label: 'Klaim', icon: Wallet, active: false },
            { href: '/ess/profile', label: 'Profil', icon: User, active: true },
            { href: '/ess/notifications', label: 'Notif', icon: Bell, active: false },
          ].map((item) => (
            <Link key={item.label} href={item.href}>
              <div className={`flex flex-col items-center gap-0.5 px-3 py-1 ${item.active ? 'text-primary' : 'text-muted-foreground'}`}>
                <item.icon className="h-5 w-5" />
                <span className="text-[10px]">{item.label}</span>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
