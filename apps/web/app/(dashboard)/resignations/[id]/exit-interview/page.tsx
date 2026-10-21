'use client';

import { useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useOffboardingMilestonesByResignation } from '@/lib/hooks/offboarding-milestones';
import { useExitInterviewStats, useCreateExitInterview, useCreateExitSurvey } from '@/lib/hooks/exit-interview';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/input';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select';
import { ArrowLeft } from 'lucide-react';
import { useToast } from '@/lib/toast';

export default function ExitInterviewPage() {
  const params = useParams();
  const router = useRouter();
  const { toast } = useToast();
  const [mode, setMode] = useState<'hr' | 'employee'>('hr');
  const [reason, setReason] = useState('');
  const [feedback, setFeedback] = useState('');
  const [wouldRecommend, setWouldRecommend] = useState(false);
  const [improvements, setImprovements] = useState('');
  const [conductedBy, setConductedBy] = useState('');

  const { data: stats } = useExitInterviewStats(params.tenantId as string);
  const createInterviewMutation = useCreateExitInterview();
  const createSurveyMutation = useCreateExitSurvey();

  const handleCreateHR = async () => {
    try {
      await createInterviewMutation.mutateAsync({
        tenantId: params.tenantId as string,
        resignationId: params.id as string,
        payload: { reason, feedback, wouldRecommend, areasForImprovement: improvements, conductedBy, conductedAt: new Date().toISOString() },
      });
      toast('Sukses', 'Exit interview berhasil dicatat');
      setReason(''); setFeedback(''); setWouldRecommend(false); setImprovements(''); setConductedBy('');
    } catch (err: any) {
      toast(err?.message || 'Gagal mencatat exit interview', 'error');
    }
  };

  const handleSubmitSurvey = async () => {
    try {
      await createSurveyMutation.mutateAsync({
        tenantId: params.tenantId as string,
        employeeId: 'EMPLOYEE_ID',
        payload: { reason, feedback, wouldRecommend, improvements },
      });
      toast('Sukses', 'Survey exit berhasil dikirim');
      setReason(''); setFeedback(''); setWouldRecommend(false); setImprovements('');
    } catch (err: any) {
      toast(err?.message || 'Gagal mengisi survey', 'error');
    }
  };

  const hrStats = stats?.data || { total: 0, withFeedback: 0, avgWouldRecommend: 0, last30Days: 0 };

  return (
    <div className='space-y-6'>
      <div className='flex items-center justify-between'>
        <div>
          <h1 className='text-2xl font-bold'>Exit Interview</h1>
          <p className='text-sm text-muted-foreground'>Wawancara keluar karyawan dan survey pemutusan hubungan kerja</p>
        </div>
        <Button variant='ghost' onClick={() => router.back()}><ArrowLeft className='h-4 w-4 mr-2' />Kembali</Button>
      </div>
      <div className='flex gap-4 mb-6'>
        <Button variant={mode === 'hr' ? 'default' : 'outline'} onClick={() => setMode('hr')}>HR Admin</Button>
        <Button variant={mode === 'employee' ? 'default' : 'outline'} onClick={() => setMode('employee')}>Karyawan</Button>
      </div>
      {mode === 'hr' ? (
        <div className='space-y-6'>
          <Card><CardContent className='p-4'><div className='grid grid-cols-2 gap-4'><div><p className='text-2xl font-bold'>{hrStats.total}</p><p className='text-xs text-muted-foreground'>Total Exit Interview</p></div><div><p className='text-2xl font-bold text-green-600'>{hrStats.avgWouldRecommend}%</p><p className='text-xs text-muted-foreground'>Recommend rate</p></div></div></CardContent></Card><Card><CardHeader><CardTitle>Catat Exit Interview (HR)</CardTitle></CardHeader><CardContent className='p-6'><div className='grid grid-cols-1 md:grid-cols-2 gap-4'><div><Label>Alasan Keluar</Label><Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder='Alasan karyawan mengundurkan diri' /></div><div><Label>Dilakukan Oleh</Label><Input value={conductedBy} onChange={(e) => setConductedBy(e.target.value)} placeholder='Nama HR / Manager' /></div></div><div className='mt-4'><Label>Umpan Balik</Label><Textarea value={feedback} onChange={(e) => setFeedback(e.target.value)} placeholder='Umpan balik dari karyawan tentang pengalaman bekerja di sini' /></div><div className='flex items-center gap-2 mt-4'><Label>Rekomendasikan Perusahaan Ini?</Label><Select><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value='yes'>Ya</SelectItem><SelectItem value='no'>Tidak</SelectItem><SelectItem value='maybe'>Mungkin</SelectItem></SelectContent></Select></div><div className='mt-4'><Label>Poin Perbaikan</Label><Textarea value={improvements} onChange={(e) => setImprovements(e.target.value)} placeholder='Saran perbaikan perusahaan' /></div><Button onClick={handleCreateHR} className='mt-4 w-full'>Simpan Exit Interview</Button></CardContent></Card></div>
      ) : (
        <div className='space-y-6'><Card><CardHeader><CardTitle>Survey Exit (Karyawan)</CardTitle></CardHeader><CardContent className='p-6'><p className='text-sm text-muted-foreground mb-4'>Bantu kami meningkatkan layanan dengan berbagi pengalaman Anda selama bekerja di perusahaan ini.</p><div className='space-y-4'><div><Label>Alasan Pergi</Label><Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder='Alasan Anda mengundurkan diri dari perusahaan' /></div><div><Label>Umpan Balik</Label><Textarea value={feedback} onChange={(e) => setFeedback(e.target.value)} placeholder='Apa yang Anda sukai dan tidak sukai dari perusahaan ini?' /></div><div className='flex items-center gap-2'><Label>Rekomendasikan Perusahaan Ini?</Label><Select><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value='yes'>Ya</SelectItem><SelectItem value='no'>Tidak</SelectItem><SelectItem value='maybe'>Mungkin</SelectItem></SelectContent></Select></div><div><Label>Saran Perbaikan</Label><Textarea value={improvements} onChange={(e) => setImprovements(e.target.value)} placeholder='Apa yang bisa kami perbaiki?' /></div><Button onClick={handleSubmitSurvey} className='w-full'>Kirim Survey</Button></div></CardContent></Card></div>
      )}
    </div>
  );
}
