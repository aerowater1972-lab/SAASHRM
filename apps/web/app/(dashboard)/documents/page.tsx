'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Search, Plus, FileText, Folder, FileType, Play, Eye, Trash2, Edit3, Loader2 } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogTrigger, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogClose } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { useToast } from '@/lib/toast';
import {
  useDocuments,
  useDocumentCategories,
  useCreateDocumentCategory,
  useCreateDocument,
  useTemplateVariables,
  useCreateTemplateVariable,
  useUpdateTemplateVariable,
  useDeleteTemplateVariable,
  usePreviewTemplate,
  useGenerateFromTemplate,
  useBulkGenerateFromTemplate,
} from '@/lib/hooks/use-documents';
import { TableSkeleton, EmptyState } from '@/components/ui/data-states';
import type { HrDocument, TemplateVariable, PreviewTemplateResponse, GenerateFromTemplateResponse } from '@/lib/api/documents';

const statusVariant: Record<string, 'success' | 'warning' | 'secondary' | 'destructive'> = {
  DRAFT: 'secondary',
  REVIEW: 'warning',
  PUBLISHED: 'success',
  ACTIVE: 'success',
  ARCHIVED: 'secondary',
  EXPIRED: 'destructive',
};

function statusLabel(s: string) {
  return s.replace('_', ' ').toLowerCase();
}

export default function DocumentsPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [showNew, setShowNew] = useState(false);
  const [showNewCategory, setShowNewCategory] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [content, setContent] = useState('');
  const [tags, setTags] = useState('');
  const [accessLevel, setAccessLevel] = useState('TENANT');
  const [catName, setCatName] = useState('');
  const [selectedDocId, setSelectedDocId] = useState<string | null>(null);
  const [varName, setVarName] = useState('');
  const [varLabel, setVarLabel] = useState('');
  const [varType, setVarType] = useState('TEXT');
  const [varDesc, setVarDesc] = useState('');
  const [varDefault, setVarDefault] = useState('');
  const [previewVarValues, setPreviewVarValues] = useState<Record<string, string>>({});
  const [genVarValues, setGenVarValues] = useState<Record<string, string>>({});
  const [genEmployeeId, setGenEmployeeId] = useState('');
  const [bulkGenEmployeeIds, setBulkGenEmployeeIds] = useState<string[]>([]);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [generateOpen, setGenerateOpen] = useState(false);
  const [bulkGenerateOpen, setBulkGenerateOpen] = useState(false);

  const { data: documents, isLoading, error } = useDocuments({ search: search || undefined, categoryId: categoryId || undefined });
  const { data: categories, isLoading: categoriesLoading } = useDocumentCategories();
  const createCategory = useCreateDocumentCategory();
  const createDoc = useCreateDocument();
  const [creating, setCreating] = useState(false);

  // Template variables
  const activeTemplate = documents?.find((d) => d.isTemplate && d.id === selectedDocId) ?? null;
  const { data: templateVariables, isLoading: varsLoading } = useTemplateVariables(selectedDocId ?? '');
  const createVar = useCreateTemplateVariable(selectedDocId ?? '');
  const updateVar = useUpdateTemplateVariable(selectedDocId ?? '');
  const deleteVar = useDeleteTemplateVariable(selectedDocId ?? '');

  // Preview & generate
  const previewTemplate = usePreviewTemplate();
  const generateFromTemplate = useGenerateFromTemplate();
  const bulkGenerateFromTemplate = useBulkGenerateFromTemplate();

  const handleCreateCategory = async () => {
    if (!catName.trim()) return;
    setCreating(true);
    try {
      await createCategory.mutateAsync({ name: catName.trim() });
      toast('Kategori berhasil dibuat', 'success');
      setCatName('');
      setShowNewCategory(false);
    } catch (e: any) {
      toast(e?.message ?? 'Gagal membuat kategori', 'error');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Document Management</h1>
          <p className="text-sm text-muted-foreground">Kelola kontrak, SOP, dan kebijakan perusahaan</p>
        </div>
        <div className="flex gap-2">
          <Dialog open={showNewCategory} onOpenChange={setShowNewCategory}>
            <DialogTrigger asChild>
              <Button variant="outline">
                <Folder className="mr-2 h-4 w-4" /> Kategori
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Buat Kategori Baru</DialogTitle>
              </DialogHeader>
              <div className="space-y-4 py-2">
                <div className="space-y-2">
                  <Label htmlFor="catName">Nama Kategori</Label>
                  <Input id="catName" value={catName} onChange={(e) => setCatName(e.target.value)} placeholder="cth: Kontrak" />
                </div>
                <div className="flex justify-end gap-2">
                  <DialogClose asChild>
                    <Button variant="outline">Batal</Button>
                  </DialogClose>
                  <Button onClick={handleCreateCategory} disabled={creating || !catName.trim()}>
                    Simpan
                  </Button>
                </div>
              </div>
            </DialogContent>
          </Dialog>

          <Dialog open={showNew} onOpenChange={setShowNew}>
            <DialogTrigger asChild>
              <Button>
                <Plus className="mr-2 h-4 w-4" /> Dokumen Baru
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-2xl">
              <DialogHeader>
                <DialogTitle>Buat Dokumen Baru</DialogTitle>
              </DialogHeader>
              <div className="space-y-4 py-2 max-h-[70vh] overflow-y-auto">
                <div className="space-y-2">
                  <Label htmlFor="docTitle">Judul</Label>
                  <Input id="docTitle" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Judul dokumen" />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="docDesc">Deskripsi</Label>
                  <Input id="docDesc" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Deskripsi singkat" />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="docCategory">Kategori</Label>
                    <select
                      id="docCategory"
                      value={categoryId}
                      onChange={(e) => setCategoryId(e.target.value)}
                      className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    >
                      <option value="">Tanpa kategori</option>
                      {(categories ?? []).map((c: any) => (
                        <option key={c.id} value={c.id}>{c.name}</option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="docAccess">Akses</Label>
                    <select
                      id="docAccess"
                      value={accessLevel}
                      onChange={(e) => setAccessLevel(e.target.value)}
                      className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    >
                      <option value="PRIVATE">Pribadi</option>
                      <option value="DEPARTMENT">Departemen</option>
                      <option value="TENANT">Seluruh Tenant</option>
                      <option value="PUBLIC">Publik</option>
                    </select>
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="docTags">Tags (pisahkan dengan koma)</Label>
                  <Input id="docTags" value={tags} onChange={(e) => setTags(e.target.value)} placeholder="SOP, Absensi" />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="docContent">Konten (Markdown)</Label>
                  <textarea aria-label="Konten (Markdown)"
                    id="docContent"
                    value={content}
                    onChange={(e) => setContent(e.target.value)}
                    rows={8}
                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm font-mono"
                    placeholder="# Judul dokumen&#10;&#10;Isi konten di sini..."
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <DialogClose asChild>
                    <Button variant="outline">Batal</Button>
                  </DialogClose>
                  <Button
                    disabled={!title.trim()}
                    onClick={async () => {
                      try {
                        const created = await createDoc.mutateAsync({ title, description, content, accessLevel, tags: tags.split(',').map((t) => t.trim()).filter(Boolean), categoryId: categoryId || undefined });
                        toast('Dokumen berhasil dibuat', 'success');
                        setShowNew(false);
                        setTitle(''); setDescription(''); setContent(''); setTags(''); setAccessLevel('TENANT');
                        router.push(`/documents/${created.id}`);
                      } catch (e: any) {
                        toast(e?.message ?? 'Gagal membuat dokumen', 'error');
                      }
                    }}
                  >
                    Simpan
                  </Button>
                </div>
              </div>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      <div className="flex items-center gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input placeholder="Cari dokumen..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
        </div>
        <select
          value={categoryId}
          onChange={(e) => setCategoryId(e.target.value)}
          className="h-10 rounded-md border border-input bg-background px-3 py-2 text-sm"
        >
          <option value="">Semua kategori</option>
          {(categories ?? []).map((c: any) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
      </div>

      {isLoading && <TableSkeleton rows={5} columns={4} />}
      {error && <div className="text-destructive">Gagal memuat dokumen.</div>}
      {!isLoading && (!documents || documents.length === 0) && (
        <EmptyState
          title="Belum ada dokumen"
          description="Buat dokumen pertama Anda seperti kontrak kerja, SOP, atau kebijakan perusahaan."
          action={{ label: 'Buat Dokumen', onClick: () => setShowNew(true) }}
        />
      )}

      {!isLoading && documents && documents.length > 0 && (
        <Card>
          <div className="grid grid-cols-12 gap-4 p-4 text-sm font-medium text-muted-foreground border-b">
            <span className="col-span-5">Judul</span>
            <span className="col-span-2">Kategori</span>
            <span className="col-span-1">Versi</span>
            <span className="col-span-2">Status</span>
            <span className="col-span-2">Aksi</span>
          </div>
          {documents.map((doc: HrDocument) => (
            <div
              key={doc.id}
              className="grid grid-cols-12 gap-4 p-4 text-sm hover:bg-muted/50 transition-colors border-b last:border-b-0 text-left"
            >
              <span className="col-span-5 font-medium flex items-center gap-2">
                <FileText className="h-4 w-4 text-muted-foreground shrink-0" />
                {doc.title}
                {doc.isTemplate && (
                  <Badge variant="outline" size="sm" className="ml-2">
                    Template
                  </Badge>
                )}
              </span>
              <span className="col-span-2 text-muted-foreground">{doc.category?.name ?? '—'}</span>
              <span className="col-span-1 text-muted-foreground">{doc.version}</span>
              <span className="col-span-2">
                <Badge variant={(statusVariant[doc.status] as any) || 'secondary'}>{statusLabel(doc.status)}</Badge>
              </span>
              <span className="col-span-2 flex items-center gap-2">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setSelectedDocId(doc.id)}
                  disabled={selectedDocId === doc.id}
                >
                  {selectedDocId === doc.id ? <Loader2 className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </Button>
                {doc.isTemplate && (
                  <Button variant="outline" size="sm" onClick={() => setGenerateOpen(true)}>
                    <Play className="h-4 w-4" /> Generate
                  </Button>
                )}
              </span>
            </div>
          ))}
        </Card>
      )}

      {/* Template Variables Management */}
      {selectedDocId && activeTemplate && (
        <Card className="mt-4">
          <div className="flex items-center justify-between p-4 border-b">
            <h2 className="text-lg font-bold">Variabel Template: {activeTemplate.title}</h2>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setVarName(''); setVarLabel(''); setVarType('TEXT'); setVarDesc(''); setVarDefault('');
              }}
            >
              <Plus className="mr-2 h-4 w-4" /> Tambah Variabel
            </Button>
          </div>
          <div className="p-4">
            {varsLoading && <Loader2 className="h-4 w-4 animate-spin" />}
            {!varsLoading && templateVariables && templateVariables.length === 0 && (
              <p className="text-sm text-muted-foreground">Belum ada variabel didefinisikan.</p>
            )}
            {!varsLoading && templateVariables && templateVariables.length > 0 && (
              <div className="space-y-2">
                {templateVariables.map((v: TemplateVariable) => (
                  <div key={v.id} className="flex items-center justify-between bg-muted p-2 rounded">
                    <div className="flex items-center gap-3 flex-1">
                      <span className="font-medium text-sm">{v.label}</span>
                      <span className="text-xs text-muted-foreground">({v.name})</span>
                      <span className={`text-xs px-2 py-0.5 rounded ${v.isRequired ? 'bg-destructive/10 text-destructive' : 'bg-secondary/10 text-secondary'}`}>
                        {v.type} {v.isRequired ? '· required' : ''}
                      </span>
                    </div>
                    <div className="flex gap-1">
                      <Button variant="ghost" size="sm" onClick={() => {
                        setVarName(v.name); setVarLabel(v.label); setVarType(v.type); setVarDesc(v.description ?? ''); setVarDefault(v.defaultValue ?? '');
                      }}>
                        <Edit3 className="h-4 w-4" />
                      </Button>
                      <Button variant="destructive" size="sm" onClick={() => deleteVar.mutateAsync(v.id)}>
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Card>
      )}

      {/* Template Variable Form Dialog */}
      <Dialog open={Boolean(selectedDocId && activeTemplate)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{varName ? 'Edit Variabel' : 'Tambah Variabel Template'}</DialogTitle>
          </DialogHeader>
          <form onSubmit={(e) => {
            e.preventDefault();
            if (!selectedDocId) return;
            const payload = {
              name: varName,
              label: varLabel,
              type: varType,
              description: varDesc || null,
              isRequired: false,
              defaultValue: varDefault || null,
              sortOrder: 0,
            };
            if (templateVariables?.some((v: TemplateVariable) => v.name === varName)) {
              const existing = templateVariables.find((v: TemplateVariable) => v.name === varName);
              updateVar.mutateAsync({ variableId: existing!.id, data: payload });
            } else {
              createVar.mutateAsync(payload);
            }
            setVarName(''); setVarLabel(''); setVarType('TEXT'); setVarDesc(''); setVarDefault('');
          }}>
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Nama Variabel</Label>
                  <Input value={varName} onChange={(e) => setVarName(e.target.value)} placeholder="employee_name" />
                </div>
                <div className="space-y-2">
                  <Label>Label</Label>
                  <Input value={varLabel} onChange={(e) => setVarLabel(e.target.value)} placeholder="Nama Karyawan" />
                </div>
              </div>
              <div className="space-y-2">
                <Label>Tipe</Label>
                <select value={varType} onChange={(e) => setVarType(e.target.value)} className="h-9 w-full rounded-md border px-3 py-2 text-sm bg-background">
                  <option>TEXT</option>
                  <option>DATE</option>
                  <option>NUMBER</option>
                  <option>CURRENCY</option>
                  <option>BOOLEAN</option>
                </select>
              </div>
              <div className="space-y-2">
                <Label>Deskripsi</Label>
                <Input value={varDesc} onChange={(e) => setVarDesc(e.target.value)} placeholder="Deskripsi variabel" />
              </div>
              <div className="space-y-2">
                <Label>Nilai Default</Label>
                <Input value={varDefault} onChange={(e) => setVarDefault(e.target.value)} placeholder="Nilai default" />
              </div>
              <Button type="submit">Simpan Variabel</Button>
            </div>
          </form>
          <DialogClose />
        </DialogContent>
      </Dialog>

      {/* Preview Template Dialog */}
      <Dialog open={previewOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Preview Template</DialogTitle>
            <DialogDescription>Pratinjau konten dokumen setelah variabel diisi</DialogDescription>
          </DialogHeader>
          <div className="p-4 space-y-4">
            {activeTemplate?.templateVariables?.length && (
              <div className="space-y-2">
                <Label className="font-medium">Nilai Variabel</Label>
                {activeTemplate.templateVariables.map((v: TemplateVariable) => (
                  <div key={v.name} className="flex items-center gap-3">
                    <span className="w-48 text-sm">{v.label}</span>
                    <Input
                      value={previewVarValues[v.name] ?? ''}
                      onChange={(e) => setPreviewVarValues({ ...previewVarValues, [v.name]: e.target.value })}
                      placeholder={v.defaultValue ?? ''}
                    />
                  </div>
                ))}
              </div>
            )}
            <Button onClick={() => {
              previewTemplate.mutateAsync({ documentId: activeTemplate!.id, data: { variableValues: previewVarValues } });
            }}>Pratinjau</Button>
          </div>
          {previewTemplate.isPending && <p className="text-sm text-muted-foreground">Memuat pratinjau...</p>}
          {previewTemplate.data && (
            <Card className="border">
              <div className="p-4">
                <h3 className="font-medium mb-2">Hasil Render:</h3>
                <div className="bg-muted p-3 rounded text-sm font-mono whitespace-pre-wrap break-words max-h-64 overflow-y-auto">
                  {previewTemplate.data.renderedContent}
                </div>
                {previewTemplate.data.missingVariables.length > 0 && (
                  <p className="mt-2 text-xs text-destructive">
                    Variabel wajib belum diisi: {previewTemplate.data.missingVariables.join(', ')}
                  </p>
                )}
              </div>
            </Card>
          )}
          <DialogClose asChild>
            <Button variant="outline">Tutup</Button>
          </DialogClose>
        </DialogContent>
      </Dialog>

      {/* Generate Document Dialog */}
      <Dialog open={generateOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Generate Dokumen dari Template</DialogTitle>
            <DialogDescription>Pilih karyawan dan isi variabel untuk menghasilkan dokumen</DialogDescription>
          </DialogHeader>
          <div className="p-4 space-y-4">
            <div className="space-y-2">
              <Label>Karyawan</Label>
              <Input value={genEmployeeId} onChange={(e) => setGenEmployeeId(e.target.value)} placeholder="Employee ID" />
            </div>
            {activeTemplate?.templateVariables?.length && (
              <div className="space-y-2">
                <Label className="font-medium">Nilai Variabel</Label>
                {activeTemplate.templateVariables.map((v: TemplateVariable) => (
                  <div key={v.name} className="flex items-center gap-3">
                    <span className="w-48 text-sm">{v.label}</span>
                    <Input
                      value={genVarValues[v.name] ?? ''}
                      onChange={(e) => setGenVarValues({ ...genVarValues, [v.name]: e.target.value })}
                      placeholder={v.defaultValue ?? ''}
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
          <Button
            onClick={() => {
              if (!genEmployeeId) return;
              generateFromTemplate.mutateAsync({
                documentId: activeTemplate!.id,
                data: { employeeId: genEmployeeId, variableValues: genVarValues },
              });
            }}
            disabled={generateFromTemplate.isPending}
          >
            {generateFromTemplate.isPending ? 'Menggenerate...' : 'Generate Dokumen'}
          </Button>
          {generateFromTemplate.data && (
            <Card className="border bg-success/5 border-success/20 p-3 mt-2">
              <p className="text-sm text-success-foreground">
                Dokumen berhasil dibuat: {generateFromTemplate.data.documentId}
              </p>
            </Card>
          )}
          <DialogClose asChild>
            <Button variant="outline">Tutup</Button>
          </DialogClose>
        </DialogContent>
      </Dialog>

      <span className="hidden">{categoriesLoading ? 'loading' : ''}</span>
    </div>
  );
}