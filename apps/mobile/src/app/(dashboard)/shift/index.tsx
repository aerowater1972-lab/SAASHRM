'use client';

import { useEffect, useState, useCallback } from 'react';
import {
  View, Text, ScrollView, RefreshControl, ActivityIndicator, TouchableOpacity,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import styles from './ShiftScreen.style';
import { colors } from '@/lib/theme';
import { ShiftRosterEntry } from '@/types/api';
import { shiftApi } from '@/lib/api';

export default function ShiftScreen() {
  const [roster, setRoster] = useState<ShiftRosterEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadRoster = useCallback(async () => {
    setLoading(true);
    try {
      const data = await shiftApi.getMyRoster();
      setRoster(data);
    } catch (e) {
      setRoster([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadRoster();
  }, [loadRoster]);

  const statusColor = (status: string) => {
    switch (status) {
      case 'SCHEDULED': return colors.textSecondary;
      case 'PRESENT': return colors.success;
      case 'ABSENT': return colors.danger;
      case 'LATE': return colors.warning;
      case 'LEAVE': return '#2563eb';
      default: return colors.primary;
    }
  };

  if (loading) {
    return (
      <View style={styles.container}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.container}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={loadRoster} />
      }
    >
      <View style={styles.header}>
        <Ionicons name="calendar-outline" size={32} color={colors.primary} />
        <Text style={styles.title}>Jadwal Shift</Text>
        <Text style={styles.subtitle}>Roster shift 30 hari ke depan</Text>
      </View>

      {roster.length === 0 ? (
        <View style={styles.emptyState}>
          <Ionicons name="calendar-clear-outline" size={48} color={colors.textSecondary} />
          <Text style={styles.emptyText}>Belum ada jadwal shift</Text>
        </View>
      ) : (
        roster.map((entry) => (
          <TouchableOpacity key={entry.id} style={styles.card}>
            <View style={styles.cardHeader}>
              <View style={styles.dateColumn}>
                <Text style={styles.day}>{new Date(entry.date).getDate()}</Text>
                <Text style={styles.month}>
                  {new Date(entry.date).toLocaleDateString('id-ID', { month: 'short' }).toUpperCase()}
                </Text>
              </View>
              <View style={styles.shiftInfo}>
                <Text style={styles.shiftName}>{entry.shift?.name ?? 'Shift'}</Text>
                <Text style={styles.shiftTime}>
                  {entry.shift?.startTime} - {entry.shift?.endTime}
                </Text>
              </View>
              <Text style={[styles.statusBadge, { backgroundColor: statusColor(entry.status) + '20' }]}>
                {entry.status}
              </Text>
            </View>
            {entry.checkIn && (
              <View style={styles.checkInfo}>
                <Ionicons name="log-in" size={14} color={colors.success} />
                <Text style={styles.checkText}>Masuk: {new Date(entry.checkIn).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}</Text>
              </View>
            )}
            {entry.checkOut && (
              <View style={styles.checkInfo}>
                <Ionicons name="log-out" size={14} color={colors.danger} />
                <Text style={styles.checkText}>Pulang: {new Date(entry.checkOut).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}</Text>
              </View>
            )}
          </TouchableOpacity>
        ))
      )}
    </ScrollView>
  );
}
