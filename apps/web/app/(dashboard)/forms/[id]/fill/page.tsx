'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useForm, useSubmitFormResponse } from '@/lib/hooks/use-forms';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { PageSkeleton, ErrorState } from '@/components/ui/data-states';
import { ArrowLeft, CheckCircle2, Send } from 'lucide-react';

function isFieldVisible(field: any, answers: Record<string, any>): boolean {
  const logic = field.conditionalLogic;
  if (!logic || !logic.fieldId) return true;
  const actual = answers[logic.fieldId];
  const empty = actual === undefined || actual === null || actual === '' || (Array.isArray(actual) && actual.length === 0);
  switch (logic.operator) {
    case 'is_answered':
      return !empty;
    case 'not_equals':
      return empty ? true : String(actual) !== String(logic.value);
    case 'in':
      return !empty && Array.isArray(logic.value) ? logic.value.map(String).includes(String(actual)) : false;
    case 'not_in':
      return empty ? true : Array.isArray(logic.value) && !logic.value.map(String).includes(String(actual));
    case 'equals':
    default:
      return !empty && String(actual) === String(logic.value);
  }
}

function respondentToken(): string {
  if (typeof window === 'undefined') return '';
  const key = 'form_respondent_token';
  let token = localStorage.getItem(key);
  if (!token) {
    token = crypto.randomUUID();
    localStorage.setItem(key, token);
  }
  return token;
}

export default function FormFillPage() {
  const params = useParams<{ id: string }>();
  const formId = params.id;
  const router = useRouter();

  const { data: form, isLoading, error, refetch } = useForm(formId);
  const submit = useSubmitFormResponse();

  const [answers, setAnswers] = useState<Record<string, any>>({});
  const [formError, setFormError] = useState('');
  const [done, setDone] = useState<{ message: string } | null>(null);
  const startedAt = useRef(Date.now());

  const fields = useMemo(() => {
    const list = [...(form?.fields ?? [])];
    return list.sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  }, [form?.fields]);

  useEffect(() => {
    if (form) startedAt.current = Date.now();
  }, [form?.id]);

  if (isLoading) return <PageSkeleton />;
  if (error) return <ErrorState message={(error as any)?.message || 'Gagal memuat form'} onRetry={() => refetch()} />;
  if (!form) return <ErrorState message="Form tidak ditemukan" />;

  if (done) {
    return (
      <div className="mx-auto max-w-2xl py-12">
        <Card>
          <CardContent className="flex flex-col items-center gap-4 py-10 text-center">
            <CheckCircle2 className="h-12 w-12 text-green-600" />
            <h1 className="text-xl font-bold">Terima Kasih!</h1>
            <p className="text-sm text-muted-foreground">{done.message}</p>
            <Button variant="outline" onClick={() => router.push('/')}>Kembali ke Beranda</Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const visibleFields = fields.filter((f) => isFieldVisible(f, answers));

  function setValue(fieldId: string, value: any) {
    setAnswers((prev) => ({ ...prev, [fieldId]: value }));
  }

  async function handleSubmit() {
    setFormError('');
    const missing = visibleFields.filter((f) => {
      const v = answers[f.id];
      const empty = v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0);
      return f.isRequired && empty;
    });
    if (missing.length > 0) {
      setFormError(`Harap isi: ${missing.map((f) => f.label).join(', ')}`);
      return;
    }
    try {
      const res = await submit.mutateAsync({
        id: formId,
        data: {
          answers,
          respondentToken: form?.isAnonymous ? respondentToken() : undefined,
          durationMs: Date.now() - startedAt.current,
        },
      });
      setDone({ message: res.thankYouMessage });
    } catch (e: any) {
      const errs = e?.response?.data?.errors;
      setFormError(
        Array.isArray(errs) && errs.length > 0
          ? errs.join(' ')
          : e?.response?.data?.message || e?.message || 'Gagal mengirim respon',
      );
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6 py-6">
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="icon" aria-label="Kembali" onClick={() => router.back()}>
          <ArrowLeft className="h-5 w-5" />
        </Button>
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{form.title}</h1>
          {form.description && <p className="text-sm text-muted-foreground">{form.description}</p>}
        </div>
      </div>

      {formError && (
        <div className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">{formError}</div>
      )}

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm">Isi Formulir</CardTitle>
          <CardDescription>
            {form.isAnonymous ? 'Respons Anda bersifat anonim. ' : ''}
            {visibleFields.length} pertanyaan
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">

          {visibleFields.map((field, idx) => {
            const value = answers[field.id];
            return (
              <div key={field.id} className="space-y-2">
                <Label className="text-sm">
                  {idx + 1}. {field.label}
                  {field.isRequired && <span className="ml-1 text-destructive">*</span>}
                </Label>
                {field.description && (
                  <p className="text-xs text-muted-foreground">{field.description}</p>
                )}

                {field.fieldType === 'TEXT' && (
                  <Input
                    value={value ?? ''}
                    placeholder={field.placeholder || ''}
                    onChange={(e) => setValue(field.id, e.target.value)}
                  />
                )}

                {field.fieldType === 'TEXTAREA' && (
                  <textarea
                    className="flex min-h-[96px] w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                    value={value ?? ''}
                    placeholder={field.placeholder || ''}
                    onChange={(e) => setValue(field.id, e.target.value)}
                  />
                )}

                {field.fieldType === 'NUMBER' && (
                  <Input
                    type="number"
                    value={value ?? ''}
                    onChange={(e) => setValue(field.id, e.target.value === '' ? '' : Number(e.target.value))}
                  />
                )}

                {field.fieldType === 'DATE' && (
                  <Input
                    type="date"
                    value={value ?? ''}
                    onChange={(e) => setValue(field.id, e.target.value)}
                  />
                )}

                {field.fieldType === 'SINGLE_CHOICE' && (
                  <div className="space-y-2">
                    {(field.options ?? []).map((opt: string, oi: number) => (
                      <label key={oi} className="flex items-center gap-2 text-sm font-normal">
                        <input
                          type="radio"
                          name={field.id}
                          value={opt}
                          checked={String(value ?? '') === opt}
                          onChange={() => setValue(field.id, opt)}
                          className="h-4 w-4 accent-primary"
                        />
                        {opt}
                      </label>
                    ))}
                  </div>
                )}

                {field.fieldType === 'DROPDOWN' && (
                  <select
                    className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                    value={String(value ?? '')}
                    onChange={(e) => setValue(field.id, e.target.value)}
                  >
                    <option value="">Pilih jawaban...</option>
                    {(field.options ?? []).map((opt: string, oi: number) => (
                      <option key={oi} value={opt}>{opt}</option>
                    ))}
                  </select>
                )}


                {field.fieldType === 'MULTIPLE_CHOICE' && (
                  <div className="space-y-2">
                    {(field.options ?? []).map((opt: string, oi: number) => {
                      const arr: string[] = Array.isArray(value) ? value : [];
                      const checked = arr.includes(opt);
                      return (
                        <label key={oi} className="flex items-center gap-2 text-sm font-normal">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => {
                              setValue(
                                field.id,
                                e.target.checked ? [...arr, opt] : arr.filter((x: string) => x !== opt),
                              );
                            }}
                            className="h-4 w-4 accent-primary"
                          />
                          {opt}
                        </label>
                      );
                    })}
                  </div>
                )}

                {(field.fieldType === 'RATING' || field.fieldType === 'LIKERT_5') && (
                  <div className="flex gap-1">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setValue(field.id, n)}
                        className={`h-9 w-9 rounded-md border text-sm font-medium transition-colors ${
                          Number(value) === n
                            ? 'border-primary bg-primary text-primary-foreground'
                            : 'border-input hover:bg-muted'
                        }`}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                )}

                {field.fieldType === 'NPS' && (
                  <div className="flex flex-wrap gap-1">
                    {Array.from({ length: 11 }, (_, n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setValue(field.id, n)}
                        className={`h-9 w-9 rounded-md border text-sm font-medium transition-colors ${
                          Number(value) === n
                            ? 'border-primary bg-primary text-primary-foreground'
                            : 'border-input hover:bg-muted'
                        }`}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                )}

                {field.fieldType === 'BOOLEAN' && (
                  <div className="flex gap-4">
                    {[{ v: true, label: 'Ya' }, { v: false, label: 'Tidak' }].map((opt) => (
                      <label key={opt.label} className="flex items-center gap-2 text-sm font-normal">
                        <input
                          type="radio"
                          name={field.id}
                          checked={value === opt.v || value === String(opt.v)}
                          onChange={() => setValue(field.id, opt.v)}
                          className="h-4 w-4 accent-primary"
                        />
                        {opt.label}
                      </label>
                    ))}
                  </div>
                )}
              </div>
            );
          })}

          <Button onClick={handleSubmit} disabled={submit.isPending} className="w-full">
            <Send className="mr-2 h-4 w-4" />
            {submit.isPending ? 'Mengirim...' : 'Kirim Respon'}
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}

