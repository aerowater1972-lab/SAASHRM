'use client';

import { useState, useEffect, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useForm, useCreateForm, useUpdateForm, useFormTemplates } from '@/lib/hooks/use-forms';
import { useDepartments, useGrades } from '@/lib/hooks/organization';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { PageSkeleton } from '@/components/ui/data-states';
import { ArrowLeft, Plus, Trash2, ChevronUp, ChevronDown, FileText } from 'lucide-react';

interface BuilderField {
  id?: string;
  label: string;
  description: string;
  fieldType: string;
  options: string[];
  isRequired: boolean;
  order: number;
  placeholder: string;
  conditionalEnabled: boolean;
  condFieldId: string;
  condOperator: string;
  condValue: string;
}

const FIELD_TYPES = [
  { value: 'TEXT', label: 'Teks Singkat' },
  { value: 'TEXTAREA', label: 'Teks Panjang' },
  { value: 'NUMBER', label: 'Angka' },
  { value: 'DATE', label: 'Tanggal' },
  { value: 'SINGLE_CHOICE', label: 'Pilihan Tunggal' },
  { value: 'MULTIPLE_CHOICE', label: 'Pilihan Ganda' },
  { value: 'DROPDOWN', label: 'Dropdown' },
  { value: 'RATING', label: 'Rating 1-5' },
  { value: 'LIKERT_5', label: 'Likert 1-5' },
  { value: 'NPS', label: 'eNPS (0-10)' },
  { value: 'BOOLEAN', label: 'Ya / Tidak' },
];

const CHOICE_FIELD_TYPES = ['SINGLE_CHOICE', 'MULTIPLE_CHOICE', 'DROPDOWN'];

const COND_OPERATORS = [
  { value: 'equals', label: 'sama dengan' },
  { value: 'not_equals', label: 'tidak sama dengan' },
  { value: 'in', label: 'salah satu dari' },
  { value: 'not_in', label: 'bukan salah satu dari' },
  { value: 'is_answered', label: 'sudah diisi' },
];

const emptyField = (order: number): BuilderField => ({
  label: '',
  description: '',
  fieldType: 'TEXT',
  options: [],
  isRequired: false,
  order,
  placeholder: '',
  conditionalEnabled: false,
  condFieldId: '',
  condOperator: 'equals',
  condValue: '',
});

export default function FormBuilderPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <FormBuilderContent />
    </Suspense>
  );
}

function FormBuilderContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const editId = searchParams.get('id');

  const { data: existing, isLoading: loadingExisting } = useForm(editId || '');
  const createMutation = useCreateForm();
  const updateMutation = useUpdateForm(editId || '');
  const { data: templates } = useFormTemplates();

  const { data: departments } = useDepartments();
  const { data: grades } = useGrades();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [type, setType] = useState('FORM');
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [allowMultiple, setAllowMultiple] = useState(true);
  const [targetDepartments, setTargetDepartments] = useState<string[]>([]);
  const [targetGrades, setTargetGrades] = useState<string[]>([]);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [thankYouMessage, setThankYouMessage] = useState('');
  const [fields, setFields] = useState<BuilderField[]>([emptyField(0)]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!existing) return;
    setTitle(existing.title);
    setDescription(existing.description || '');
    setType(existing.type);
    setIsAnonymous(existing.isAnonymous);
    setAllowMultiple(existing.allowMultipleResponses);
    if (existing.targetScope) {
      try {
        const scope = typeof existing.targetScope === 'string' ? JSON.parse(existing.targetScope) : existing.targetScope;
        setTargetDepartments(scope.departmentIds || scope.departments || []);
        setTargetGrades(scope.gradeIds || scope.grades || []);
      } catch {}
    }
    setStartDate(existing.startDate ? existing.startDate.split('T')[0] : '');
    setEndDate(existing.endDate ? existing.endDate.split('T')[0] : '');
    setThankYouMessage(existing.thankYouMessage || '');
    if (existing.fields && existing.fields.length > 0) {
      setFields(existing.fields.map((f: any) => ({
        id: f.id,
        label: f.label,
        description: f.description || '',
        fieldType: f.fieldType,
        options: Array.isArray(f.options) ? f.options.map(String) : [],
        isRequired: f.isRequired,
        order: f.order,
        placeholder: f.placeholder || '',
        conditionalEnabled: !!f.conditionalLogic?.fieldId,
        condFieldId: f.conditionalLogic?.fieldId || '',
        condOperator: f.conditionalLogic?.operator || 'equals',
        condValue: f.conditionalLogic?.value !== undefined && f.conditionalLogic?.value !== null ? String(f.conditionalLogic.value) : '',
      })));
    }
  }, [existing]);

  function addField() {
    setFields([...fields, emptyField(fields.length)]);
  }

  function removeField(idx: number) {
    if (fields.length <= 1) return;
    setFields(fields.filter((_, i) => i !== idx).map((f, i) => ({ ...f, order: i })));
  }

  function moveField(idx: number, dir: -1 | 1) {
    const target = idx + dir;
    if (target < 0 || target >= fields.length) return;
    const updated = [...fields];
    [updated[idx], updated[target]] = [updated[target], updated[idx]];
    setFields(updated.map((f, i) => ({ ...f, order: i })));
  }

  function updateField(idx: number, patch: Partial<BuilderField>) {
    const updated = [...fields];
    updated[idx] = { ...updated[idx], ...patch };
    setFields(updated);
  }

  function applyTemplate(key: string) {
    const tpl = (templates || []).find((t) => t.key === key);
    if (!tpl) return;
    setType(tpl.type);
    setFields(tpl.fields.map((f, i) => {
      const anyF = f as any;
      const cond = anyF.conditionalLogic;
      return {
        label: f.label,
        description: (f.description as any) || '',
        fieldType: f.fieldType,
        options: Array.isArray(f.options) ? f.options.map(String) : [],
        isRequired: !!f.isRequired,
        order: i,
        placeholder: '',
        conditionalEnabled: !!cond?.fieldId,
        condFieldId: cond?.fieldId || '',
        condOperator: cond?.operator || 'equals',
        condValue: cond?.value !== undefined && cond?.value !== null ? String(cond.value) : '',
      };
    }));
  }

  async function handleSave() {
    setError('');
    if (!title.trim()) { setError('Judul form harus diisi.'); return; }
    if (fields.some((f) => !f.label.trim())) { setError('Semua field harus memiliki label.'); return; }
    if (fields.some((f) => CHOICE_FIELD_TYPES.includes(f.fieldType) && f.options.filter((o) => o.trim()).length === 0)) {
      setError('Field pilihan ganda/dropdown harus memiliki minimal satu opsi.');
      return;
    }
    if (startDate && endDate && new Date(startDate) > new Date(endDate)) {
      setError('Tanggal mulai tidak boleh setelah tanggal selesai.');
      return;
    }

    setSaving(true);
    try {
      const payload: any = {
        title: title.trim(),
        description: description.trim() || undefined,
        type,
        isAnonymous,
        allowMultipleResponses: allowMultiple,
        targetScope: JSON.stringify({ departmentIds: targetDepartments, gradeIds: targetGrades }),
        startDate: startDate ? new Date(startDate).toISOString() : undefined,
        endDate: endDate ? new Date(endDate).toISOString() : undefined,
        thankYouMessage: thankYouMessage.trim() || undefined,
        fields: fields.map((f, idx) => ({
          ...(f.id ? { id: f.id } : {}),
          label: f.label.trim(),
          description: f.description.trim() || undefined,
          fieldType: f.fieldType,
          options: CHOICE_FIELD_TYPES.includes(f.fieldType) ? f.options.map((o) => o.trim()).filter(Boolean) : undefined,
          isRequired: f.isRequired,
          order: idx,
          placeholder: f.placeholder.trim() || undefined,
          conditionalLogic: f.conditionalEnabled && f.condFieldId
            ? {
                fieldId: f.condFieldId,
                operator: f.condOperator,
                ...(f.condOperator !== 'is_answered' ? { value: f.condValue } : {}),
              }
            : undefined,
        })),
      };

      if (editId) {
        await updateMutation.mutateAsync(payload);
      } else {
        await createMutation.mutateAsync(payload);
      }
      router.push('/forms');
    } catch (e: any) {
      setError(e?.response?.data?.message || e?.message || 'Gagal menyimpan form');
    } finally {
      setSaving(false);
    }
  }

  if (editId && loadingExisting) return <PageSkeleton />;

  const fieldChoicesFor = (idx: number) =>
    fields.slice(0, idx).filter((f) => f.label.trim());


  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="icon" aria-label="Kembali" onClick={() => router.back()}><ArrowLeft className="h-5 w-5" /></Button>
        <h1 className="text-2xl font-bold tracking-tight">{editId ? 'Edit Form' : 'Form Baru'}</h1>
      </div>

      {error && <div className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">{error}</div>}

      {!editId && templates && templates.length > 0 && (
        <Card>
          <CardHeader className="pb-3"><CardTitle className="text-sm">Mulai dari Template</CardTitle></CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            {templates.map((tpl) => (
              <Button key={tpl.key} variant="outline" size="sm" onClick={() => applyTemplate(tpl.key)} title={tpl.description}>
                <FileText className="mr-2 h-4 w-4" />{tpl.name}
              </Button>
            ))}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader><CardTitle className="text-sm">Informasi Form</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label>Judul Form</Label>
            <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Masukkan judul form" />
          </div>
          <div className="space-y-2">
            <Label>Deskripsi</Label>
            <Input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Deskripsi singkat (opsional)" />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>Tipe</Label>
              <Select value={type} onValueChange={setType}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {FIELD_TYPES.length > 0 && (
                    <>
                      <SelectItem value="FORM">Form</SelectItem>
                      <SelectItem value="SURVEY">Survey</SelectItem>
                      <SelectItem value="POLL">Polling</SelectItem>
                    </>
                  )}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Pesan Terima Kasih</Label>
              <Input value={thankYouMessage} onChange={(e) => setThankYouMessage(e.target.value)} placeholder="Pesan setelah pengiriman (opsional)" />
            </div>
          </div>
          <div className="flex flex-wrap gap-6">
            <div className="flex items-center gap-2">
              <Label htmlFor="anon">Respons Anonim</Label>
              <Switch id="anon" checked={isAnonymous} onCheckedChange={setIsAnonymous} />
            </div>
            <div className="flex items-center gap-2">
              <Label htmlFor="multi">Boleh Respons Berkali-kali</Label>
              <Switch id="multi" checked={allowMultiple} onCheckedChange={setAllowMultiple} />
            </div>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>Tanggal Mulai (opsional)</Label>
              <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Tanggal Selesai (opsional)</Label>
              <Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
            </div>
          </div>
        </CardContent>
      </Card>


      <Card>
        <CardHeader className="pb-3"><CardTitle className="text-sm">Target Responden</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <p className="text-xs text-muted-foreground">
            Kosongkan semua untuk mengarahkan ke seluruh karyawan aktif.
          </p>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label className="text-xs">Departemen</Label>
              <div className="max-h-40 space-y-1 overflow-y-auto rounded-md border p-2">
                {(departments ?? []).map((dept: any) => (
                  <label key={dept.id} className="flex items-center gap-2 text-xs">
                    <input
                      type="checkbox"
                      checked={targetDepartments.includes(dept.id)}
                      onChange={(e) =>
                        setTargetDepartments(
                          e.target.checked
                            ? [...targetDepartments, dept.id]
                            : targetDepartments.filter((d) => d !== dept.id),
                        )
                      }
                    />
                    {dept.name}
                  </label>
                ))}
                {(departments ?? []).length === 0 && (
                  <p className="text-xs text-muted-foreground">Tidak ada departemen.</p>
                )}
              </div>
            </div>
            <div className="space-y-2">
              <Label className="text-xs">Grade / Golongan</Label>
              <div className="max-h-40 space-y-1 overflow-y-auto rounded-md border p-2">
                {(grades ?? []).map((g: any) => (
                  <label key={g.id} className="flex items-center gap-2 text-xs">
                    <input
                      type="checkbox"
                      checked={targetGrades.includes(g.id)}
                      onChange={(e) =>
                        setTargetGrades(
                          e.target.checked
                            ? [...targetGrades, g.id]
                            : targetGrades.filter((d) => d !== g.id),
                        )
                      }
                    />
                    {g.name || g.level}
                  </label>
                ))}
                {(grades ?? []).length === 0 && (
                  <p className="text-xs text-muted-foreground">Tidak ada grade.</p>
                )}
              </div>
            </div>
          </div>
        </CardContent>
      </Card>


      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-sm">Pertanyaan / Field</CardTitle>
          <Button size="sm" variant="outline" onClick={addField}><Plus className="mr-2 h-4 w-4" />Tambah Field</Button>
        </CardHeader>
        <CardContent className="space-y-4">
          {fields.map((field, idx) => (
            <div key={idx} className="rounded-lg border p-4 space-y-3">
              <div className="flex items-start gap-2">
                <div className="flex-1 space-y-2">
                  <Input
                    value={field.label}
                    onChange={(e) => updateField(idx, { label: e.target.value })}
                    placeholder={`Label pertanyaan ${idx + 1}`}
                  />
                  <Input
                    value={field.description}
                    onChange={(e) => updateField(idx, { description: e.target.value })}
                    placeholder="Deskripsi (opsional)"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <Button variant="ghost" size="icon" aria-label="Naik" onClick={() => moveField(idx, -1)} disabled={idx === 0}><ChevronUp className="h-4 w-4" /></Button>
                  <Button variant="ghost" size="icon" aria-label="Turun" onClick={() => moveField(idx, 1)} disabled={idx === fields.length - 1}><ChevronDown className="h-4 w-4" /></Button>
                </div>
                <Button variant="ghost" size="icon" aria-label="Hapus Field" onClick={() => removeField(idx)} disabled={fields.length <= 1}><Trash2 className="h-4 w-4 text-destructive" /></Button>
              </div>

              <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label className="text-xs">Tipe Field</Label>
                  <Select value={field.fieldType} onValueChange={(v) => updateField(idx, { fieldType: v, options: CHOICE_FIELD_TYPES.includes(v) ? field.options : [] })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {FIELD_TYPES.map((t) => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex items-center gap-2 pb-2">
                  <Label className="text-xs" htmlFor={`req-${idx}`}>Wajib Diisi</Label>
                  <Switch id={`req-${idx}`} checked={field.isRequired} onCheckedChange={(v) => updateField(idx, { isRequired: v })} />
                </div>
              </div>


              {CHOICE_FIELD_TYPES.includes(field.fieldType) && (
                <div className="space-y-2">
                  <Label className="text-xs">Opsi Pilihan</Label>
                  {field.options.map((opt, oi) => (
                    <div key={oi} className="flex gap-2">
                      <Input
                        value={opt}
                        onChange={(e) => {
                          const opts = [...field.options];
                          opts[oi] = e.target.value;
                          updateField(idx, { options: opts });
                        }}
                        placeholder={`Opsi ${oi + 1}`}
                      />
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label="Hapus Opsi"
                        onClick={() => updateField(idx, { options: field.options.filter((_, i) => i !== oi) })}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  ))}
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => updateField(idx, { options: [...field.options, ''] })}
                  >
                    <Plus className="mr-2 h-4 w-4" />Tambah Opsi
                  </Button>
                </div>
              )}

              <div className="space-y-2 rounded-md bg-muted/50 p-3">
                <div className="flex items-center gap-2">
                  <Label className="text-xs" htmlFor={`cond-${idx}`}>Tampilkan Hanya Jika Jawaban Sebelumnya...</Label>
                  <Switch
                    id={`cond-${idx}`}
                    checked={field.conditionalEnabled}
                    disabled={!editId}
                    onCheckedChange={(v) => updateField(idx, { conditionalEnabled: v })}
                  />
                </div>
                {!editId && (
                  <p className="text-xs text-muted-foreground">Simpan draft terlebih dahulu, lalu edit lagi untuk mengatur conditional logic.</p>
                )}
                {field.conditionalEnabled && editId && (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    <Select value={field.condFieldId} onValueChange={(v) => updateField(idx, { condFieldId: v })}>
                      <SelectTrigger><SelectValue placeholder="Pilih field" /></SelectTrigger>
                      <SelectContent>
                        {fieldChoicesFor(idx).map((f, fi) => (
                          <SelectItem key={fi} value={f.id || `f${fi}`}>{f.label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Select value={field.condOperator} onValueChange={(v) => updateField(idx, { condOperator: v })}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {COND_OPERATORS.map((op) => <SelectItem key={op.value} value={op.value}>{op.label}</SelectItem>)}
                      </SelectContent>
                    </Select>
                    {field.condOperator !== 'is_answered' && (
                      <Input
                        value={field.condValue}
                        onChange={(e) => updateField(idx, { condValue: e.target.value })}
                        placeholder="Nilai jawaban"
                      />
                    )}
                  </div>
                )}
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      <div className="flex justify-end gap-2">
        <Button variant="outline" onClick={() => router.back()}>Batal</Button>
        <Button onClick={handleSave} disabled={saving}>{saving ? 'Menyimpan...' : editId ? 'Simpan Perubahan' : 'Simpan Draft'}</Button>
      </div>
    </div>
  );
}

