"use client";

import { useEffect, useState, useCallback } from "react";
import {
  View, Text, ScrollView, RefreshControl, ActivityIndicator, TouchableOpacity,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Link, useRouter } from "expo-router";
import styles from "./LoanDetailScreen.style";
import { colors } from "@/lib/theme";
import { Loan, LoanInstallment } from "@/types/api";
import { loanApi } from "@/lib/api";

export default function LoanDetailScreen() {
  const router = useRouter() as any;
  const { id } = (router.getCurrentRouteParams?.() as { id?: string } ?? {});
  const [loan, setLoan] = useState<Loan | null>(null);
  const [installments, setInstallments] = useState<LoanInstallment[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [loans, insts] = await Promise.all([
        loanApi.getMyLoans(),
        id ? loanApi.getLoanInstallments(id) : [],
      ]);
      setLoan(loans.find((l) => l.id === id) ?? null);
      setInstallments(insts ?? []);
    } catch {
      setLoan(null);
      setInstallments([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const paidCount = installments.filter((i) => i.status === "PAID").length;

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

  if (!loan) {
    return (
      <ScrollView style={styles.container}>
        <View style={styles.header}>
          <Link href="/loan">
            <TouchableOpacity style={styles.backButton}>
              <Ionicons name="chevron-back-outline" size={20} color={colors.primary} />
            </TouchableOpacity>
          </Link>
          <Text style={styles.title}>Detail Pinjaman</Text>
        </View>
        <View style={styles.emptyState}>
          <Ionicons name="alert-circle-outline" size={48} color={colors.textSecondary} />
          <Text style={styles.emptyText}>Data pinjaman tidak ditemukan</Text>
        </View>
      </ScrollView>
    );
  }

  return (
    <ScrollView
      style={styles.container}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={load} />
      }
    >
      <View style={styles.header}>
        <Link href="/loan">
          <TouchableOpacity style={styles.backButton}>
            <Ionicons name="chevron-back-outline" size={20} color={colors.primary} />
          </TouchableOpacity>
        </Link>
        <Text style={styles.title}>Detail Pinjaman</Text>
      </View>

      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <Text style={styles.loanType}>{loan.purpose || "Pinjaman"}</Text>
          <Text style={[styles.loanStatus, { color: statusColor(loan.status) }]}>
            {loan.status}
          </Text>
        </View>
        <Text style={styles.loanAmount}>
          Rp {loan.amount.toLocaleString("id-ID")}
        </Text>
        <View style={styles.cardBody}>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Sisa pokok</Text>
            <Text style={styles.infoValue}>
              Rp {loan.remainingBalance.toLocaleString("id-ID")}
            </Text>
          </View>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Jumlah angsuran</Text>
            <Text style={styles.infoValue}>
              {loan.installmentCount}
            </Text>
          </View>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Terbayar</Text>
            <Text style={styles.infoValue}>
              {paidCount} / {loan.installmentCount}
            </Text>
          </View>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Jumlah per angsuran</Text>
            <Text style={styles.infoValue}>
              Rp {loan.installmentAmount.toLocaleString("id-ID")}
            </Text>
          </View>
          {loan.startDeductionFrom && (
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Mulai potongan</Text>
              <Text style={styles.infoValue}>{loan.startDeductionFrom}</Text>
            </View>
          )}
          {loan.purpose && (
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Tujuan</Text>
              <Text style={styles.infoValue}>{loan.purpose}</Text>
            </View>
          )}
          {loan.notes && (
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Catatan</Text>
              <Text style={styles.infoValue}>{loan.notes}</Text>
            </View>
          )}
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Diajuan pada</Text>
            <Text style={styles.infoValue}>
              {new Date(loan.createdAt).toLocaleDateString("id-ID")}
            </Text>
          </View>
        </View>
      </View>

      <View style={styles.sectionTitle}>Jadwal angsuran</View>
      {(installments.length === 0 ? (
        <View style={styles.emptyState}>
          <Ionicons name="calendar-outline" size={32} color={colors.textSecondary} />
          <Text style={styles.emptyText}>Belum ada jadwal angsuran</Text>
        </View>
      ) : (
        installments.map((inst) => {
          const pillStyle = { ...styles.installmentStatus, color: statusColor(inst.status) };
          return (
            <View key={inst.id} style={styles.installmentRow}>
              <View style={styles.installmentPeriod}>
                <Text style={styles.installmentPeriodText}>{inst.periodName}</Text>
                {inst.paidAt && (
                  <Text style={styles.paidAtText}>
                    Dibayar {new Date(inst.paidAt).toLocaleDateString("id-ID")}
                  </Text>
                )}
              </View>
              <Text style={styles.installmentAmount}>
                Rp {inst.amount.toLocaleString("id-ID")}
              </Text>
              <Text style={pillStyle}>{inst.status}</Text>
            </View>
          );
        })
      ))}
    </ScrollView>
  );
}
