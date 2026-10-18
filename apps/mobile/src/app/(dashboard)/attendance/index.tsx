'use client';

import { useEffect, useState, useCallback, useRef } from 'react';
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
  Platform,
  PermissionsAndroid,
} from 'react-native';
import { useRouter } from 'expo-router';
import * as Location from 'expo-location';
import * as Camera from 'expo-camera';
import * as FaceDetector from 'expo-face-detector';
import { Ionicons } from '@expo/vector-icons';
import { useAuthStore } from '@/store/authStore';
import { useAttendanceStore } from '@/store/attendanceStore';
import { useBiometricStore } from '@/store/biometricStore';
import { useSyncStore } from '@/store/syncStore';
import styles from './AttendanceScreen.style';
import { colors } from '@/lib/theme';
import { AttendanceRecord, LocationPoint } from '@/types/api';
import { attendanceApi } from '@/lib/api';
import FaceCapture from '@/components/biometric/FaceCapture';
import GPSLocation from '@/components/location/GPSLocation';
import { useLocationPing } from '@/hooks/useLocationPing';

const { primary, primaryLight, success, warning, danger, background, card, text, textSecondary, border } = colors;

type AttendanceStatus = 'PRESENT' | 'LATE' | 'EARLY_LEAVE' | 'ABSENT' | 'ON_LEAVE' | 'WFH';

const STATUS_CONFIG: Record<AttendanceStatus, { label: string; color: string; icon: string }> = {
  PRESENT: { label: 'Hadir', color: success, icon: 'checkmark-circle' },
  LATE: { label: 'Terlambat', color: warning, icon: 'time' },
  EARLY_LEAVE: { label: 'Pulang Cepat', color: warning, icon: 'exit' },
  ABSENT: { label: 'Tidak Hadir', color: danger, icon: 'close-circle' },
  ON_LEAVE: { label: 'Cuti', color: '#2563eb', icon: 'calendar-clear' },
  WFH: { label: 'WFH', color: '#7c3aed', icon: 'wifi' },
};

// CameraView dari expo-camera (SDK ≥51). Diakses via namespace karena
// typings expo-camera/face-detector di project ini sudah pre-existing error.
const CameraViewComponent = (Camera as any).CameraView;

export default function AttendanceScreen() {
  const router = useRouter();
  const { user, hasPermission } = useAuthStore();
  const { todayRecord, fetchTodayRecord, checkIn, checkOut, isLoading: attendanceLoading } = useAttendanceStore();
  const { isEnrolled, checkEnrollmentStatus, verifyFace, clearVerifyResult } = useBiometricStore();
  const { addToQueue, processQueue } = useSyncStore();
  const [refreshing, setRefreshing] = useState(false);
  const [checkingIn, setCheckingIn] = useState(false);
  const [checkingOut, setCheckingOut] = useState(false);
  const [showFaceCapture, setShowFaceCapture] = useState(false);
  // Arah capture yang sedang berjalan: 'in' = check-in, 'out' = check-out.
  const [faceAction, setFaceAction] = useState<'in' | 'out'>('in');
  const [showGPSLocation, setShowGPSLocation] = useState(false);
  const [currentLocation, setCurrentLocation] = useState<LocationPoint | null>(null);
  const [monthStats, setMonthStats] = useState({ workdays: 0, present: 0, late: 0, leave: 0 });
  const [corrections, setCorrections] = useState<any[]>([]);
  const [corrIn, setCorrIn] = useState('');
  const [corrOut, setCorrOut] = useState('');
  const [corrReason, setCorrReason] = useState('');
  const [corrSending, setCorrSending] = useState(false);
  const [locationPermission, setLocationPermission] = useState<'granted' | 'denied' | 'undetermined'>('undetermined');
  const [cameraPermission, setCameraPermission] = useState<'granted' | 'denied' | 'undetermined'>('undetermined');
  // G4 parity: scan QR absensi kiosk → clock-in/out dengan qrToken tervalidasi.
  const [showQrScanner, setShowQrScanner] = useState(false);
  const qrHandledRef = useRef(false);

  // Live Tracking foreground ping — aktif hanya untuk field worker & saat izin lokasi ada.
  const isFieldWorker = Boolean((user as any)?.isFieldWorker);
  const { lastPingAt, sending: pingSending, error: pingError } = useLocationPing(
    isFieldWorker && locationPermission === 'granted',
  );

  const loadData = useCallback(async () => {
    await Promise.all([
      fetchTodayRecord(),
      checkEnrollmentStatus(),
    ]);
    // GAP-5: muat riwayat koreksi milik saya (best-effort).
    try {
      const res: any = await attendanceApi.getCorrections({}).catch(() => ({ data: [] }));
      setCorrections(res?.data ?? (Array.isArray(res) ? res : []));
    } catch { /* abaikan */ }
    setRefreshing(false);
  }, [fetchTodayRecord, checkEnrollmentStatus]);

  // GAP-5: kirim koreksi untuk record hari ini (jam HH:MM → ISO hari ini).
  const handleCorrection = useCallback(async () => {
    if (!todayRecord) {
      Alert.alert('Info', 'Belum ada record hari ini.');
      return;
    }
    if (!corrReason.trim()) {
      Alert.alert('Error', 'Alasan koreksi harus diisi.');
      return;
    }
    const hhmm = /^([01]\d|2[0-3]):[0-5]\d$/;
    if ((corrIn && !hhmm.test(corrIn)) || (corrOut && !hhmm.test(corrOut))) {
      Alert.alert('Error', 'Format jam harus HH:MM 24-jam (contoh 08:05).');
      return;
    }
    if (!corrIn && !corrOut) {
      Alert.alert('Error', 'Isi minimal salah satu jam koreksi.');
      return;
    }
    const day = new Date((todayRecord as any).date || new Date()).toISOString().slice(0, 10);
    setCorrSending(true);
    try {
      await attendanceApi.createCorrection(todayRecord.id, {
        clockIn: corrIn ? `${day}T${corrIn}:00` : undefined,
        clockOut: corrOut ? `${day}T${corrOut}:00` : undefined,
        reason: corrReason.trim(),
      });
      Alert.alert('Berhasil', 'Koreksi absensi dikirim, menunggu persetujuan.');
      setCorrIn(''); setCorrOut(''); setCorrReason('');
      const res: any = await attendanceApi.getCorrections({}).catch(() => ({ data: [] }));
      setCorrections(res?.data ?? (Array.isArray(res) ? res : []));
    } catch (e: any) {
      Alert.alert('Gagal', e?.response?.data?.message || e?.message || 'Gagal mengirim koreksi');
    } finally {
      setCorrSending(false);
    }
  }, [todayRecord, corrIn, corrOut, corrReason]);

  useEffect(() => {
    loadData();
    requestPermissions();
    // GAP-4: muat ringkasan bulan berjalan dari API agar statistik riil (bukan hardcode).
    (async () => {
      try {
        const now = new Date();
        const start = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
        const res: any = await attendanceApi.getRecords({ startDate: start, limit: 100 });
        const rows: any[] = res?.data ?? (Array.isArray(res) ? res : []);
        const present = rows.filter((r) => r.status === 'PRESENT' || r.status === 'WFH').length;
        const late = rows.filter((r) => r.status === 'LATE').length;
        const leave = rows.filter((r) => r.status === 'ON_LEAVE').length;
        setMonthStats({ workdays: rows.length, present, late, leave });
      } catch { /* offline: biarkan 0 */ }
    })();
  }, [loadData]);

  const requestPermissions = async () => {
    // Location permission
    const { status: locStatus } = await Location.requestForegroundPermissionsAsync();
    setLocationPermission(locStatus);

    // Camera permission
    const { status: camStatus } = await Camera.requestCameraPermissionsAsync();
    setCameraPermission(camStatus);
  };

  const handleCheckIn = async () => {
    if (!currentLocation) {
      Alert.alert('Lokasi Diperlukan', 'Silakan tunggu hingga lokasi GPS terdeteksi atau izinkan akses lokasi.');
      return;
    }

    if (!isEnrolled) {
      Alert.alert('Wajah Belum Terdaftar', 'Silakan daftarkan wajah Anda terlebih dahulu di menu Pengaturan > Biometrik.');
      return;
    }

    setFaceAction('in');
    setShowFaceCapture(true);
  };

  const handleCheckOut = async () => {
    if (!currentLocation) {
      Alert.alert('Lokasi Diperlukan', 'Silakan tunggu hingga lokasi GPS terdeteksi atau izinkan akses lokasi.');
      return;
    }

    if (!isEnrolled) {
      Alert.alert('Wajah Belum Terdaftar', 'Silakan daftarkan wajah Anda terlebih dahulu di menu Pengaturan > Biometrik.');
      return;
    }

    setFaceAction('out');
    setShowFaceCapture(true);
  };

  const onFaceVerified = async (
    embedding: number[],
    isCheckIn: boolean,
    livenessToken?: string,
  ) => {
    const { success, confidence } = await verifyFace(embedding, livenessToken);

    if (!success) {
      Alert.alert('Verifikasi Gagal', 'Wajah tidak dikenali. Silakan coba lagi dengan pencayaan yang lebih baik.');
      setShowFaceCapture(false);
      return;
    }

    try {
      if (isCheckIn) {
        setCheckingIn(true);
        await checkIn({
          latitude: currentLocation!.latitude,
          longitude: currentLocation!.longitude,
          accuracy: currentLocation!.accuracy,
          address: currentLocation!.address,
          method: 'FACE',
          embedding,
          livenessToken,
        });
      } else {
        setCheckingOut(true);
        await checkOut({
          latitude: currentLocation!.latitude,
          longitude: currentLocation!.longitude,
          accuracy: currentLocation!.accuracy,
          address: currentLocation!.address,
          method: 'FACE',
          embedding,
          livenessToken,
        });
      }
      setShowFaceCapture(false);
      Alert.alert('Berhasil', isCheckIn ? 'Check-in berhasil!' : 'Check-out berhasil!');
      loadData();
    } catch (error: any) {
      // Add to sync queue for offline support
      addToQueue({
        type: isCheckIn ? 'ATTENDANCE_CHECKIN' : 'ATTENDANCE_CHECKOUT',
        payload: {
          latitude: currentLocation!.latitude,
          longitude: currentLocation!.longitude,
          accuracy: currentLocation!.accuracy,
          address: currentLocation!.address,
          method: 'FACE',
          embedding,
          livenessToken,
        },
      });
      setShowFaceCapture(false);
      Alert.alert('Disisipkan ke Antrean', 'Anda offline. Data akan disinkronkan saat online kembali.');
    } finally {
      setCheckingIn(false);
      setCheckingOut(false);
      clearVerifyResult();
    }
  };

  // ——— G4 parity: QR kiosk scan ———
  // Token QR adalah HMAC berjendela-waktu dari server (GET /attendance/qr-token);
  // terima payload mentah atau URL yang membawa token sebagai path/query.
  const extractQrToken = (data: string): string | null => {
    const raw = (data || '').trim();
    if (!raw) return null;
    if (/^\d+\.[0-9a-f]+$/i.test(raw)) return raw; // format token langsung
    try {
      const url = new URL(raw);
      const fromQuery = url.searchParams.get('token');
      if (fromQuery) return fromQuery;
      const lastSegment = url.pathname.split('/').filter(Boolean).pop();
      if (lastSegment && /^\d+\.[0-9a-f]+$/i.test(lastSegment)) return lastSegment;
    } catch {
      // bukan URL — kemungkinan token mentah yang tidak cocok pola di atas
    }
    return null;
  };

  const handleQrScanned = async ({ data }: { data: string }) => {
    if (qrHandledRef.current) return;
    qrHandledRef.current = true;

    const token = extractQrToken(data);
    setShowQrScanner(false);
    if (!token) {
      Alert.alert('QR Tidak Dikenali', 'Bukan QR absensi yang valid. Gunakan QR kiosk dari admin/HR.');
      qrHandledRef.current = false;
      return;
    }

    try {
      if (canCheckIn) {
        setCheckingIn(true);
        await checkIn({ method: 'QR', qrToken: token });
        Alert.alert('Berhasil', 'Check-in QR berhasil!');
      } else if (canCheckOut) {
        setCheckingOut(true);
        await checkOut({ method: 'QR', qrToken: token });
        Alert.alert('Berhasil', 'Check-out QR berhasil!');
      } else {
        Alert.alert('Tidak Perlu Absen', 'Anda sudah check-in dan check-out hari ini.');
      }
      loadData();
    } catch (error: any) {
      Alert.alert('Gagal', error?.message || 'Absensi QR gagal. Coba scan ulang.');
    } finally {
      setCheckingIn(false);
      setCheckingOut(false);
      qrHandledRef.current = false;
    }
  };

  const canCheckIn = !todayRecord?.checkInTime;
  const canCheckOut = todayRecord?.checkInTime && !todayRecord?.checkOutTime;

  const status = todayRecord?.status || 'ABSENT';
  const statusConfig = STATUS_CONFIG[status];

  return (
    <ScrollView
      style={styles.container}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={loadData} colors={[primary]} />
      }
      showsVerticalScrollIndicator={false}
    >
      {/* Status Card */}
      <View style={[styles.statusCard, { backgroundColor: statusConfig.color }]}>
        <View style={styles.statusHeader}>
          <Text style={styles.statusLabel}>Status Hari Ini</Text>
          <View style={styles.statusBadge}>
            <Ionicons name={statusConfig.icon} size={20} color="#fff" />
            <Text style={styles.statusText}>{statusConfig.label}</Text>
          </View>
        </View>
        <View style={styles.statusTimes}>
          {todayRecord?.checkInTime && (
            <View style={styles.timeItem}>
              <Ionicons name="login" size={18} color="#fff" opacity={0.9} />
              <View>
                <Text style={styles.timeLabel}>Check-in</Text>
                <Text style={styles.timeValue}>{formatTime(todayRecord.checkInTime)}</Text>
              </View>
            </View>
          )}
          {todayRecord?.checkOutTime && (
            <View style={styles.timeItem}>
              <Ionicons name="logout" size={18} color="#fff" opacity={0.9} />
              <View>
                <Text style={styles.timeLabel}>Check-out</Text>
                <Text style={styles.timeValue}>{formatTime(todayRecord.checkOutTime)}</Text>
              </View>
            </View>
          )}
          {!todayRecord?.checkInTime && (
            <View style={styles.timeItem}>
              <Ionicons name="help-circle" size={18} color="#fff" opacity={0.7} />
              <View>
                <Text style={styles.timeLabel}>Belum Check-in</Text>
                <Text style={styles.timeValue}>Tap tombol di bawah untuk mulai</Text>
              </View>
            </View>
          )}
        </View>
      </View>

      {/* Live Tracking Status (field worker only) */}
      {isFieldWorker && (
        <View style={styles.sectionCard}>
          <View style={styles.sectionHeader}>
            <Ionicons name="navigate" size={20} color={primary} />
            <Text style={styles.sectionTitle}>Live Tracking</Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8 }}>
            <View style={[styles.locationDot, { backgroundColor: pingSending ? warning : (lastPingAt ? '#059669' : '#9ca3af') }]} />
            <Text style={{ color: textSecondary, fontSize: 13, flex: 1 }}>
              {pingError
                ? `Gagal mengirim lokasi: ${pingError}`
                : pingSending
                  ? 'Mengirim lokasi…'
                  : lastPingAt
                    ? `Lokasi terkirim ${new Date(lastPingAt).toLocaleTimeString('id-ID')}`
                    : 'Menunggu pembaruan lokasi…'}
            </Text>
          </View>
        </View>
      )}

      {/* Location Status */}
      <View style={styles.sectionCard}>
        <View style={styles.sectionHeader}>
          <Ionicons name="location" size={20} color={primary} />
          <Text style={styles.sectionTitle}>Lokasi GPS</Text>
        </View>
        <View style={styles.locationCard}>
          <View style={styles.locationStatus}>
            <View style={[
              styles.locationDot,
              { backgroundColor: locationPermission === 'granted' ? '#059669' : '#dc2626' }
            ]} />
            <Text style={styles.locationText}>
              {locationPermission === 'granted'
                ? currentLocation
                  ? `Lat: ${currentLocation.latitude.toFixed(6)}, Lng: ${currentLocation.longitude.toFixed(6)}`
                  : 'Mendeteksi lokasi...'
                : 'Izin lokasi ditolak'}
            </Text>
          </View>
          {currentLocation?.address && (
            <Text style={styles.addressText}>{currentLocation.address}</Text>
          )}
        </View>
      </View>

      {/* Biometric Status */}
      <View style={styles.sectionCard}>
        <View style={styles.sectionHeader}>
          <Ionicons name="scan-face" size={20} color={primary} />
          <Text style={styles.sectionTitle}>Verifikasi Wajah</Text>
        </View>
        <View style={styles.biometricCard}>
          <View style={styles.biometricStatus}>
            <View style={[
              styles.biometricDot,
              { backgroundColor: isEnrolled ? '#059669' : '#dc2626' }
            ]} />
            <Text style={styles.biometricText}>
              {isEnrolled ? 'Wajah terdaftar ✓' : 'Wajah belum terdaftar'}
            </Text>
          </View>
          {!isEnrolled && (
            <TouchableOpacity
              style={styles.enrollButton}
              onPress={() => router.push('/(dashboard)/settings/biometric')}
            >
              <Text style={styles.enrollButtonText}>Daftar Wajah</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* Action Buttons */}
      <View style={styles.actionsSection}>
        <TouchableOpacity
          testID="checkin-button"
          accessibilityLabel="Check In"
          style={[
            styles.actionButton,
            styles.checkInButton,
            !canCheckIn && styles.actionButtonDisabled,
            checkingIn && styles.actionButtonLoading,
          ]}
          onPress={handleCheckIn}
          disabled={!canCheckIn || checkingIn || checkingOut}
          activeOpacity={0.8}
        >
          {checkingIn ? (
            <ActivityIndicator color="#fff" size="small" />
          ) : (
            <>
              <Ionicons name="login" size={24} color="#fff" style={styles.buttonIcon} />
              <Text style={styles.buttonText}>Check In</Text>
            </>
          )}
        </TouchableOpacity>

        <TouchableOpacity
          testID="checkout-button"
          accessibilityLabel="Check Out"
          style={[
            styles.actionButton,
            styles.checkOutButton,
            !canCheckOut && styles.actionButtonDisabled,
            checkingOut && styles.actionButtonLoading,
          ]}
          onPress={handleCheckOut}
          disabled={!canCheckOut || checkingIn || checkingOut}
          activeOpacity={0.8}
        >
          {checkingOut ? (
            <ActivityIndicator color="#fff" size="small" />
          ) : (
            <>
              <Ionicons name="logout" size={24} color="#fff" style={styles.buttonIcon} />
              <Text style={styles.buttonText}>Check Out</Text>
            </>
          )}
        </TouchableOpacity>

        {/* G4 parity: absensi via scan QR kiosk (token tervalidasi server) */}
        <TouchableOpacity
          testID="qr-scan-button"
          accessibilityLabel="Absen dengan QR"
          style={[styles.actionButton, { backgroundColor: '#fff', borderWidth: 1, borderColor: primary }]}
          onPress={() => {
            qrHandledRef.current = false;
            setShowQrScanner(true);
          }}
          disabled={checkingIn || checkingOut}
          activeOpacity={0.8}
        >
          <Ionicons name="qr-code" size={22} color={primary} style={styles.buttonIcon} />
          <Text style={[styles.buttonText, { color: primary }]}>Scan QR Absensi</Text>
        </TouchableOpacity>
      </View>

      {/* Koreksi absensi — GAP-5 Talenta parity: ajukan koreksi utk record hari ini + riwayat koreksi */}
      <View style={styles.sectionCard}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Koreksi Absensi</Text>
        </View>
        {todayRecord ? (
          <>
            <Text style={{ fontSize: 12, color: textSecondary, marginBottom: 8 }}>
              Ajukan koreksi jam untuk hari ini (mis. lupa check-in/out).
            </Text>
            <View style={{ flexDirection: 'row', gap: 8, marginBottom: 8 }}>
              <TextInput
                style={{ flex: 1, minHeight: 44, borderWidth: 1, borderColor: border, borderRadius: 10, paddingHorizontal: 12, color: text }}
                placeholder="Jam masuk koreksi (HH:MM)"
                value={corrIn}
                onChangeText={setCorrIn}
                testID="correction-in-input"
              />
              <TextInput
                style={{ flex: 1, minHeight: 44, borderWidth: 1, borderColor: border, borderRadius: 10, paddingHorizontal: 12, color: text }}
                placeholder="Jam pulang koreksi (HH:MM)"
                value={corrOut}
                onChangeText={setCorrOut}
                testID="correction-out-input"
              />
            </View>
            <TextInput
              style={{ minHeight: 60, borderWidth: 1, borderColor: border, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8, color: text }}
              placeholder="Alasan koreksi..."
              value={corrReason}
              onChangeText={setCorrReason}
              multiline
              testID="correction-reason-input"
            />
            <TouchableOpacity
              style={[styles.actionButton, styles.checkInButton, { marginTop: 10 }]}
              onPress={handleCorrection}
              disabled={corrSending}
              testID="correction-submit-button"
            >
              {corrSending
                ? <ActivityIndicator color="#fff" size="small" />
                : <Text style={styles.buttonText}>Kirim Koreksi</Text>}
            </TouchableOpacity>
          </>
        ) : (
          <Text style={{ fontSize: 12, color: textSecondary }}>Belum ada record hari ini — koreksi tersedia setelah ada record.</Text>
        )}
        {corrections.length > 0 && (
          <View style={{ marginTop: 12 }}>
            <Text style={{ fontSize: 13, fontWeight: '700', color: text, marginBottom: 6 }}>Riwayat koreksi</Text>
            {corrections.slice(0, 5).map((c: any) => (
              <Text key={c.id} style={{ fontSize: 12, color: textSecondary }}>
                • {c.attendance?.date ? new Date(c.attendance.date).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' }) : ''} — {c.status}
              </Text>
            ))}
          </View>
        )}
      </View>

      {/* Quick Stats — GAP: hitung dari riwayat nyata, bukan hardcode */}
      <View style={styles.sectionCard}>
        <Text style={styles.sectionTitle}>Ringkasan Bulan Ini</Text>
        <View style={styles.statsGrid}>
          <View style={styles.statItem}>
            <Text style={styles.statValue}>{String(monthStats.workdays)}</Text>
            <Text style={styles.statLabel}>Hari Kerja</Text>
          </View>
          <View style={styles.statItem}>
            <Text style={styles.statValue}>{String(monthStats.present)}</Text>
            <Text style={styles.statLabel}>Hadir</Text>
          </View>
          <View style={styles.statItem}>
            <Text style={styles.statValue}>{String(monthStats.late)}</Text>
            <Text style={styles.statLabel}>Terlambat</Text>
          </View>
          <View style={styles.statItem}>
            <Text style={styles.statValue}>{String(monthStats.leave)}</Text>
            <Text style={styles.statLabel}>Cuti</Text>
          </View>
        </View>
      </View>

      {/* Recent Records */}
      <View style={styles.sectionCard}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Riwayat Terbaru</Text>
          <TouchableOpacity onPress={() => router.push('/(dashboard)/attendance/history')}>
            <Text style={styles.seeAll}>Lihat Semua</Text>
          </TouchableOpacity>
        </View>
        {attendanceLoading ? (
          <View style={styles.loading}>
            <ActivityIndicator color={primary} />
          </View>
        ) : (
          todayRecord ? (
            <View style={styles.recordCard}>
              <View style={styles.recordHeader}>
                <View style={styles.recordDate}>
                  <Text style={styles.recordDay}>15</Text>
                  <Text style={styles.recordMonth}>JAN</Text>
                </View>
                <View style={styles.recordStatus}>
                  <View style={[styles.statusDot, { backgroundColor: statusConfig.color }]} />
                  <Text style={[styles.recordStatusText, { color: statusConfig.color }]}>{statusConfig.label}</Text>
                </View>
              </View>
              <View style={styles.recordDetails}>
                {todayRecord.checkInTime && (
                  <View style={styles.detailItem}>
                    <Ionicons name="login" size={16} color={textSecondary} />
                    <Text style={styles.detailText}>Masuk: {formatTime(todayRecord.checkInTime)}</Text>
                  </View>
                )}
                {todayRecord.checkOutTime && (
                  <View style={styles.detailItem}>
                    <Ionicons name="logout" size={16} color={textSecondary} />
                    <Text style={styles.detailText}>Pulang: {formatTime(todayRecord.checkOutTime)}</Text>
                  </View>
                )}
                {todayRecord.workHours && (
                  <View style={styles.detailItem}>
                    <Ionicons name="time" size={16} color={textSecondary} />
                    <Text style={styles.detailText}>Kerja: {todayRecord.workHours} jam</Text>
                  </View>
                )}
              </View>
            </View>
          ) : (
            <View style={styles.emptyState}>
              <Ionicons name="calendar" size={48} color={textSecondary} />
              <Text style={styles.emptyText}>Belum ada riwayat absensi</Text>
            </View>
          )
        )}
      </View>

      {/* Face Capture Modal — absensi wajah dengan tantangan liveness */}
      <Modal
        visible={showFaceCapture}
        animationType="slide"
        transparent={false}
        onRequestClose={() => setShowFaceCapture(false)}
      >
        <FaceCapture
          requireLiveness
          title={faceAction === 'in' ? 'Absen Masuk' : 'Absen Pulang'}
          subtitle={`Arahkan wajah ke dalam frame untuk ${faceAction === 'in' ? 'check-in' : 'check-out'}`}
          onCapture={(embedding, _quality, livenessToken) =>
            onFaceVerified(embedding, faceAction === 'in', livenessToken)
          }
          onCancel={() => setShowFaceCapture(false)}
        />
      </Modal>

      {/* QR Scanner Modal — scan QR absensi kiosk (G4 parity) */}
      <Modal
        visible={showQrScanner}
        animationType="slide"
        transparent={false}
        onRequestClose={() => setShowQrScanner(false)}
      >
        <View style={{ flex: 1, backgroundColor: '#000' }}>
          <CameraViewComponent
            style={{ flex: 1 }}
            barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
            onBarcodeScanned={handleQrScanned}
          />
          <View style={{ position: 'absolute', top: 56, left: 0, right: 0, alignItems: 'center' }}>
            <Text style={{ color: '#fff', fontSize: 15, fontWeight: '600', backgroundColor: 'rgba(0,0,0,0.55)', paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20 }}>
              Arahkan kamera ke QR absensi kiosk
            </Text>
          </View>
          <TouchableOpacity
            style={{ position: 'absolute', bottom: 48, alignSelf: 'center', backgroundColor: 'rgba(0,0,0,0.6)', paddingHorizontal: 24, paddingVertical: 12, borderRadius: 24 }}
            onPress={() => setShowQrScanner(false)}
          >
            <Text style={{ color: '#fff', fontSize: 15, fontWeight: '600' }}>Tutup</Text>
          </TouchableOpacity>
        </View>
      </Modal>
    </ScrollView>
  );
}

function formatTime(dateString: string): string {
  const date = new Date(dateString);
  return date.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
}