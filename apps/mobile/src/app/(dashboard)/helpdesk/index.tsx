
'use client';

import { useCallback, useMemo, useState } from 'react';
import * as React from 'react';
import { View, Text, TextInput, TouchableOpacity, ScrollView, RefreshControl, ActivityIndicator, Alert, Modal, FlatList, TouchableWithoutFeedback } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Dimensions } from 'react-native';
import { colors } from '@/lib/theme';
import { useAuthStore } from '@/store/authStore';
import { helpdeskApi, HelpdeskTicket, HelpdeskComment, KbArticle, helpdeskCategory, helpdeskPriority, helpdeskStatus, HelpdeskCategory, HelpdeskPriority, HelpdeskStatus } from '@/lib/api';

const { width } = Dimensions.get('window');

type TabKey = 'my-tickets' | 'admin-queue' | 'kb';

export default function HelpdeskScreen() {
  const router = useRouter();
  const { user } = useAuthStore();
  const isAdmin = user.permissions?.includes('helpdesk:manage') ?? false;

  const [activeTab, setActiveTab] = useState<TabKey>('my-tickets');
  const [tickets, setTickets] = useState<HelpdeskTicket[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedTicket, setSelectedTicket] = useState<HelpdeskTicket | null>(null);
  const [commentContent, setCommentContent] = useState('');
  const [commenting, setCommenting] = useState(false);
  const [kbArticles, setKbArticles] = useState<KbArticle[]>([]);
  const [kbLoading, setKbLoading] = useState(false);
  const [kbSearch, setKbSearch] = useState('');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [formCategory, setFormCategory] = useState<HelpdeskCategory>('OTHER');
  const [formTitle, setFormTitle] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formPriority, setFormPriority] = useState<HelpdeskPriority>('NORMAL');
  const [creating, setCreating] = useState(false);

  const loadTickets = useCallback(async (retry = false) => {
    setLoading(true);
    try {
      const params: Record<string, any> = { page: 1, limit: 25 };
      if (activeTab === 'admin-queue') {
        params.status = undefined;
      } else if (activeTab === 'my-tickets') {
        params.status = 'OPEN,IN_PROGRESS';
      }
      const data = await helpdeskApi.getMyTickets(params);
      setTickets(Array.isArray(data) ? data : []);
    } catch (e) {
      if (!retry) {
        Alert.alert('Gagal memuat ticket', 'Coba lagi nanti.');
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [activeTab]);

  const loadKb = useCallback(async () => {
    setKbLoading(true);
    try {
      const data = await helpdeskApi.listKnowledgeBaseArticles({ page: 1, limit: 30 });
      setKbArticles(Array.isArray(data) && data.data ? data.data : []);
    } catch {
      setKbArticles([]);
    } finally {
      setKbLoading(false);
    }
  }, []);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadTickets(true);
  }, [loadTickets]);

  const submitTicket = useCallback(async () => {
    if (!formTitle.trim() || !formDescription.trim()) {
      Alert.alert('Isian wajib', 'Judul dan deskripsi harus diisi.');
      return;
    }
    setCreating(true);
    try {
      const created = await helpdeskApi.createTicket({
        category: formCategory,
        title: formTitle.trim(),
        description: formDescription.trim(),
        priority: formPriority,
      });
      Alert.alert('Sukses', 'Ticket ' + created.ticketNumber + ' berhasil dibuat.',
        [{ text: 'OK', onPress: () => {
          setShowCreateModal(false);
          setFormTitle('');
          setFormDescription('');
          loadTickets();
        } }]
      );
    } catch (e: any) {
      Alert.alert('Gagal', e.response?.data?.message || 'Gagal membuat ticket.');
    } finally {
      setCreating(false);
    }
  }, [formCategory, formTitle, formDescription, formPriority, loadTickets]);

  const addComment = useCallback(async () => {
    if (!commentContent.trim() || !selectedTicket) return;
    setCommenting(true);
    try {
      await helpdeskApi.addComment(selectedTicket.id, { content: commentContent.trim() });
      setCommentContent('');
      const updated = await helpdeskApi.getTicket(selectedTicket.id);
      setSelectedTicket(updated);
    } catch (e: any) {
      Alert.alert('Gagal', e.response?.data?.message || 'Gagal menambahkan komentar.');
    } finally {
      setCommenting(false);
    }
  }, [commentContent, selectedTicket]);

  const filteredKb = useMemo(() => {
    const q = kbSearch.trim().toLowerCase();
    if (!q) return kbArticles;
    return kbArticles.filter(a => a.title.toLowerCase().includes(q) || a.tags.some(t => t.toLowerCase().includes(q)));
  }, [kbArticles, kbSearch]);

  const statusColor = (s: string) => {
    switch (s.toUpperCase()) {
      case 'OPEN': return colors.warning;
      case 'IN_PROGRESS': return colors.primary;
      case 'RESOLVED': return '#22C55E';
      case 'CLOSED': return colors.textSecondary;
      default: return colors.textSecondary;
    }
  };

  const statusIcon = (s: string) => {
    switch (s.toUpperCase()) {
      case 'OPEN': return 'alert-circle';
      case 'IN_PROGRESS': return 'time';
      case 'RESOLVED': return 'checkmark-circle';
      case 'CLOSED': return 'checkmark-circle';
      default: return 'ellipse';
    }
  };

  const tabs: Array<{ key: 'my-tickets' | 'admin-queue' | 'kb'; label: string; icon: string }> = [
    { key: 'my-tickets', label: 'Ticket Saya', icon: 'mail' },
    { key: 'admin-queue', label: 'Admin Queue', icon: 'people' },
    { key: 'kb', label: 'Knowledge Base', icon: 'book' },
  ];
  return (
    <View style={s.container}>
      <View style={s.header}>
        <Ionicons name='help-circle' size={28} color={colors.primary} />
        <Text style={s.headerTitle}>Helpdesk</Text>
        <Text style={s.headerSubtitle}>Bantu tim selesaikan masalah Anda</Text>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.tabs}>
        {(tabs as const).map((tab) => (
          <TouchableOpacity
            key={tab.key}
            style={[s.tab, activeTab === tab.key && s.tabActive]}
            onPress={() => { setActiveTab(tab.key); setRefreshing(true); loadTickets(); }}
          >
            <Ionicons name={tab.icon} size={18} color={activeTab === tab.key ? colors.primary : colors.textSecondary} />
            <Text style={[s.tabText, activeTab === tab.key && s.tabTextActive]}>{tab.label}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {activeTab === 'my-tickets' && (
        <FlatList
          data={tickets}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <TouchableOpacity style={s.card} onPress={() => setSelectedTicket(item)}>
              <View style={s.cardAvatar}>
                <Ionicons name={statusIcon(item.status)} size={18} color={statusColor(item.status)} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={s.cardTitle} numberOfLines={2}>{item.title}</Text>
                <Text style={s.cardSub}>No. {item.ticketNumber} ??? {item.category} ??? {item.priority}</Text>
                <Text style={[s.cardTime, { color: colors.textSecondary }]}>
                  {item.updatedAt ? new Date(item.updatedAt).toLocaleString('id-ID') : ''}
                </Text>
              </View>
            </TouchableOpacity>
          )}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={s.listContent}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        />
      )}

      {activeTab === 'admin-queue' && (
        <FlatList
          data={tickets}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <View style={s.card}>
              <View style={s.cardHeader}>
                <View style={s.cardAvatar}>
                  <Ionicons name={statusIcon(item.status)} size={18} color={statusColor(item.status)} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={s.cardTitle} numberOfLines={2}>{item.title}</Text>
                  <Text style={s.cardSub}>No. {item.ticketNumber} ??? {item.category} ??? {item.priority}</Text>
                  {item.assignee ? <Text style={s.cardSub}>Assignee: {item.assignee.fullName}</Text> : null}
                </View>
                <View style={{ alignItems: 'center' }}>
                  <Text style={[s.statusBadge, { backgroundColor: statusColor(item.status) + '20', color: statusColor(item.status) }]}>
                    {item.status}
                  </Text>
                </View>
              </View>
            </View>
            )}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={s.listContent}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        />
      )}

      {activeTab === 'kb' && (
        <React.Fragment>
          <View style={s.searchBar}>
            <Ionicons name='search' size={18} color={colors.textSecondary} />
            <TextInput
              style={s.searchInput}
              placeholder='Cari artikel Knowledge Base...'
              value={kbSearch}
              onChangeText={setKbSearch}
              returnKeyType='search'
            />
          </View>
          <FlatList
            data={filteredKb}
            keyExtractor={(item) => item.id}
            renderItem={({ item }) => (
              <TouchableOpacity style={s.card} onPress={() => router.push('/helpdesk/article/' + item.id)}>
                <View style={s.cardAvatar}>
                  <Ionicons name='book' size={18} color={colors.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={s.cardTitle} numberOfLines={2}>{item.title}</Text>
                  <Text style={s.cardSub}>{item.category} ??? {item.helpfulCount} takdir membantu</Text>
                </View>
              </TouchableOpacity>
              )}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={s.listContent}
            refreshControl={<RefreshControl refreshing={kbLoading} onRefresh={loadKb} />}
          />
        </React.Fragment>
      )}

      <Modal visible={showCreateModal} animationType='slide' onRequestClose={() => setShowCreateModal(false)}>
        <TouchableWithoutFeedback onPress={() => setShowCreateModal(false)}>
          <View style={s.modalOverlay}>
            <View style={s.modalCard}>
              <Text style={s.modalTitle}>Buat Ticket Baru</Text>
              <TextInput
                style={s.modalInput}
                placeholder='Judul ticket'
                value={formTitle}
                onChangeText={setFormTitle}
                multiline
                numberOfLines={2}
                placeholderTextColor={colors.textSecondary}
              />
              <TextInput
                style={s.modalInput}
                placeholder='Deskripsi / detail masalah'
                value={formDescription}
                onChangeText={setFormDescription}
                multiline
                numberOfLines={6}
                placeholderTextColor={colors.textSecondary}
              />
              <View style={s.modalSelectRow}>
                <Text style={s.modalLabel}>Kategori</Text>
                <TextInput style={[s.modalSelect, s.modalSelectWide]} value={formCategory} editable={false} />
              </View>
              <View style={s.modalSelectRow}>
                <Text style={s.modalLabel}>Prioritas</Text>
                <TextInput style={[s.modalSelect, s.modalSelectWide]} value={formPriority} editable={false} />
              </View>
              <View style={s.modalFooter}>
                <TouchableOpacity style={[s.modalCancel, (!formTitle.trim() && !formDescription.trim()) && s.disabled]} onPress={() => setShowCreateModal(false)} disabled={!formTitle.trim() && !formDescription.trim()}>
                  <Text style={s.modalCancelText}>Batal</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[s.modalSubmit, (!formTitle.trim() || !formDescription.trim()) && s.disabled]} onPress={submitTicket} disabled={!formTitle.trim() || !formDescription.trim()}>
                  <Text style={s.modalSubmitText}>{creating ? 'Membuat...' : 'Buat Ticket'}</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </TouchableWithoutFeedback>
      </Modal>

      <Modal visible={!!selectedTicket} animationType='slide' onRequestClose={() => setSelectedTicket(null)}>
        <TouchableWithoutFeedback onPress={() => setSelectedTicket(null)}>
          <View style={s.modalOverlay}>
            <View style={s.modalCard}>
              {selectedTicket ? (
                <React.Fragment>
                  <View style={s.modalHeader}>
                    <Text style={s.modalTitle}>{selectedTicket.title}</Text>
                    <Text style={[s.statusBadge, { backgroundColor: statusColor(selectedTicket.status) + '20', color: statusColor(selectedTicket.status) }]}>
                      {selectedTicket.status}
                    </Text>
                  </View>
                  <Text style={s.modalMeta}>No. {selectedTicket.ticketNumber} ??? {selectedTicket.category} ??? {selectedTicket.priority}</Text>
                  <Text style={s.modalNote}>{selectedTicket.description}</Text>
                  <View style={s.commentSection}>
                    <Text style={s.commentLabel}>Komentar</Text>
                    {(() => {
                      const detail = selectedTicket as any;
                      const comments = (detail as any)?.comments || [];
                      if (comments.length === 0) return <Text style={s.commentEmpty}>Belum ada komentar.</Text>;
                      return comments.map((c: HelpdeskComment) => (
                        <View key={c.id} style={s.commentRow}>
                          <View style={s.commentAvatar}>
                            <Text style={s.commentAvatarText}>{c.author?.fullName?.[0] ?? ''}</Text>
                          </View>
                          <View style={s.commentBody}>
                            <Text style={s.commentAuthor}>{c.author?.fullName ?? 'Unknown'}</Text>
                            <Text style={s.commentText}>{c.content}</Text>
                            <Text style={[s.commentTime, { color: colors.textSecondary }]}>{new Date(c.createdAt).toLocaleString('id-ID')}</Text>
                          </View>
                        </View>
                      ));
                    })()}
                  </View>
                  <View style={s.commentInputRow}>
                    <TextInput
                      style={s.commentInput}
                      placeholder='Tulis komentar...'
                      value={commentContent}
                      onChangeText={setCommentContent}
                      placeholderTextColor={colors.textSecondary}
                    />
                    <TouchableOpacity style={s.commentBtn} onPress={addComment} disabled={commenting || !commentContent.trim()}>
                      <Ionicons name='send' size={18} color='#fff' />
                    </TouchableOpacity>
                  </View>
                </React.Fragment>
              ) : (
                <Text style={s.modalEmpty}>Pilih ticket untuk melihat detail.</Text>
              )}
              <TouchableOpacity style={s.modalClose} onPress={() => setSelectedTicket(null)}>
                <Ionicons name='close' size={20} color='#fff' />
              </TouchableOpacity>
            </View>
          </View>
        </TouchableWithoutFeedback>
      </Modal>
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  header: { alignItems: 'center', backgroundColor: colors.card, paddingTop: 50, paddingBottom: 16 },
  headerTitle: { fontSize: 22, fontWeight: '800', color: colors.text, marginTop: 8 },
  headerSubtitle: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  tabs: { flexDirection: 'row', paddingHorizontal: 16, paddingVertical: 8, gap: 8, backgroundColor: colors.card, borderTopStartRadius: 12, borderTopEndRadius: 12 },
  tab: { flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: 10, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border },
  tabActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  tabText: { fontSize: 11, color: colors.textSecondary, marginTop: 4 },
  tabTextActive: { fontSize: 11, color: '#fff', fontWeight: '700' },
  loader: { flex: 1, justifyContent: 'center' },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  emptyText: { color: colors.textSecondary, fontSize: 14, marginTop: 8 },
  createBtn: { flexDirection: 'row', gap: 6, backgroundColor: colors.primary, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 12, alignItems: 'center' },
  createBtnText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  listContent: { padding: 12 },
  card: { flexDirection: 'row', gap: 12, backgroundColor: colors.card, borderRadius: 14, padding: 14, marginBottom: 10, borderWidth: 1, borderColor: colors.border, alignItems: 'stretch' },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  cardAvatar: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.primaryLight, justifyContent: 'center', alignItems: 'center' },
  cardTitle: { fontSize: 14, fontWeight: '700', color: colors.text, marginTop: 4 },
  cardSub: { fontSize: 11, color: colors.textSecondary, marginTop: 2 },
  cardTime: { fontSize: 10 },
  statusBadge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, fontSize: 10, fontWeight: '700' },
  searchBar: { flexDirection: 'row', gap: 8, backgroundColor: colors.card, padding: 12, borderTopStartRadius: 12, borderTopEndRadius: 12, marginTop: 8 },
  searchInput: { flex: 1, backgroundColor: colors.background, borderWidth: 1, borderColor: colors.border, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, color: colors.text },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
  modalCard: { backgroundColor: colors.card, borderTopLeftRadius: 16, borderTopRightRadius: 16, padding: 18, maxHeight: '80%' },
  modalTitle: { fontSize: 18, fontWeight: '800', color: colors.text, marginBottom: 12 },
  modalInput: { borderWidth: 1, borderColor: colors.border, borderRadius: 10, padding: 12, fontSize: 14, color: colors.text, backgroundColor: colors.background, marginBottom: 12 },
  modalSelectRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  modalLabel: { fontSize: 12, color: colors.textSecondary, width: 70 },
  modalSelect: { flex: 1, backgroundColor: colors.background, borderWidth: 1, borderColor: colors.border, borderRadius: 8, paddingHorizontal: 10, fontSize: 13, color: colors.text },
  modalSelectWide: { flex: 2 },
  modalFooter: { flexDirection: 'row', gap: 10, marginTop: 8 },
  modalCancel: { flex: 1, paddingVertical: 10, borderRadius: 10, borderWidth: 1, borderColor: colors.border, alignItems: 'center' },
  modalCancelText: { color: colors.textSecondary, fontWeight: '600' },
  modalSubmit: { flex: 1, backgroundColor: colors.primary, paddingVertical: 10, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  modalSubmitText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  disabled: { opacity: 0.4 },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  modalMeta: { fontSize: 11, color: colors.textSecondary, marginBottom: 8 },
  modalNote: { fontSize: 12, color: colors.text, lineHeight: 18, marginBottom: 12 },
  commentSection: { marginVertical: 8 },
  commentLabel: { fontSize: 12, fontWeight: '700', color: colors.textSecondary, marginBottom: 8, marginTop: 8 },
  commentEmpty: { fontSize: 12, color: colors.textSecondary, textAlign: 'center' },
  commentRow: { flexDirection: 'row', gap: 8, marginBottom: 8 },
  commentAvatar: { width: 24, height: 24, borderRadius: 12, backgroundColor: colors.primaryLight, justifyContent: 'center', alignItems: 'center' },
  commentAvatarText: { fontWeight: '800', color: colors.primary, fontSize: 10 },
  commentBody: { flex: 1, backgroundColor: colors.background, borderRadius: 10, padding: 8, borderWidth: 1, borderColor: colors.border },
  commentAuthor: { fontSize: 10, fontWeight: '700', color: colors.textSecondary },
  commentText: { fontSize: 11, color: colors.text, lineHeight: 15 },
  commentTime: { fontSize: 8 },
  commentInputRow: { flexDirection: 'row', gap: 8, marginTop: 8 },
  commentInput: { flex: 1, backgroundColor: colors.background, borderWidth: 1, borderColor: colors.border, borderRadius: 10, padding: 8, fontSize: 12, color: colors.text },
  commentBtn: { backgroundColor: colors.primary, borderRadius: 10, padding: 8, justifyContent: 'center' },
  modalClose: { position: 'absolute', top: 12, right: 12, backgroundColor: colors.card, borderRadius: 20, padding: 6 },
  modalEmpty: { color: colors.textSecondary, fontSize: 13, textAlign: 'center' },
});

