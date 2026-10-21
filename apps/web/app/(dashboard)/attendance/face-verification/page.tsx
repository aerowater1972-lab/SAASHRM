import { redirect } from 'next/navigation';

/** Konsolidasi: halaman ini digabung ke /attendance/liveness (satu dashboard monitoring HR). */
export default function FaceVerificationRedirect() {
  redirect('/attendance/liveness');
}
