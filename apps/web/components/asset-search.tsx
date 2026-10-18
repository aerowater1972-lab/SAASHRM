'use client';

import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { searchAssets } from '@/lib/api/benefits';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

interface Props {
  value: string;
  onChange: (assetId: string, label: string) => void;
  label?: string;
  /** Batasi status aset, mis. `AVAILABLE` saat pemenuhan permintaan. */
  status?: string;
}

/**
 * Pemilih aset berbasis pencarian — cerminan dari `EmployeeSearch`
 * (`components/employee-search.tsx`) untuk field `assetId`.
 */
export function AssetSearch({ value, onChange, label = 'Cari Aset', status }: Props) {
  const [search, setSearch] = useState('');
  const [selectedLabel, setSelectedLabel] = useState('');

  const { data } = useQuery({
    queryKey: ['asset-picker', search, status],
    queryFn: () => searchAssets({ q: search, status, limit: 8 }),
    enabled: search.length >= 1,
  });

  // Jika nilai dibersihkan dari luar (mis. form.reset), hapus juga labelnya.
  useEffect(() => {
    if (!value) setSelectedLabel('');
  }, [value]);

  return (
    <div className="space-y-2">
      <Label>{label}</Label>
      <Input
        value={search}
        onChange={(e) => {
          setSearch(e.target.value);
          if (value) onChange('', '');
        }}
        placeholder="Kode atau nama aset…"
      />
      {search.length >= 1 && (
        <div className="border rounded-md max-h-40 overflow-y-auto">
          {!data && <p className="p-2 text-sm text-muted-foreground">Ketik untuk mencari…</p>}
          {data && data.length === 0 && <p className="p-2 text-sm text-muted-foreground">Aset tidak ditemukan</p>}
          {data?.map((asset: any) => (
            <button
              key={asset.id}
              type="button"
              className={`w-full text-left px-3 py-1.5 text-sm hover:bg-muted transition-colors ${
                value === asset.id ? 'bg-muted font-medium' : ''
              }`}
              onClick={() => {
                onChange(asset.id, `${asset.name} (${asset.code})`);
                setSelectedLabel(`${asset.name} (${asset.code})`);
                setSearch('');
              }}
            >
              {asset.name} <span className="text-muted-foreground font-mono text-xs">{asset.code}</span>
            </button>
          ))}
        </div>
      )}
      {value && !search && <p className="text-xs text-muted-foreground">Dipilih: {selectedLabel || value}</p>}
    </div>
  );
}