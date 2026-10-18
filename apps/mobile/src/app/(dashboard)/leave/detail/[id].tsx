'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Alert,
  Linking,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { attendanceApi } from '@/lib/api';
import { useAttendanceStore } from '@/store/attendanceStore';
import styles from '../LeaveScreen.style';
import { LeaveRequest } from '@/types/api';

/**
 * P0(a): Detail pengajuan cuti — target kartu "Pengajuan Terbaru" yang
 * sebelumnya mengarah ke route `/leave/detail/[id]` yang tidak ada.
 */

const formatDate = (dateString: string) => {
  const date = new Date(dateString);
  return date.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

const statusLabel = (status: LeaveRequest['status']) =>
  status === 'PENDING'
    ? 'Menunggu'
    : status === 'APPROVED'
      ? 'Disetujui'
      : status === 'REJECTED'
        ? 'Ditolak'
        : 'Dibatalkan';

const statusStyle = (status: LeaveRequest['status']) => {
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

export default function LeaveDetailScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const cancelLeaveRequest = useAttendanceStore((s) => s.cancelLeaveRequest);

  const [request, setRequest] = useState<LeaveRequest | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    try {
      setError(null);
      const data = await attendanceApi.getLeaveRequest(String(id));
      setRequest(data);
    } catch (e: any) {
      setError(e?.message || 'Gagal memuat detail cuti');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCancel = () => {
    if (!request) return;
    Alert.alert('Batalkan Pengajuan', 'Yakin ingin membatalkan pengajuan cuti ini?', [
      { text: 'Kembali', style: 'cancel' },
      {
        text: 'Ya, Batalkan',
        style: 'destructive',
        onPress: async () => {
          setCancelling(true);
          try {
            await cancelLeaveRequest(request.id);
            await load();
          } catch (e: any) {
            Alert.alert('Gagal', e.message || 'Gagal membatalkan pengajuan');
          } finally {
            setCancelling(false);
          }
        },
      },
    ]);
  };

  const openDocument = async () => {
    if (!request?.documentUrl) return;
    try {
      await Linking.openURL(request.documentUrl);
    } catch {
      Alert.alert('Gagal', 'Tidak dapat membuka lampiran');
    }
  };

  const header = (
    <View style={styles.headerBar}>
      <TouchableOpacity style={styles.headerBack} onPress={() => router.back()}>
        <Ionicons name="chevron-back" size={24} color="#1e3a8a" />
      </TouchableOpacity>
      <Text style={styles.headerTitle}>Detail Cuti</Text>
    </View>
  );

  if (loading) {
    return (
      <View style={styles.container}>
        {header}
        <View style={styles.loading}>
          <ActivityIndicator size="large" color="#1e3a8a" />
        </View>
      </View>
    );
  }

  if (error || !request) {
    return (
      <View style={styles.container}>
        {header}
        <View style={styles.emptyRequests}>
          <Ionicons name="alert-circle" size={48} color="#64748b" />
          <Text style={styles.emptyText}>{error || 'Pengajuan tidak ditemukan'}</Text>
          <TouchableOpacity
            style={styles.emptyAction}
            onPress={() => {
              setLoading(true);
              void load();
            }}
          >
            <Text style={styles.emptyActionText}>Coba Lagi</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  const leaveType = request.leaveType;

  return (
    <View style={styles.container}>
      {header}

      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 32 }}>
        <View style={styles.sectionCard}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 12 }}>
            <View
              style={[
                styles.requestTypeIcon,
                { backgroundColor: leaveType?.color || '#1e3a8a' },
              ]}
            >
              <Ionicons name="calendar" size={20} color="#fff" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.requestType}>{leaveType?.name || 'Cuti'}</Text>
              <Text style={styles.requestDate}>{leaveType?.code}</Text>
            </View>
            <View style={[styles.statusBadge, statusStyle(request.status)]}>
              <Text style={styles.statusText}>{statusLabel(request.status)}</Text>
            </View>
          </View>

          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Tanggal Mulai</Text>
            <Text style={styles.detailValue}>{formatDate(request.startDate)}</Text>
          </View>
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Tanggal Selesai</Text>
            <Text style={styles.detailValue}>{formatDate(request.endDate)}</Text>
          </View>
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Jumlah Hari</Text>
            <Text style={styles.detailValue}>{Number(request.totalDays)} hari</Text>
          </View>
          {request.isUrgent && (
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Prioritas</Text>
              <Text style={[styles.detailValue, { color: '#b45309' }]}>
                Mendesak (H-1/same-day)
              </Text>
            </View>
          )}
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Alasan</Text>
            <Text style={styles.detailValue}>{request.reason}</Text>
          </View>
          {request.status === 'REJECTED' && !!request.rejectedReason && (
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Alasan Penolakan</Text>
              <Text style={[styles.detailValue, { color: '#b91c1c' }]}>
                {request.rejectedReason}
              </Text>
            </View>
          )}
          {request.approvedAt && (
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Waktu Keputusan</Text>
              <Text style={styles.detailValue}>{formatDate(request.approvedAt)}</Text>
            </View>
          )}

          {request.documentUrl ? (
            <TouchableOpacity style={styles.docLink} onPress={openDocument}>
              <Ionicons name="document-attach" size={20} color="#1e3a8a" />
              <Text style={styles.docLinkText}>Buka Lampiran</Text>
              <Ionicons name="open-outline" size={18} color="#1e3a8a" />
            </TouchableOpacity>
          ) : (
            <View style={styles.docLink}>
              <Ionicons name="document-text-outline" size={20} color="#64748b" />
              <Text style={[styles.docLinkText, { color: '#64748b' }]}>
                Tidak ada lampiran
              </Text>
            </View>
          )}

          {request.status === 'PENDING' && (
            <View style={styles.cancelRow}>
              <TouchableOpacity
                style={styles.cancelButton}
                onPress={handleCancel}
                disabled={cancelling}
              >
                {cancelling ? (
                  <ActivityIndicator size="small" color="#b91c1c" />
                ) : (
                  <Text style={styles.cancelButtonText}>Batalkan Pengajuan</Text>
                )}
              </TouchableOpacity>
            </View>
          )}
        </View>
      </ScrollView>
    </View>
  );
}
