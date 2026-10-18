'use client';

import { useEffect, useState, useCallback } from 'react';
import {
  View, Text, ScrollView, RefreshControl, ActivityIndicator, TouchableOpacity,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import styles from './BenefitScreen.style';
import { colors } from '@/lib/theme';
import { Benefit, BenefitEnrollment } from '@/types/api';
import { benefitApi } from '@/lib/api';

export default function BenefitScreen() {
  const [enrollments, setEnrollments] = useState<BenefitEnrollment[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadBenefits = useCallback(async () => {
    setLoading(true);
    try {
      const data = await benefitApi.getMyBenefits();
      setEnrollments(data);
    } catch (e) {
      setEnrollments([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadBenefits();
  }, [loadBenefits]);

  const statusColor = (status: string) => {
    switch (status) {
      case 'ACTIVE': return colors.success;
      case 'EXPIRED': return colors.warning;
      case 'CANCELLED': return colors.danger;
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
        <RefreshControl refreshing={refreshing} onRefresh={loadBenefits} />
      }
    >
      <View style={styles.header}>
        <Ionicons name="heart-outline" size={32} color={colors.primary} />
        <Text style={styles.title}>Manfaat Karyawan</Text>
        <Text style={styles.subtitle}>Kelola benefit dan pencairan Anda</Text>
      </View>

      {enrollments.length === 0 ? (
        <View style={styles.emptyState}>
          <Ionicons name="gift-outline" size={48} color={colors.textSecondary} />
          <Text style={styles.emptyText}>Belum ada benefit aktif</Text>
        </View>
      ) : (
        enrollments.map((e) => (
          <TouchableOpacity key={e.id} style={styles.card}>
            <View style={styles.cardHeader}>
              <View style={styles.benefitInfo}>
                <Text style={styles.benefitName}>{e.benefit?.name ?? 'Benefit'}</Text>
                <Text style={[styles.benefitStatus, { color: statusColor(e.status) }]}>
                  {e.status}
                </Text>
              </View>
              <Text style={styles.benefitType}>{e.benefit?.type ?? '-'}</Text>
            </View>
            <View style={styles.cardBody}>
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Status</Text>
                <Text style={styles.infoValue}>{e.status}</Text>
              </View>
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Terdaftar sejak</Text>
                <Text style={styles.infoValue}>
                  {new Date(e.enrolledAt).toLocaleDateString('id-ID', {
                    day: 'numeric', month: 'short', year: 'numeric',
                  })}
                </Text>
              </View>
              {e.expiredAt && (
                <View style={styles.infoRow}>
                  <Text style={styles.infoLabel}>Berlaku hingga</Text>
                  <Text style={styles.infoValue}>
                    {new Date(e.expiredAt).toLocaleDateString('id-ID', {
                      day: 'numeric', month: 'short', year: 'numeric',
                    })}
                  </Text>
                </View>
              )}
            </View>
            {e.status === 'ACTIVE' && (
              <TouchableOpacity style={styles.cancelButton} onPress={() => {}}>
                <Text style={styles.cancelButtonText}>Batalkan</Text>
              </TouchableOpacity>
            )}
          </TouchableOpacity>
        ))
      )}
    </ScrollView>
  );
}
