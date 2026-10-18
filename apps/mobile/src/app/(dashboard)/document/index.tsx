'use client';

import { useEffect, useState, useCallback } from 'react';
import {
  View, Text, ScrollView, RefreshControl, ActivityIndicator, TouchableOpacity,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import styles from './DocumentScreen.style';
import { colors } from '@/lib/theme';
import { Document } from '@/types/api';
import { documentApi } from '@/lib/api';

export default function DocumentScreen() {
  const [documents, setDocuments] = useState<Document[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadDocuments = useCallback(async () => {
    setLoading(true);
    try {
      const data = await documentApi.getMyDocuments();
      setDocuments(data as Document[]);
    } catch (e) {
      setDocuments([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadDocuments();
  }, [loadDocuments]);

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
        <RefreshControl refreshing={refreshing} onRefresh={loadDocuments} />
      }
    >
      <View style={styles.header}>
        <Ionicons name="document-outline" size={32} color={colors.primary} />
        <Text style={styles.title}>Dokumen Saya</Text>
        <Text style={styles.subtitle}>Dokumen perusahaan yang tersedia untuk Anda</Text>
      </View>

      {documents.length === 0 ? (
        <View style={styles.emptyState}>
          <Ionicons name="folder-outline" size={48} color={colors.textSecondary} />
          <Text style={styles.emptyText}>Belum ada dokumen</Text>
        </View>
      ) : (
        documents.map((doc) => (
          <TouchableOpacity key={doc.id} style={styles.card}>
            <View style={styles.cardIcon}>
              <Ionicons name="document-text-outline" size={24} color={colors.primary} />
            </View>
            <View style={styles.cardContent}>
              <Text style={styles.cardTitle}>{doc.title}</Text>
              {doc.description && (
                <Text style={styles.cardBody}>{doc.description}</Text>
              )}
              <View style={styles.cardFooter}>
                <Ionicons name="document-outline" size={14} color={colors.textSecondary} />
                <Text style={styles.cardVersion}>v{doc.version}</Text>
                <Text style={styles.cardDate}>
                  {new Date(doc.createdAt).toLocaleDateString('id-ID', {
                    day: 'numeric', month: 'short', year: 'numeric',
                  })}
                </Text>
              </View>
            </View>
            <Ionicons name="chevron-forward-outline" size={20} color={colors.textSecondary} />
          </TouchableOpacity>
        ))
      )}
    </ScrollView>
  );
}
