'use client';

import { useEffect, useState, useCallback } from 'react';
import {
  View, Text, ScrollView, RefreshControl, ActivityIndicator, TouchableOpacity,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import styles from './AnnouncementScreen.style';
import { colors } from '@/lib/theme';
import { Announcement } from '@/types/api';
import { announcementApi } from '@/lib/api';

export default function AnnouncementScreen() {
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadAnnouncements = useCallback(async () => {
    setLoading(true);
    try {
      const data = await announcementApi.getAnnouncements({ limit: 50 });
      setAnnouncements(data);
    } catch (e) {
      setAnnouncements([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadAnnouncements();
  }, [loadAnnouncements]);

  const typeColor = (type: string) => {
    switch (type) {
      case 'URGENT': return colors.danger;
      case 'WARNING': return colors.warning;
      case 'EVENT': return '#2563eb';
      case 'POLICY': return '#7c3aed';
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
        <RefreshControl refreshing={refreshing} onRefresh={loadAnnouncements} />
      }
    >
      <View style={styles.header}>
        <Ionicons name="megaphone" size={32} color={colors.primary} />
        <Text style={styles.title}>Pengumuman</Text>
        <Text style={styles.subtitle}>Informasi terbaru dari perusahaan</Text>
      </View>

      {announcements.length === 0 ? (
        <View style={styles.emptyState}>
          <Ionicons name="document-outline" size={48} color={colors.textSecondary} />
          <Text style={styles.emptyText}>Belum ada pengumuman</Text>
        </View>
      ) : (
        announcements.map((a) => (
          <TouchableOpacity key={a.id} style={styles.card}>
            <View style={styles.typeBadge}>
              <Text style={styles.typeText}>{a.type}</Text>
            </View>
            <View style={styles.cardContent}>
              <Text style={styles.cardTitle}>{a.title}</Text>
              <Text style={styles.cardBody}>{a.content}</Text>
              <View style={styles.cardFooter}>
                <Ionicons name="calendar" size={14} color={colors.textSecondary} />
                <Text style={styles.cardDate}>
                  {new Date(a.publishAt).toLocaleDateString('id-ID', {
                    day: 'numeric', month: 'short', year: 'numeric',
                  })}
                </Text>
              </View>
            </View>
          </TouchableOpacity>
        ))
      )}
    </ScrollView>
  );
}
