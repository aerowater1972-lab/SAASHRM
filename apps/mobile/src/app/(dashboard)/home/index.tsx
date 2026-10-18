'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  View, Text, ScrollView, RefreshControl, ActivityIndicator, TouchableOpacity,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { StyleSheet } from 'react-native';
import { colors } from '@/lib/theme';
import { authApi, attendanceApi } from '@/lib/api';

// GAP Talenta Mobile: dasbor ringkas ESS — status absensi hari ini, saldo cuti,
// jadwal shift terdekat, slip gaji terakhir, persetujuan menunggu.
export default function HomeScreen() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [dash, setDash] = useState<any>(null);

  const load = useCallback(async () => {
    try {
      const d = await authApi.getEssDashboard().catch(() => null);
      setDash(d);
    } catch { setDash(null); }
    finally { setLoading(false); setRefreshing(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  if (loading) {
    return (<View style={s.center}><ActivityIndicator size="large" color={colors.primary} /></View>);
  }

  const att = dash?.attendance ?? null;
  const balances: any[] = dash?.leaveBalances ?? [];
  const schedule: any[] = dash?.upcomingSchedule ?? [];
  const payslips: any[] = dash?.recentPayslips ?? [];
  const pending = dash?.pendingApprovals ?? { total: 0 };

  return (
    <ScrollView style={s.container} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={load} />}>
      <Text style={s.title}>Beranda</Text>
      <View style={s.card}>
        <Text style={s.cardTitle}>Absensi Hari Ini</Text>
        <Text style={s.body}>
          {att ? `${att.isClockedIn ? 'Sudah masuk' : 'Belum masuk'}${att.isClockedOut ? ' • sudah pulang' : ''}${att.shift?.name ? ` • Shift ${att.shift.name}` : ''}` : 'Belum ada data hari ini'}
        </Text>
        <TouchableOpacity style={s.link} onPress={() => router.push('/(dashboard)/attendance')}>
          <Text style={s.linkText}>Buka Absensi →</Text>
        </TouchableOpacity>
      </View>
      <View style={s.card}>
        <Text style={s.cardTitle}>Saldo Cuti</Text>
        {balances.length === 0 ? <Text style={s.body}>Belum ada data saldo.</Text> :
          balances.slice(0, 3).map((b: any, i: number) => (
            <Text key={i} style={s.body}>• {b.leaveType?.name}: {b.available} hari</Text>
          ))}
        <TouchableOpacity style={s.link} onPress={() => router.push('/(dashboard)/leave')}>
          <Text style={s.linkText}>Ajukan Cuti →</Text>
        </TouchableOpacity>
      </View>
      <View style={s.card}>
        <Text style={s.cardTitle}>Jadwal Terdekat</Text>
        {schedule.length === 0 ? <Text style={s.body}>Tidak ada jadwal 14 hari ke depan.</Text> :
          schedule.slice(0, 3).map((e: any) => (
            <Text key={e.id} style={s.body}>• {new Date(e.date).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })} — {e.shift?.name ?? 'Shift'}</Text>
          ))}
        <TouchableOpacity style={s.link} onPress={() => router.push('/(dashboard)/shift')}>
          <Text style={s.linkText}>Lihat Shift →</Text>
        </TouchableOpacity>
      </View>
      <View style={s.card}>
        <Text style={s.cardTitle}>Slip Gaji Terakhir</Text>
        {payslips.length === 0 ? <Text style={s.body}>Belum ada slip gaji.</Text> :
          payslips.slice(0, 2).map((p: any) => (
            <Text key={p.id} style={s.body}>• {p.run?.period?.name ?? p.id} — Rp {Number(p.netSalary ?? 0).toLocaleString('id-ID')}</Text>
          ))}
        <TouchableOpacity style={s.link} onPress={() => router.push('/(dashboard)/payroll')}>
          <Text style={s.linkText}>Lihat Payroll →</Text>
        </TouchableOpacity>
      </View>
      {(pending?.total ?? 0) > 0 && (
        <TouchableOpacity style={[s.card, s.warn]} onPress={() => router.push('/(dashboard)/admin')}>
          <Text style={s.cardTitle}>Butuh Persetujuan ({pending.total})</Text>
          <Text style={s.body}>Cuti: {pending.leaveRequests ?? 0} • Koreksi: {pending.corrections ?? 0}</Text>
        </TouchableOpacity>
      )}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background, padding: 16 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  title: { fontSize: 22, fontWeight: '800', color: colors.text, marginVertical: 8 },
  card: { backgroundColor: colors.card, borderRadius: 14, padding: 14, marginBottom: 10, borderWidth: 1, borderColor: colors.border },
  warn: { borderColor: colors.warning },
  cardTitle: { fontSize: 15, fontWeight: '700', color: colors.text, marginBottom: 6 },
  body: { fontSize: 13, color: colors.textSecondary, marginTop: 2 },
  link: { marginTop: 8 },
  linkText: { color: colors.primary, fontWeight: '700', fontSize: 13 },
});
