'use client';

import { useCallback, useState } from 'react';
import {
  View, Text, TextInput, ScrollView, RefreshControl, ActivityIndicator, TouchableOpacity,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { StyleSheet } from 'react-native';
import { colors } from '@/lib/theme';
import { authApi } from '@/lib/api';

// GAP Talenta Mobile: Company Directory — cari rekan kerja + info kontak dasar.
export default function DirectoryScreen() {
  const [q, setQ] = useState('');
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [searched, setSearched] = useState(false);

  const search = useCallback(async (keyword?: string) => {
    setLoading(true);
    try {
      const data = await authApi.searchDirectory({ q: keyword ?? q, limit: 20 });
      setRows(Array.isArray(data) ? data : []);
      setSearched(true);
    } catch {
      setRows([]);
      setSearched(true);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [q]);

  return (
    <ScrollView
      style={s.container}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => search()} />}
    >
      <View style={s.header}>
        <Ionicons name="people" size={32} color={colors.primary} />
        <Text style={s.title}>Direktori Karyawan</Text>
        <Text style={s.subtitle}>Cari rekan kerja & info kontak dasar</Text>
      </View>
      <View style={s.searchRow}>
        <TextInput
          style={s.input}
          placeholder="Cari nama / email / NIP..."
          value={q}
          onChangeText={setQ}
          onSubmitEditing={() => search()}
          returnKeyType="search"
          testID="directory-search-input"
        />
        <TouchableOpacity style={s.btn} onPress={() => search()} disabled={loading}>
          <Ionicons name="search" size={20} color="#fff" />
        </TouchableOpacity>
      </View>
      {loading ? (
        <ActivityIndicator size="large" color={colors.primary} />
      ) : !searched ? (
        <View style={s.empty}><Text style={s.emptyText}>Ketik kata kunci lalu cari.</Text></View>
      ) : rows.length === 0 ? (
        <View style={s.empty}><Text style={s.emptyText}>Tidak ditemukan.</Text></View>
      ) : (
        rows.map((e) => (
          <View key={e.id} style={s.card}>
            <View style={s.avatar}>
              <Text style={s.avatarText}>{`${e.firstName?.[0] ?? ''}${e.lastName?.[0] ?? ''}`.toUpperCase()}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={s.name}>{`${e.firstName ?? ''} ${e.lastName ?? ''}`.trim()}</Text>
              <Text style={s.meta}>{e.position?.name ?? '-'} • {e.department?.name ?? '-'}</Text>
              <Text style={s.meta}>{e.email}</Text>
              {e.phone ? <Text style={s.meta}>{e.phone}</Text> : null}
            </View>
          </View>
        ))
      )}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background, padding: 16 },
  header: { alignItems: 'center', marginVertical: 12 },
  title: { fontSize: 20, fontWeight: '800', color: colors.text, marginTop: 8 },
  subtitle: { fontSize: 12, color: colors.textSecondary, marginTop: 4 },
  searchRow: { flexDirection: 'row', gap: 8, marginVertical: 12 },
  input: { flex: 1, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, fontSize: 14, color: colors.text },
  btn: { backgroundColor: colors.primary, borderRadius: 12, paddingHorizontal: 16, justifyContent: 'center', alignItems: 'center' },
  empty: { alignItems: 'center', marginTop: 32 },
  emptyText: { color: colors.textSecondary, fontSize: 13 },
  card: { flexDirection: 'row', gap: 12, backgroundColor: colors.card, borderRadius: 14, padding: 14, marginBottom: 10, borderWidth: 1, borderColor: colors.border, alignItems: 'center' },
  avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.primaryLight, justifyContent: 'center', alignItems: 'center' },
  avatarText: { fontWeight: '800', color: colors.primary },
  name: { fontSize: 15, fontWeight: '700', color: colors.text },
  meta: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
});
