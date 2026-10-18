"use client";

import { useEffect, useState, useCallback } from "react";
import {
  View, Text, ScrollView, RefreshControl, ActivityIndicator, TouchableOpacity,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Link } from "expo-router";
import styles from "./LoanScreen.style";
import { colors } from "@/lib/theme";
import { Loan, LoanInstallment } from "@/types/api";
import { loanApi } from "@/lib/api";

export default function LoanScreen() {
  const [loans, setLoans] = useState<Loan[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadLoans = useCallback(async () => {
    setLoading(true);
    try {
      const data = await loanApi.getMyLoans();
      setLoans(data);
    } catch {
      setLoans([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadLoans();
  }, [loadLoans]);

  const paidCount = (loan: Loan) =>
    (loan.installments ?? []).filter((i) => i.status === "PAID").length;

  const statusColor = (status: string) => {
    switch (status) {
      case "APPROVED": return colors.success;
      case "PENDING": return colors.warning;
      case "REJECTED": return colors.danger;
      case "CANCELLED": return colors.textSecondary;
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
        <RefreshControl refreshing={refreshing} onRefresh={loadLoans} />
      }
    >
      <View style={styles.header}>
        <Ionicons name="cash-outline" size={32} color={colors.primary} />
        <Text style={styles.title}>Pinjaman Saya</Text>
        <Text style={styles.subtitle}>Kelola pinjaman dan angsuran</Text>
      </View>

      {loans.length === 0 ? (
        <View style={styles.emptyState}>
          <Ionicons name="card-outline" size={48} color={colors.textSecondary} />
          <Text style={styles.emptyText}>Belum ada pinjaman aktif</Text>
        </View>
      ) : (
        loans.map((loan) => {
          const total = loan.installmentCount || (loan.installments ?? []).length;
          const paid = paidCount(loan);
          return (
            <Link href={`/loan/detail/${loan.id}`}>
              <TouchableOpacity key={loan.id} style={styles.card}>
                <View style={styles.cardHeader}>
                  <View style={styles.loanInfo}>
                    <Text style={styles.loanType}>
                      {loan.purpose || "Pinjaman"}
                    </Text>
                    <Text style={[styles.loanStatus, { color: statusColor(loan.status) }]}>
                      {loan.status}
                    </Text>
                  </View>
                  <Text style={styles.loanAmount}>
                    Rp {loan.amount.toLocaleString("id-ID")}
                  </Text>
                </View>
                <View style={styles.cardBody}>
                  <View style={styles.infoRow}>
                    <Text style={styles.infoLabel}>Pokok</Text>
                    <Text style={styles.infoValue}>
                      Rp {loan.amount.toLocaleString("id-ID")}
                    </Text>
                  </View>
                  <View style={styles.infoRow}>
                    <Text style={styles.infoLabel}>Sisa</Text>
                    <Text style={styles.infoValue}>
                      Rp {loan.remainingBalance.toLocaleString("id-ID")}
                    </Text>
                  </View>
                  <View style={styles.infoRow}>
                    <Text style={styles.infoLabel}>Angsuran</Text>
                    <Text style={styles.infoValue}>{paid} / {total}</Text>
                  </View>
                  {loan.startDeductionFrom && (
                    <View style={styles.infoRow}>
                      <Text style={styles.infoLabel}>Mulai potongan</Text>
                      <Text style={styles.infoValue}>{loan.startDeductionFrom}</Text>
                    </View>
                  )}
                  {loan.notes && (
                    <View style={styles.infoRow}>
                      <Text style={styles.infoLabel}>Catatan</Text>
                      <Text style={styles.infoValue}>{loan.notes}</Text>
                    </View>
                  )}
                </View>
                <View style={styles.installmentsHeader}>
                  <Text style={styles.sectionTitle}>Angsuran</Text>
                </View>
                {(loan.installments ?? []).slice(0, 3).map((inst: LoanInstallment) => (
                  <View key={inst.id} style={styles.installmentRow}>
                    <Text style={styles.installmentPeriod}>{inst.periodName}</Text>
                    <Text style={styles.installmentAmount}>
                      Rp {inst.amount.toLocaleString("id-ID")}
                    </Text>
                    <Text style={[styles.installmentStatus, { color: statusColor(inst.status) }]}>
                      {inst.status}
                    </Text>
                  </View>
                ))}
                {(loan.installments ?? []).length > 3 && (
                  <View style={styles.moreInstallments}>
                    <Text style={styles.moreText}>
                      +{(loan.installments ?? []).length - 3} angsuran lainnya
                    </Text>
                  </View>
                )}
                <View style={styles.detailHint}>
                  <Ionicons name="chevron-forward-outline" size={16} color={colors.textSecondary} />
                  <Text style={styles.detailText}>Lihat detail & jadwal penuh</Text>
                </View>
              </TouchableOpacity>
            </Link>
          );
        })
      )}
    </ScrollView>
  );
}