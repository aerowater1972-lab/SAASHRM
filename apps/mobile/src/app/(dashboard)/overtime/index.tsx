'use client';

import { useEffect, useCallback, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  RefreshControl,
  Alert,
  ActivityIndicator,
  Modal,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuthStore } from '@/store/authStore';
import { useAttendanceStore } from '@/store/attendanceStore';
import styles from './OvertimeScreen.style';
import { colors } from '@/lib/theme';
import { OvertimeRequest } from '@/types/api';

export default function OvertimeScreen() {
  const router = useRouter();
  const { user } = useAuthStore();
  const {
    overtimeRequests,
    fetchOvertimeRequests,
    createOvertimeRequest,
    isLoading,
  } = useAttendanceStore();
  const [refreshing, setRefreshing] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [selectedDate, setSelectedDate] = useState('');
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const [reason, setReason] = useState('');
  const [creating, setCreating] = useState(false);
  const [dateError, setDateError] = useState('');
  const [timeError, setTimeError] = useState('');

  // GAP-1: statistik dihitung dari data nyata (sebelumnya hardcode 12 / Rp1,2jt / 3).
  const pendingCount = overtimeRequests.filter((r) => r.status === 'PENDING').length;
  const monthKey = new Date().toISOString().slice(0, 7);
  const monthRequests = overtimeRequests.filter(
    (r) => typeof r.date === 'string' && r.date.slice(0, 7) === monthKey && r.status === 'APPROVED',
  );
  const monthMinutes = monthRequests.reduce((sum, r) => {
    const [sh, sm] = String(r.startTime).split(':').map(Number);
    const [eh, em] = String(r.endTime).split(':').map(Number);
    const diff = eh * 60 + em - (sh * 60 + sm);
    return sum + (diff > 0 ? diff : 0);
  }, 0);
  const monthHoursLabel = `${Math.floor(monthMinutes / 60)} jam${monthMinutes % 60 > 0 ? ` ${monthMinutes % 60} mnt` : ''}`;

  const isValidDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(new Date(v).getTime());
  const isValidTime = (v: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(v);

  const loadData = useCallback(async () => {
    await fetchOvertimeRequests();
    setRefreshing(false);
  }, [fetchOvertimeRequests]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreateOvertime = async () => {
    if (!selectedDate || !startTime || !endTime || !reason.trim()) {
      Alert.alert('Error', 'Semua field harus diisi');
      return;
    }
    if (!isValidDate(selectedDate)) {
      setDateError('Format tanggal harus YYYY-MM-DD');
      Alert.alert('Error', 'Format tanggal harus YYYY-MM-DD (contoh 2026-10-20)');
      return;
    }
    if (!isValidTime(startTime) || !isValidTime(endTime)) {
      setTimeError('Format jam harus HH:MM 24-jam');
      Alert.alert('Error', 'Format jam harus HH:MM 24-jam (contoh 18:00)');
      return;
    }
    const [sh, sm] = startTime.split(':').map(Number);
    const [eh, em] = endTime.split(':').map(Number);
    if (eh * 60 + em <= sh * 60 + sm) {
      setTimeError('Jam selesai harus setelah jam mulai');
      Alert.alert('Error', 'Jam selesai harus setelah jam mulai');
      return;
    }
    setDateError('');
    setTimeError('');

    setCreating(true);
    try {
      await createOvertimeRequest({
        date: selectedDate,
        startTime,
        endTime,
        reason: reason.trim(),
      });
      Alert.alert('Berhasil', 'Pengajuan lembur berhasil dikirim');
      setShowCreateModal(false);
      setSelectedDate('');
      setStartTime('');
      setEndTime('');
      setReason('');
    } catch (error: any) {
      Alert.alert('Gagal', error.message || 'Gagal mengajukan lembur');
    } finally {
      setCreating(false);
    }
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
  };

  const formatTime = (timeString: string) => {
    return timeString.substring(0, 5);
  };

  const getStatusStyle = (status: string) => {
    switch (status) {
      case 'APPROVED':
        return styles.statusApproved;
      case 'REJECTED':
        return styles.statusRejected;
      case 'CANCELLED':
        return styles.statusCancelled;
      default:
        return styles.statusPending;
    }
  };

  const calculateHours = (start: string, end: string) => {
    const [sh, sm] = start.split(':').map(Number);
    const [eh, em] = end.split(':').map(Number);
    const startMins = sh * 60 + sm;
    const endMins = eh * 60 + em;
    const diff = endMins - startMins;
    if (diff <= 0) return '0 jam';
    const hours = Math.floor(diff / 60);
    const mins = diff % 60;
    return mins > 0 ? `${hours} jam ${mins} menit` : `${hours} jam`;
  };

  return (
    <ScrollView
      style={styles.container}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={loadData} colors={[colors.primary]} />
      }
      showsVerticalScrollIndicator={false}
    >
      {/* Summary Stats — dihitung dari data nyata */}
      <View style={styles.summarySection}>
        <View style={styles.statCard}>
          <View style={styles.statIcon}><Ionicons name="time" size={24} color={colors.primary} /></View>
          <View>
            <Text style={styles.statValue}>{monthHoursLabel}</Text>
            <Text style={styles.statLabel}>Lembur Disetujui Bulan Ini</Text>
          </View>
        </View>
        <View style={styles.statCard}>
          <View style={styles.statIcon}><Ionicons name="list" size={24} color={colors.success} /></View>
          <View>
            <Text style={styles.statValue}>{monthRequests.length}</Text>
            <Text style={styles.statLabel}>Pengajuan Disetujui Bulan Ini</Text>
          </View>
        </View>
        <View style={styles.statCard}>
          <View style={styles.statIcon}><Ionicons name="checkmark-circle" size={24} color={colors.warning} /></View>
          <View>
            <Text style={styles.statValue}>{pendingCount}</Text>
            <Text style={styles.statLabel}>Menunggu Persetujuan</Text>
          </View>
        </View>
      </View>

      {/* Quick Actions */}
      <View style={styles.actionsSection}>
        <TouchableOpacity
          style={styles.actionCard}
          onPress={() => setShowCreateModal(true)}
          activeOpacity={0.8}
        >
          <Ionicons name="add-circle" size={28} color={colors.primary} />
          <Text style={styles.actionText}>Ajukan Lembur</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.actionCard}
          onPress={() => router.push('/(dashboard)/overtime/history')}
          activeOpacity={0.8}
        >
          <Ionicons name="list" size={28} color={colors.primary} />
          <Text style={styles.actionText}>Riwayat Lengkap</Text>
        </TouchableOpacity>
      </View>

      {/* Recent Requests */}
      <View style={styles.sectionCard}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Pengajuan Terbaru</Text>
          <TouchableOpacity onPress={() => router.push('/(dashboard)/overtime/history')}>
            <Text style={styles.seeAll}>Lihat Semua</Text>
          </TouchableOpacity>
        </View>
        {overtimeRequests.length > 0 ? (
          overtimeRequests.slice(0, 5).map((request) => (
            <TouchableOpacity
              key={request.id}
              style={styles.requestCard}
              onPress={() => router.push(`/overtime/detail/${request.id}`)}
              activeOpacity={0.8}
            >
              <View style={styles.requestLeft}>
                <View style={styles.requestTypeIcon}>
                  <Ionicons name="time" size={20} color={colors.primary} />
                </View>
                <View>
                  <Text style={styles.requestType}>{formatDate(request.date)}</Text>
                  <Text style={styles.requestTime}>
                    {formatTime(request.startTime)} - {formatTime(request.endTime)}
                    ({calculateHours(request.startTime, request.endTime)})
                  </Text>
                </View>
              </View>
              <View style={styles.requestRight}>
                <View style={[styles.statusBadge, getStatusStyle(request.status)]}>
                  <Text style={styles.statusText}>
                    {request.status === 'PENDING' ? 'Menunggu' :
                     request.status === 'APPROVED' ? 'Disetujui' :
                     request.status === 'REJECTED' ? 'Ditolak' : 'Dibatalkan'}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={20} color={colors.textSecondary} />
              </View>
            </TouchableOpacity>
          ))
        ) : (
          <View style={styles.emptyRequests}>
            <Ionicons name="time" size={48} color={colors.textSecondary} />
            <Text style={styles.emptyText}>Belum ada pengajuan lembur</Text>
            <TouchableOpacity style={styles.emptyAction} onPress={() => setShowCreateModal(true)}>
              <Text style={styles.emptyActionText}>Ajukan Lembur Pertama</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>

      {/* Create Overtime Modal */}
      <Modal visible={showCreateModal} animationType="slide" transparent={true}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Ajukan Lembur</Text>
              <TouchableOpacity onPress={() => setShowCreateModal(false)}>
                <Ionicons name="close" size={24} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <View style={styles.modalBody}>
              <View style={styles.formGroup}>
                <Text style={styles.formLabel}>Tanggal * (YYYY-MM-DD)</Text>
                <TextInput
                  style={styles.textArea}
                  placeholder="2026-10-20"
                  value={selectedDate}
                  onChangeText={(v) => { setSelectedDate(v); setDateError(''); }}
                  testID="overtime-date-input"
                />
                {dateError ? <Text style={{ color: '#dc2626', fontSize: 12, marginTop: 4 }}>{dateError}</Text> : null}
              </View>

              <View style={styles.formRow}>
                <View style={styles.formGroup}>
                  <Text style={styles.formLabel}>Jam Mulai * (HH:MM)</Text>
                  <TextInput
                    style={styles.textArea}
                    placeholder="18:00"
                    value={startTime}
                    onChangeText={(v) => { setStartTime(v); setTimeError(''); }}
                    testID="overtime-start-input"
                  />
                </View>
                <View style={styles.formGroup}>
                  <Text style={styles.formLabel}>Jam Selesai * (HH:MM)</Text>
                  <TextInput
                    style={styles.textArea}
                    placeholder="21:00"
                    value={endTime}
                    onChangeText={(v) => { setEndTime(v); setTimeError(''); }}
                    testID="overtime-end-input"
                  />
                </View>
              </View>
              {timeError ? <Text style={{ color: '#dc2626', fontSize: 12, marginBottom: 12 }}>{timeError}</Text> : null}

              <View style={styles.hoursPreview}>
                <Text style={styles.hoursLabel}>Total Jam:</Text>
                <Text style={styles.hoursValue}>
                  {selectedDate && startTime && endTime ? calculateHours(startTime, endTime) : '0 jam'}
                </Text>
              </View>

              <View style={styles.formGroup}>
                <Text style={styles.formLabel}>Alasan *</Text>
                <TextInput
                  style={styles.textArea}
                  placeholder="Jelaskan alasan lembur (mis: deadline project, meeting client, dll)..."
                  value={reason}
                  onChangeText={setReason}
                  multiline
                  numberOfLines={4}
                  testID="overtime-reason-input"
                />
              </View>
            </View>

            <View style={styles.modalFooter}>
              <TouchableOpacity style={styles.modalButtonCancel} onPress={() => setShowCreateModal(false)}>
                <Text style={styles.modalButtonText}>Batal</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalButtonConfirm, creating && styles.modalButtonLoading]}
                onPress={handleCreateOvertime}
                disabled={creating}
              >
                {creating ? (
                  <ActivityIndicator color="#fff" size="small" />
                ) : (
                  <Text style={styles.modalButtonText}>Kirim Pengajuan</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}