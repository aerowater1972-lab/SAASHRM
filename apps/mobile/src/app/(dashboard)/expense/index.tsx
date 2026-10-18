'use client';

import { useEffect, useCallback, useMemo, useState } from 'react';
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
  type ViewStyle,
  type TextStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { expenseApi } from '@/lib/api';
import styles, { primary, textSecondary, colors } from './ExpenseScreen.style';
import { ExpenseClaim, ExpenseClaimStatus, ExpenseItem } from '@/types/api';

const STATUS_LABELS: Record<string, string> = {
  DRAFT: 'Draft',
  PENDING: 'Menunggu Persetujuan',
  APPROVED: 'Disetujui',
  REJECTED: 'Ditolak',
  PAID: 'Dibayar',
  CANCELLED: 'Dibatalkan',
};

const categoryLabel = (category: string) => {
  const map: Record<string, string> = {
    TRAVEL: 'Perjalanan',
    MEAL: 'Makanan',
    ACCOMMODATION: 'Akomodasi',
    OFFICE_SUPPLIES: 'Alat Tulis',
    EQUIPMENT: 'Peralatan',
    OTHER: 'Lainnya',
  };
  return map[category] || category;
};

export default function ExpenseScreen() {
  const [refreshing, setRefreshing] = useState(false);
  const [claims, setClaims] = useState<ExpenseClaim[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [creating, setCreating] = useState(false);

  // Create form state
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [items, setItems] = useState<ExpenseItem[]>([]);
  const [newCategory, setNewCategory] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [newAmount, setNewAmount] = useState('');
  const [newReceiptUrl, setNewReceiptUrl] = useState('');

  const loadData = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await expenseApi.getExpenseClaims();
      setClaims(res || []);
    } catch (error: any) {
      Alert.alert('Gagal', error.message || 'Gagal memuat klaim');
    } finally {
      setIsLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const totalAmount = useMemo(() => {
    return items.reduce((sum, item) => sum + item.amount, 0);
  }, [items]);

  const resetCreateForm = () => {
    setTitle('');
    setDescription('');
    setItems([]);
    setNewCategory('');
    setNewDescription('');
    setNewAmount('');
    setNewReceiptUrl('');
  };

  const addItem = () => {
    if (!newCategory.trim() || !newAmount.trim()) {
      Alert.alert('Error', 'Kategori dan jumlah harus diisi');
      return;
    }
    const amount = Number(newAmount);
    if (!isFinite(amount) || amount <= 0) {
      Alert.alert('Error', 'Jumlah harus berupa angka positif');
      return;
    }
    setItems([...items, {
      id: `item_${Date.now()}`,
      claimId: '',
      category: newCategory.trim(),
      description: newDescription.trim() || null,
      amount,
      date: undefined,
      receiptUrl: newReceiptUrl.trim() || null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }]);
    setNewCategory('');
    setNewDescription('');
    setNewAmount('');
    setNewReceiptUrl('');
  };

  const removeItem = (index: number) => {
    setItems(items.filter((_, i) => i !== index));
  };

  const handleCreateClaim = async () => {
    if (!title.trim()) {
      Alert.alert('Error', 'Judul klaim harus diisi');
      return;
    }
    if (items.length === 0) {
      Alert.alert('Error', 'Minimal satu item klaim harus ditambahkan');
      return;
    }

    setCreating(true);
    try {
      await expenseApi.createExpenseClaim({
        title: title.trim(),
        description: description.trim() || undefined,
        items: items.map((item) => ({
          category: item.category,
          description: item.description || undefined,
          amount: item.amount,
          receiptUrl: item.receiptUrl || undefined,
        })),
      });
      Alert.alert('Berhasil', 'Klaim berhasil dibuat');
      setShowCreateModal(false);
      resetCreateForm();
      loadData();
    } catch (error: any) {
      Alert.alert('Gagal', error.message || 'Gagal membuat klaim');
    } finally {
      setCreating(false);
    }
  };

  const handleSubmitClaim = async (id: string) => {
    try {
      await expenseApi.submitExpenseClaim(id);
      Alert.alert('Berhasil', 'Klaim berhasil disubmit');
      loadData();
    } catch (error: any) {
      Alert.alert('Gagal', error.message || 'Gagal submit klaim');
    }
  };

  const formatDate = (dateString: string | undefined) => {
    if (!dateString) return '-';
    return new Date(dateString).toLocaleDateString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  };

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      minimumFractionDigits: 0,
    }).format(amount);
  };

  const getStatusStyle = (status: ExpenseClaimStatus): [ViewStyle, ViewStyle, TextStyle] => {
    switch (status) {
      case 'APPROVED':
        return [styles.statusBadge, styles.statusApproved, styles.statusApprovedText];
      case 'REJECTED':
        return [styles.statusBadge, styles.statusRejected, styles.statusRejectedText];
      case 'PAID':
        return [styles.statusBadge, styles.statusPaid, styles.statusPaidText];
      case 'PENDING':
        return [styles.statusBadge, styles.statusPending, styles.statusPendingText];
      case 'DRAFT':
        return [styles.statusBadge, styles.statusDraft, styles.statusDraftText];
      default:
        return [styles.statusBadge, styles.statusDraft, styles.statusDraftText];
    }
  };

  const handleClaimPress = (claim: ExpenseClaim) => {
    // Placeholder: detail screen not yet implemented
  };

  const renderClaimsList = () => (
    <>
      <Text style={styles.sectionTitle}>Klaim Saya</Text>
      {claims.map((claim) => (
        <TouchableOpacity
          key={claim.id}
          style={styles.claimCard}
          onPress={() => handleClaimPress(claim)}
        >
          <View style={styles.claimHeader}>
            <Text style={styles.claimTitle}>{claim.title}</Text>
            <View style={getStatusStyle(claim.status)[0]}>
              <Text style={getStatusStyle(claim.status)[2]}>
                {STATUS_LABELS[claim.status] || claim.status}
              </Text>
            </View>
          </View>
          <View style={styles.claimMeta}>
            <View style={styles.claimMetaItem}>
              <Ionicons name="calendar-outline" size={14} color={textSecondary} />
              <Text style={styles.claimMetaText}>{formatDate(claim.createdAt)}</Text>
            </View>
            <View style={styles.claimMetaItem}>
              <Ionicons name="person-outline" size={14} color={textSecondary} />
              <Text style={styles.claimMetaText}>
                {claim.employee?.employeeNumber || '-' }
              </Text>
            </View>
          </View>
          <View style={styles.claimItems}>
            {(claim.items || []).map((item, idx) => (
              <View key={item.id || idx} style={styles.claimItemRow}>
                <Text style={styles.claimItemText}>
                  {categoryLabel(item.category)}
                  {item.description ? ` — ${item.description}` : ''}
                </Text>
                <Text style={styles.claimItemAmount}>{formatCurrency(item.amount)}</Text>
              </View>
            ))}
          </View>
          <View style={styles.claimHeader}>
            <Text style={{ fontSize: 14, fontWeight: '700', color: colors.primary }}>
              Total: {formatCurrency(claim.totalAmount)}
            </Text>
            {claim.status === 'DRAFT' && (
              <TouchableOpacity
                style={{
                  paddingHorizontal: 12,
                  paddingVertical: 6,
                  backgroundColor: colors.primaryLight,
                  borderRadius: 8,
                }}
                onPress={(e) => {
                  e.stopPropagation();
                  handleSubmitClaim(claim.id);
                }}
              >
                <Text style={{ fontSize: 12, fontWeight: '700', color: colors.primary }}>
                  Submit
                </Text>
              </TouchableOpacity>
            )}
          </View>
        </TouchableOpacity>
      ))}
    </>
  );

  return (
    <ScrollView
      style={styles.container}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={loadData} colors={[primary]} />
      }
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.headerBar}>
        <Text style={styles.headerTitle}>Klaim Biaya</Text>
      </View>

      {isLoading ? (
        <View style={styles.emptyContainer}>
          <ActivityIndicator size="large" color={primary} />
        </View>
      ) : claims.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Ionicons name="document-text-outline" size={48} color={textSecondary} />
          <Text style={styles.emptyText}>Belum ada klaim biaya</Text>
        </View>
      ) : (
        renderClaimsList()
      )}

      <TouchableOpacity style={styles.fab} onPress={() => setShowCreateModal(true)}>
        <Text style={styles.fabText}>+</Text>
      </TouchableOpacity>

      {/* Create Claim Modal */}
      <Modal visible={showCreateModal} animationType="slide" transparent={true}>
        <View style={styles.modalOverlay} />
        <View style={styles.modalContent}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Buat Klaim Baru</Text>
            <TouchableOpacity onPress={() => setShowCreateModal(false)}>
              <Ionicons name="close" size={24} color={textSecondary} />
            </TouchableOpacity>
          </View>
          <ScrollView style={styles.modalBody} showsVerticalScrollIndicator={false}>
            <View style={styles.formGroup}>
              <Text style={styles.formLabel}>Judul Klaim *</Text>
              <TextInput
                style={styles.input}
                placeholder="Mis: Transportasi ke meeting client"
                value={title}
                onChangeText={setTitle}
              />
            </View>
            <View style={styles.formGroup}>
              <Text style={styles.formLabel}>Deskripsi</Text>
              <TextInput
                style={styles.input}
                placeholder="Keterangan tambahan..."
                value={description}
                onChangeText={setDescription}
                multiline
                numberOfLines={3}
              />
            </View>
            <View style={styles.itemsSection}>
              <View style={styles.itemsSectionHeader}>
                <Text style={styles.itemsSectionTitle}>Item Biaya</Text>
              </View>
              <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
                <View style={{ flex: 1 }}>
                  <TextInput
                    style={styles.input}
                    placeholder="Kategori (mis. Transport)"
                    value={newCategory}
                    onChangeText={setNewCategory}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <TextInput
                    style={styles.input}
                    placeholder="Jumlah"
                    value={newAmount}
                    onChangeText={setNewAmount}
                    keyboardType="numeric"
                  />
                </View>
                <TouchableOpacity
                  style={{
                    paddingVertical: 12,
                    backgroundColor: colors.primary,
                    borderRadius: 10,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                  onPress={addItem}
                  disabled={creating}
                >
                  <Ionicons name="add" size={20} color="#fff" />
                </TouchableOpacity>
              </View>
              <View style={styles.formGroup}>
                <TextInput
                  style={styles.input}
                  placeholder="Keterangan item (opsional)"
                  value={newDescription}
                  onChangeText={setNewDescription}
                />
              </View>
              <View style={styles.formGroup}>
                <TextInput
                  style={styles.input}
                  placeholder="URL bukti/struk (opsional, mis. https://...)"
                  value={newReceiptUrl}
                  onChangeText={setNewReceiptUrl}
                  autoCapitalize="none"
                  testID="expense-receipt-input"
                />
              </View>
              {items.length > 0 && (
                <>
                  <View style={styles.itemsSectionHeader}>
                    <Text style={styles.itemsSectionTitle}>Item yang ditambahkan</Text>
                  </View>
                  {items.map((item, idx) => (
                    <View key={item.id} style={styles.itemCard}>
                      <View style={styles.itemRow}>
                        <Text style={styles.claimItemText}>
                          {categoryLabel(item.category)}
                          {item.description ? ` — ${item.description}` : ''}
                        </Text>
                        <Text style={styles.itemAmount}>{formatCurrency(item.amount)}</Text>
                      </View>
                      <TouchableOpacity
                        style={styles.removeItemButton}
                        onPress={() => removeItem(idx)}
                      >
                        <Ionicons name="trash-outline" size={16} color={colors.danger} />
                      </TouchableOpacity>
                    </View>
                  ))}
                  <View style={styles.totalRow}>
                    <Text style={styles.totalLabel}>Total:</Text>
                    <Text style={styles.totalAmount}>{formatCurrency(totalAmount)}</Text>
                  </View>
                </>
              )}
            </View>
          </ScrollView>
          <View style={styles.modalFooter}>
            <TouchableOpacity
              style={styles.modalButtonCancel}
              onPress={() => setShowCreateModal(false)}
              disabled={creating}
            >
              <Text style={styles.modalButtonCancelText}>Batal</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.modalButtonConfirm, creating && styles.modalButtonLoading]}
              onPress={handleCreateClaim}
              disabled={creating}
            >
              {creating ? (
                <ActivityIndicator color="#fff" size="small" />
              ) : (
                <Text style={styles.modalButtonConfirmText}>Buat Klaim</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}