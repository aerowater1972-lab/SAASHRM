'use client';

import { useEffect, useCallback, useMemo, useState } from 'react';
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
import * as ImagePicker from 'expo-image-picker';
import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  parseISO,
  startOfMonth,
  startOfWeek,
  subMonths,
} from 'date-fns';
import { id as idLocale } from 'date-fns/locale';
import { useAuthStore } from '@/store/authStore';
import { useAttendanceStore } from '@/store/attendanceStore';
import { attendanceApi } from '@/lib/api';
import styles, { primary, textSecondary } from './LeaveScreen.style';
import { LeaveType, LeaveBalance, LeaveRequest } from '@/types/api';

type DateTarget = 'start' | 'end';

export default function LeaveScreen() {
  const router = useRouter();
  const { user } = useAuthStore();
  const {
    leaveTypes,
    leaveBalances,
    leaveRequests,
    fetchLeaveTypes,
    fetchLeaveBalances,
    fetchLeaveRequests,
    createLeaveRequest,
    cancelLeaveRequest,
    isLoading,
  } = useAttendanceStore();
  const [refreshing, setRefreshing] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [selectedLeaveType, setSelectedLeaveType] = useState<LeaveType | null>(null);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [reason, setReason] = useState('');
  const [creating, setCreating] = useState(false);

  // P0(a): picker jenis cuti & tanggal sebelumnya zombie (onPress={() => {}}).
  const [showTypePicker, setShowTypePicker] = useState(false);
  const [dateTarget, setDateTarget] = useState<DateTarget | null>(null);
  const [calMonth, setCalMonth] = useState(() => startOfMonth(new Date()));

  // P0(b): lampiran wajib untuk jenis cuti requiresDocument (mis. surat dokter).
  const [documentUrl, setDocumentUrl] = useState('');
  const [documentName, setDocumentName] = useState('');
  const [docUploading, setDocUploading] = useState(false);
  // GAP-6: siapa cuti hari ini (Talenta: see who's on leave today).
  const [teamToday, setTeamToday] = useState<any[]>([]);

  const loadData = useCallback(async () => {
    await Promise.all([
      fetchLeaveTypes(),
      fetchLeaveBalances(),
      fetchLeaveRequests(),
    ]);
    // GAP-6: samakan pemakaian (tanpa any) setelah helper tersedia.
    try {
      const today = new Date().toISOString().slice(0, 10);
      const team = await attendanceApi.getTeamCalendar({ startDate: today, endDate: today });
      const rows = Array.isArray(team) ? team : (team as any)?.data ?? [];
      setTeamToday(rows);
    } catch { setTeamToday([]); }
    setRefreshing(false);
  }, [fetchLeaveTypes, fetchLeaveBalances, fetchLeaveRequests]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const resetCreateForm = () => {
    setSelectedLeaveType(null);
    setStartDate('');
    setEndDate('');
    setReason('');
    setDocumentUrl('');
    setDocumentName('');
  };

  const openDatePicker = (target: DateTarget) => {
    const iso = target === 'start' ? startDate : endDate || startDate;
    const anchor = iso ? parseISO(iso) : new Date();
    setCalMonth(startOfMonth(anchor));
    setDateTarget(target);
  };

  const calendarDays = useMemo(() => {
    const start = startOfWeek(startOfMonth(calMonth), { weekStartsOn: 1 });
    const end = endOfWeek(endOfMonth(calMonth), { weekStartsOn: 1 });
    return eachDayOfInterval({ start, end });
  }, [calMonth]);

  const isDateDisabled = (day: Date) => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    if (day.getTime() < today.getTime()) return true;
    if (dateTarget === 'end' && startDate) {
      return day.getTime() < parseISO(startDate).getTime();
    }
    return false;
  };

  const handleSelectDate = (day: Date) => {
    const iso = format(day, 'yyyy-MM-dd');
    if (dateTarget === 'start') {
      setStartDate(iso);
      if (endDate && parseISO(endDate).getTime() < day.getTime()) {
        setEndDate('');
      }
    } else {
      setEndDate(iso);
    }
    setDateTarget(null);
  };

  const pickDocument = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Izin Diperlukan', 'Izinkan akses galeri untuk memilih lampiran');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.7,
    });
    if (result.canceled || !result.assets?.length) return;

    const asset = result.assets[0];
    const file = {
      uri: asset.uri,
      name: asset.fileName || `lampiran-${Date.now()}.jpg`,
      type: asset.mimeType || 'image/jpeg',
    };

    setDocUploading(true);
    try {
      const res = await attendanceApi.uploadLeaveDocument(file);
      setDocumentUrl(res.documentUrl);
      setDocumentName(res.fileName || file.name);
    } catch (error: any) {
      Alert.alert('Gagal', error.message || 'Gagal mengunggah lampiran');
    } finally {
      setDocUploading(false);
    }
  };

  const handleCreateLeave = async () => {
    if (!selectedLeaveType || !startDate || !endDate || !reason.trim()) {
      Alert.alert('Error', 'Semua field harus diisi');
      return;
    }

    if (parseISO(endDate).getTime() < parseISO(startDate).getTime()) {
      Alert.alert('Error', 'Tanggal selesai harus setelah tanggal mulai');
      return;
    }

    // P0(b): jenis requiresDocument (surat dokter dsb.) tanpa lampiran = tolak.
    if (selectedLeaveType.requiresDocument && !documentUrl) {
      Alert.alert('Error', `Jenis cuti ${selectedLeaveType.name} mewajibkan lampiran dokumen.`);
      return;
    }

    setCreating(true);
    try {
      await createLeaveRequest({
        leaveTypeId: selectedLeaveType.id,
        startDate,
        endDate,
        reason: reason.trim(),
        documentUrl: documentUrl || undefined,
      });
      Alert.alert('Berhasil', 'Pengajuan cuti berhasil dikirim');
      setShowCreateModal(false);
      resetCreateForm();
    } catch (error: any) {
      Alert.alert('Gagal', error.message || 'Gagal mengajukan cuti');
    } finally {
      setCreating(false);
    }
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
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

  return (
    <ScrollView
      style={styles.container}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={loadData} colors={['#1e3a8a']} />
      }
      showsVerticalScrollIndicator={false}
    >
      {/* Leave Balances */}
      <View style={styles.balancesSection}>
        <Text style={styles.sectionTitle}>Saldo Cuti</Text>
        {leaveBalances.length > 0 ? (
          <View style={styles.balancesGrid}>
            {leaveBalances.map((balance) => {
              // Response GET /attendance/balances: { leaveType, totalEntitled, available, ... }
              const leaveType = balance.leaveType;
              const entitled = Number(balance.totalEntitled) + Number(balance.carryForward);
              const used = Number(balance.totalUsed);
              const usedPercent = entitled > 0 ? (used / entitled) * 100 : 0;
              return (
                <View key={leaveType?.id} style={styles.balanceCard}>
                  <View style={styles.balanceHeader}>
                    <View style={[styles.balanceColor, { backgroundColor: leaveType?.color || '#1e3a8a' }]} />
                    <Text style={styles.balanceType}>{leaveType?.name || 'Cuti'}</Text>
                  </View>
                  <View style={styles.balanceNumbers}>
                    <Text style={styles.balanceAvailable}>{Number(balance.available ?? 0)}</Text>
                    <Text style={styles.balanceLabel}>Tersedia</Text>
                  </View>
                  <View style={styles.balanceProgress}>
                    <View
                      style={[
                        styles.progressBar,
                        { width: `${Math.min(usedPercent, 100)}%` },
                      ]}
                    />
                  </View>
                  <View style={styles.balanceDetail}>
                    <Text style={styles.balanceUsed}>
                      {used} dari {entitled} hari digunakan
                    </Text>
                  </View>
                </View>
              );
            })}
          </View>
        ) : (
          <View style={styles.emptyBalances}>
            <Ionicons name="information-circle" size={48} color={textSecondary} />
            <Text style={styles.emptyText}>Belum ada data saldo cuti</Text>
          </View>
        )}
      </View>

      {/* Quick Actions */}
      <View style={styles.actionsSection}>
        <TouchableOpacity
          testID="leave-create-button"
          accessibilityLabel="Ajukan Cuti"
          style={styles.actionCard}
          onPress={() => setShowCreateModal(true)}
          activeOpacity={0.8}
        >
          <Ionicons name="add-circle" size={28} color={primary} />
          <Text style={styles.actionText}>Ajukan Cuti</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.actionCard}
          onPress={() => router.push('/(dashboard)/leave/history')}
          activeOpacity={0.8}
        >
          <Ionicons name="list" size={28} color={primary} />
          <Text style={styles.actionText}>Riwayat Lengkap</Text>
        </TouchableOpacity>
      </View>

      {/* Recent Requests */}
      <View style={styles.sectionCard}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Pengajuan Terbaru</Text>
          <TouchableOpacity onPress={() => router.push('/(dashboard)/leave/history')}>
            <Text style={styles.seeAll}>Lihat Semua</Text>
          </TouchableOpacity>
        </View>
        {/* GAP-6 (Talenta: who's on leave) — siapa cuti hari ini dari tim */}
        <View style={{ marginBottom: 12 }}>
          <Text style={{ fontSize: 13, fontWeight: '700', color: textSecondary, marginBottom: 6 }}>
            Siapa cuti hari ini (tim)
          </Text>
          {teamToday.length === 0 ? (
            <Text style={{ fontSize: 12, color: textSecondary }}>Tidak ada anggota tim yang cuti hari ini.</Text>
          ) : (
            teamToday.slice(0, 5).map((t: any, i: number) => (
              <Text key={i} style={{ fontSize: 12, color: textSecondary }}>
                • {t.employee?.fullName || t.employeeName || t.employeeId} — {t.leaveType?.name || t.leaveTypeName || 'Cuti'}
              </Text>
            ))
          )}
        </View>
        {leaveRequests.length > 0 ? (
          leaveRequests.slice(0, 5).map((request) => {
            const leaveType = leaveTypes.find((lt) => lt.id === request.leaveTypeId);
            return (
              <TouchableOpacity
                key={request.id}
                style={styles.requestCard}
                onPress={() => router.push(`/leave/detail/${request.id}`)}
                activeOpacity={0.8}
              >
                <View style={styles.requestLeft}>
                  <View style={[styles.requestTypeIcon, { backgroundColor: leaveType?.color || primary }]}>
                    <Ionicons name="calendar" size={20} color="#fff" />
                  </View>
                  <View>
                    <Text style={styles.requestType}>{leaveType?.name || 'Cuti'}</Text>
                    <Text style={styles.requestDate}>
                      {formatDate(request.startDate)} - {formatDate(request.endDate)}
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
                  <Ionicons name="chevron-forward" size={20} color={textSecondary} />
                </View>
              </TouchableOpacity>
            );
          })
        ) : (
          <View style={styles.emptyRequests}>
            <Ionicons name="document-text" size={48} color={textSecondary} />
            <Text style={styles.emptyText}>Belum ada pengajuan cuti</Text>
            <TouchableOpacity style={styles.emptyAction} onPress={() => setShowCreateModal(true)}>
              <Text style={styles.emptyActionText}>Ajukan Cuti Pertama</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>

      {/* Create Leave Modal */}
      <Modal visible={showCreateModal} animationType="slide" transparent={true}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Ajukan Cuti</Text>
              <TouchableOpacity onPress={() => setShowCreateModal(false)}>
                <Ionicons name="close" size={24} color={textSecondary} />
              </TouchableOpacity>
            </View>

            <View style={styles.modalBody}>
              <View style={styles.formGroup}>
                <Text style={styles.formLabel}>Jenis Cuti *</Text>
                <TouchableOpacity
                  style={[
                    styles.selectButton,
                    selectedLeaveType && styles.selectButtonSelected,
                  ]}
                  onPress={() => setShowTypePicker(true)}
                  testID="leave-type-select"
                >
                  <Text style={styles.selectText}>
                    {selectedLeaveType?.name || 'Pilih jenis cuti'}
                  </Text>
                  <Ionicons name="chevron-down" size={20} color="#64748b" />
                </TouchableOpacity>
                {selectedLeaveType?.requiresDocument && (
                  <Text style={styles.requiredHint}>Jenis ini wajib menyertakan lampiran dokumen</Text>
                )}
              </View>

              <View style={styles.formRow}>
                <View style={styles.formGroup}>
                  <Text style={styles.formLabel}>Tanggal Mulai *</Text>
                  <TouchableOpacity
                    style={styles.dateButton}
                    onPress={() => openDatePicker('start')}
                    testID="leave-start-date"
                  >
                    <Text style={startDate ? styles.dateButtonText : styles.dateButtonPlaceholder}>
                      {startDate ? formatDate(startDate) : 'Pilih tanggal'}
                    </Text>
                  </TouchableOpacity>
                </View>
                <View style={styles.formGroup}>
                  <Text style={styles.formLabel}>Tanggal Selesai *</Text>
                  <TouchableOpacity
                    style={styles.dateButton}
                    onPress={() => openDatePicker('end')}
                    testID="leave-end-date"
                  >
                    <Text style={endDate ? styles.dateButtonText : styles.dateButtonPlaceholder}>
                      {endDate ? formatDate(endDate) : 'Pilih tanggal'}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>

              <View style={styles.formGroup}>
                <Text style={styles.formLabel}>Alasan *</Text>
                <TextInput
                  style={styles.textArea}
                  placeholder="Jelaskan alasan cuti..."
                  value={reason}
                  onChangeText={setReason}
                  multiline
                  numberOfLines={4}
                />
              </View>

              {/* P0(b): lampiran pendukung — wajib bila jenis cuti requiresDocument */}
              <View style={styles.formGroup}>
                <Text style={styles.formLabel}>
                  Lampiran {selectedLeaveType?.requiresDocument ? '*' : '(opsional)'}
                </Text>
                {documentUrl ? (
                  <View style={styles.attachmentFile}>
                    <Ionicons name="document-attach" size={20} color="#1e3a8a" />
                    <Text style={styles.attachmentFileName} numberOfLines={1}>
                      {documentName}
                    </Text>
                    <TouchableOpacity
                      onPress={() => {
                        setDocumentUrl('');
                        setDocumentName('');
                      }}
                      accessibilityLabel="Hapus lampiran"
                    >
                      <Ionicons name="close-circle" size={22} color="#dc2626" />
                    </TouchableOpacity>
                  </View>
                ) : (
                  <TouchableOpacity
                    style={styles.attachmentButton}
                    onPress={pickDocument}
                    disabled={docUploading}
                    testID="leave-attachment-pick"
                  >
                    {docUploading ? (
                      <ActivityIndicator size="small" color="#1e3a8a" />
                    ) : (
                      <>
                        <Ionicons name="cloud-upload-outline" size={18} color="#1e3a8a" />
                        <Text style={styles.attachmentButtonText}>Pilih Lampiran (Gambar)</Text>
                      </>
                    )}
                  </TouchableOpacity>
                )}
              </View>
            </View>

            <View style={styles.modalFooter}>
              <TouchableOpacity style={styles.modalButtonCancel} onPress={() => setShowCreateModal(false)}>
                <Text style={styles.modalButtonText}>Batal</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalButtonConfirm, creating && styles.modalButtonLoading]}
                onPress={handleCreateLeave}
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

      {/* P0(a): picker jenis cuti (sebelumnya onPress no-op) */}
      <Modal visible={showTypePicker} animationType="slide" transparent={true}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Pilih Jenis Cuti</Text>
              <TouchableOpacity onPress={() => setShowTypePicker(false)}>
                <Ionicons name="close" size={24} color="#64748b" />
              </TouchableOpacity>
            </View>
            <ScrollView style={styles.typePickerList}>
              {leaveTypes.map((lt) => (
                <TouchableOpacity
                  key={lt.id}
                  style={[
                    styles.typeOption,
                    selectedLeaveType?.id === lt.id && styles.typeOptionSelected,
                  ]}
                  onPress={() => {
                    setSelectedLeaveType(lt);
                    setShowTypePicker(false);
                  }}
                >
                  <View style={styles.typeOptionInfo}>
                    <Text style={styles.typeOptionText}>{lt.name}</Text>
                    <Text style={styles.typeOptionCode}>
                      {lt.code}
                      {lt.isBalanceDeducting === false ? ' • tidak memotong saldo' : ''}
                    </Text>
                  </View>
                  {lt.requiresDocument && (
                    <View style={styles.typeBadge}>
                      <Text style={styles.typeBadgeText}>Wajib lampiran</Text>
                    </View>
                  )}
                  {selectedLeaveType?.id === lt.id && (
                    <Ionicons name="checkmark-circle" size={22} color="#1e3a8a" />
                  )}
                </TouchableOpacity>
              ))}
              {leaveTypes.length === 0 && (
                <Text style={styles.emptyText}>Belum ada jenis cuti</Text>
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* P0(a): kalender tanggal (sebelumnya onPress no-op) */}
      <Modal visible={dateTarget !== null} animationType="fade" transparent={true}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {dateTarget === 'start' ? 'Tanggal Mulai' : 'Tanggal Selesai'}
              </Text>
              <TouchableOpacity onPress={() => setDateTarget(null)}>
                <Ionicons name="close" size={24} color="#64748b" />
              </TouchableOpacity>
            </View>
            <View style={styles.calendarBody}>
              <View style={styles.calendarHeader}>
                <TouchableOpacity
                  style={styles.calendarNav}
                  onPress={() => setCalMonth((m) => subMonths(m, 1))}
                  accessibilityLabel="Bulan sebelumnya"
                >
                  <Ionicons name="chevron-back" size={20} color="#1e3a8a" />
                </TouchableOpacity>
                <Text style={styles.calendarMonthTitle}>
                  {format(calMonth, 'MMMM yyyy', { locale: idLocale })}
                </Text>
                <TouchableOpacity
                  style={styles.calendarNav}
                  onPress={() => setCalMonth((m) => addMonths(m, 1))}
                  accessibilityLabel="Bulan berikutnya"
                >
                  <Ionicons name="chevron-forward" size={20} color="#1e3a8a" />
                </TouchableOpacity>
              </View>
              <View style={styles.calendarWeekRow}>
                {['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'].map((d) => (
                  <Text key={d} style={styles.calendarWeekDay}>
                    {d}
                  </Text>
                ))}
              </View>
              <View style={styles.calendarGrid}>
                {calendarDays.map((day) => {
                  const disabled = isDateDisabled(day);
                  const inMonth = isSameMonth(day, calMonth);
                  const selectedIso = dateTarget === 'start' ? startDate : endDate;
                  const selected = !!selectedIso && isSameDay(day, parseISO(selectedIso));
                  return (
                    <TouchableOpacity
                      key={day.toISOString()}
                      style={[
                        styles.calendarDay,
                        selected && styles.calendarDaySelected,
                        disabled && styles.calendarDayDisabled,
                      ]}
                      disabled={disabled}
                      onPress={() => handleSelectDate(day)}
                      activeOpacity={0.6}
                    >
                      <Text
                        style={[
                          styles.calendarDayText,
                          selected && styles.calendarDayTextSelected,
                          !inMonth && styles.calendarDayTextMuted,
                        ]}
                      >
                        {format(day, 'd')}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}
