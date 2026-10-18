'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  RefreshControl,
  ActivityIndicator,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { attendanceApi } from '@/lib/api';
import { useAttendanceStore } from '@/store/attendanceStore';
import styles from './LeaveScreen.style';
import { LeaveRequest } from '@/types/api';

/**
 * P0(a): Riwayat Cuti lengkap — target tombol "Riwayat Lengkap"/"Lihat Semua"
 * di layar utama cuti yang sebelumnya mengarah ke route yang tidak ada.
 */

type StatusFilter = 'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';

const FILTERS: Array<{ value: StatusFilter; label: string }> = [
  { value: 'ALL', label: 'Semua' },
  { value: 'PENDING', label: 'Menunggu' },
  { value: 'APPROVED', label: 'Disetujui' },
  { value: 'REJECTED', label: 'Ditolak' },
  { value: 'CANCELLED', label: 'Dibatalkan' },
];

const formatDate = (dateString: string) => {
  const date = new Date(dateString);
  return date.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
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

export default function LeaveHistoryScreen() {
  const router = useRouter();
  const leaveTypes = useAttendanceStore((s) => s.leaveTypes);

  const [requests, setRequests] = useState<LeaveRequest[]>([]);
  const [filter, setFilter] = useState<StatusFilter>('ALL');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      const res = await attendanceApi.getLeaveRequests({ limit: 200 });
      setRequests(res?.data ?? []);
    } catch (e: any) {
      setError(e?.message || 'Gagal memuat riwayat cuti');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered =
    filter === 'ALL' ? requests : requests.filter((r) => r.status === filter);

  return (
    <View style={styles.container}>
      <View style={styles.headerBar}>
        <TouchableOpacity style={styles.headerBack} onPress={() => router.back()}>
          <Ionicons name="chevron-back" size={24} color="#1e3a8a" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Riwayat Cuti</Text>
      </View>

      <View style={styles.filterRow}>
        {FILTERS.map((f) => (
          <TouchableOpacity
            key={f.value}
            style={[styles.filterChip, filter === f.value && styles.filterChipActive]}
            onPress={() => setFilter(f.value)}
          >
            <Text
              style={[
                styles.filterChipText,
                filter === f.value && styles.filterChipTextActive,
              ]}
            >
              {f.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {loading ? (
        <View style={styles.loading}>
          <ActivityIndicator size="large" color="#1e3a8a" />
        </View>
      ) : error ? (
        <View style={styles.emptyRequests}>
          <Ionicons name="alert-circle" size={48} color="#64748b" />
          <Text style={styles.emptyText}>{error}</Text>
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
      ) : (
        <ScrollView
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 24 }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                void load();
              }}
              colors={['#1e3a8a']}
            />
          }
          showsVerticalScrollIndicator={false}
        >
          {filtered.length === 0 ? (
            <View style={styles.emptyRequests}>
              <Ionicons name="document-text" size={48} color="#64748b" />
              <Text style={styles.emptyText}>Belum ada pengajuan dengan filter ini</Text>
            </View>
          ) : (
            <View style={styles.sectionCard}>
              {filtered.map((request) => {
                const leaveType =
                  leaveTypes.find((lt) => lt.id === request.leaveTypeId) ?? request.leaveType;
                return (
                  <TouchableOpacity
                    key={request.id}
                    style={styles.requestCard}
                    onPress={() => router.push(`/leave/detail/${request.id}`)}
                    activeOpacity={0.8}
                  >
                    <View style={styles.requestLeft}>
                      <View
                        style={[
                          styles.requestTypeIcon,
                          { backgroundColor: leaveType?.color || '#1e3a8a' },
                        ]}
                      >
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
                      <View style={[styles.statusBadge, statusStyle(request.status)]}>
                        <Text style={styles.statusText}>{statusLabel(request.status)}</Text>
                      </View>
                      <Ionicons name="chevron-forward" size={20} color="#64748b" />
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}
        </ScrollView>
      )}
    </View>
  );
}
