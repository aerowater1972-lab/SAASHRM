'use client';

import { useEffect, useState, useCallback } from 'react';
import {
  View, Text, ScrollView, RefreshControl, ActivityIndicator, TouchableOpacity,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import styles from './NotificationScreen.style';
import { colors } from '@/lib/theme';
import { Notification } from '@/types/api';
import { notificationApi } from '@/lib/api';

export default function NotificationScreen() {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    try {
      const [list, count] = await Promise.all([
        notificationApi.getNotifications({ includeArchived: false }),
        notificationApi.getUnreadCount(),
      ]);
      setNotifications(list);
      setUnreadCount(count.count ?? 0);
    } catch (e) {
      setNotifications([]);
      setUnreadCount(0);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  const markRead = useCallback(async (id: string) => {
    try {
      await notificationApi.markRead(id);
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)),
      );
      setUnreadCount((c) => Math.max(0, c - 1));
    } catch (e) {
      Alert.alert('Gagal menandai sebagai dibaca');
    }
  }, []);

  const markAllRead = useCallback(async () => {
    try {
      await notificationApi.markAllRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
    } catch (e) {
      Alert.alert('Gagal menandai semua sebagai dibaca');
    }
  }, []);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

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
        <RefreshControl refreshing={refreshing} onRefresh={loadNotifications} />
      }
    >
      <View style={styles.header}>
        <Ionicons name="notifications" size={32} color={colors.primary} />
        <Text style={styles.title}>Notifikasi</Text>
        {unreadCount > 0 && (
          <TouchableOpacity
            style={styles.markAllRead}
            onPress={markAllRead}
            disabled={unreadCount === 0}
          >
            <Text style={styles.markAllReadText}>Tandai semua dibaca ({unreadCount})</Text>
          </TouchableOpacity>
        )}
      </View>

      {notifications.length === 0 ? (
        <View style={styles.emptyState}>
          <Ionicons name="barbell-outline" size={48} color={colors.textSecondary} />
          <Text style={styles.emptyText}>Belum ada notifikasi</Text>
        </View>
      ) : (
        notifications.map((n) => (
          <TouchableOpacity
            key={n.id}
            style={[styles.card, !n.isRead && styles.cardUnread]}
            onPress={() => markRead(n.id)}
          >
            <View style={styles.cardIcon}>
              <Ionicons
                name={n.isRead ? 'notifications-outline' : 'notifications'}
                size={20}
                color={n.isRead ? colors.textSecondary : colors.primary}
              />
            </View>
            <View style={styles.cardContent}>
              <View style={styles.cardHeaderRow}>
                <Text style={[styles.cardTitle, !n.isRead && styles.cardTitleUnread]}>
                  {n.title}
                </Text>
                <Text style={styles.cardTime}>
                  {new Date(n.createdAt).toLocaleDateString('id-ID', {
                    day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
                  })}
                </Text>
              </View>
              <Text style={styles.cardBody}>{n.message}</Text>
            </View>
            {!n.isRead && (
              <View style={styles.unreadDot} />
            )}
          </TouchableOpacity>
        ))
      )}
    </ScrollView>
  );
}
