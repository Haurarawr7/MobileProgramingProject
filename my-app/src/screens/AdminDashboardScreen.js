import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS } from '../constants/colors';
import { FONTS } from '../constants/fonts';
import {
  getAdminOverview,
  listAdminUsers,
  listTeacherApplications,
  reviewTeacherApplication,
} from '../services/management';
import common from '../styles/common';

export default function AdminDashboardScreen({ user, onLogout }) {
  const [overview, setOverview] = useState(null);
  const [users, setUsers] = useState([]);
  const [applications, setApplications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingMoreUsers, setLoadingMoreUsers] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [nextPageToken, setNextPageToken] = useState(null);

  const load = useCallback(async () => {
    try {
      const [nextOverview, userPage, nextApplications] = await Promise.all([
        getAdminOverview(),
        listAdminUsers(),
        listTeacherApplications(),
      ]);
      setOverview(nextOverview);
      setUsers(userPage.users || []);
      setNextPageToken(userPage.nextPageToken || null);
      setApplications(nextApplications);
    } catch (error) {
      console.warn('Gagal memuat dashboard Admin:', error);
      Alert.alert('Dashboard tidak dapat dimuat', error.message || 'Periksa koneksi internet.');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadMoreUsers = async () => {
    if (!nextPageToken || loadingMoreUsers) return;
    setLoadingMoreUsers(true);
    try {
      const userPage = await listAdminUsers(nextPageToken);
      setUsers((current) => [...current, ...(userPage.users || [])]);
      setNextPageToken(userPage.nextPageToken || null);
    } catch (error) {
      console.warn('Gagal memuat halaman akun berikutnya:', error);
      Alert.alert('Akun tidak dapat dimuat', error.message || 'Coba lagi.');
    } finally {
      setLoadingMoreUsers(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => load(), 0);
    return () => clearTimeout(timer);
  }, [load]);

  const review = async (application, decision) => {
    setBusyId(application.id);
    try {
      await reviewTeacherApplication(application.id, decision);
      await load();
    } catch (error) {
      console.warn('Gagal meninjau pengajuan Guru:', error);
      Alert.alert('Pengajuan gagal diproses', error.message || 'Coba lagi.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl refreshing={loading} onRefresh={() => {
          setLoading(true);
          load();
        }} />
      }
    >
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={styles.eyebrow}>Dashboard Admin</Text>
          <Text style={styles.title}>{user?.name || 'Admin'}</Text>
          <Text style={styles.subtitle}>{user?.email}</Text>
        </View>
        <TouchableOpacity onPress={onLogout} accessibilityLabel="Keluar">
          <Ionicons name="log-out-outline" size={24} color={COLORS.secondary} />
        </TouchableOpacity>
      </View>

      <Text style={styles.sectionTitle}>Ringkasan platform</Text>
      <View style={styles.metrics}>
        {[
          ['Akun', overview?.users],
          ['Siswa', overview?.students],
          ['Guru', overview?.teachers],
          ['Aktivitas', overview?.learningActivities],
        ].map(([label, value]) => (
          <View key={label} style={styles.metric}>
            <Text style={styles.metricValue}>{value ?? '—'}</Text>
            <Text style={styles.metricLabel}>{label}</Text>
          </View>
        ))}
      </View>

      <Text style={styles.sectionTitle}>
        Pengajuan Guru · {overview?.pendingApplications ?? applications.length}
      </Text>
      {applications.length ? applications.map((application) => (
        <View key={application.id} style={styles.card}>
          <Text style={styles.accountName}>{application.name}</Text>
          <Text style={styles.detail}>{application.email}</Text>
          <Text style={styles.detail}>
            {[application.school, application.grade].filter(Boolean).join(' · ')}
          </Text>
          <View style={styles.buttonRow}>
            <TouchableOpacity
              style={[styles.button, styles.approveButton]}
              disabled={busyId === application.id}
              onPress={() => review(application, 'approve')}
            >
              <Text style={styles.buttonText}>Setujui Guru</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.button, styles.rejectButton]}
              disabled={busyId === application.id}
              onPress={() => review(application, 'reject')}
            >
              <Text style={styles.buttonText}>Tolak</Text>
            </TouchableOpacity>
          </View>
        </View>
      )) : (
        <Text style={styles.empty}>Tidak ada pengajuan Guru yang menunggu.</Text>
      )}

      <Text style={styles.sectionTitle}>
        Pengelolaan akun · {users.length}{overview?.users ? ` dari ${overview.users}` : ''}
      </Text>
      <Text style={styles.detail}>
        Mode tanpa Blaze hanya menampilkan akun yang memiliki profil aplikasi. Menonaktifkan akun Firebase Authentication memerlukan Cloud Functions.
      </Text>
      {loading && !users.length ? <ActivityIndicator color={COLORS.primary} /> : null}
      {users.map((account) => (
        <View key={account.uid} style={styles.userRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.accountName}>{account.name}</Text>
            <Text style={styles.detail}>{account.email || account.uid}</Text>
            <Text style={styles.detail}>
              {[account.role, account.school, account.grade].filter(Boolean).join(' · ')}
            </Text>
          </View>
        </View>
      ))}
      {nextPageToken ? (
        <TouchableOpacity
          style={[styles.button, styles.approveButton, styles.loadMoreButton]}
          disabled={loadingMoreUsers}
          onPress={loadMoreUsers}
        >
          {loadingMoreUsers ? (
            <ActivityIndicator color={COLORS.ink} />
          ) : (
            <Text style={styles.buttonText}>Muat akun berikutnya</Text>
          )}
        </TouchableOpacity>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 22, paddingBottom: 36 },
  header: { flexDirection: 'row', alignItems: 'center', marginBottom: 22 },
  eyebrow: { fontFamily: FONTS.sansMedium, color: COLORS.blue, fontSize: 13 },
  title: { fontFamily: FONTS.serif, color: COLORS.ink, fontSize: 30 },
  subtitle: { fontFamily: FONTS.sans, color: COLORS.text, fontSize: 12 },
  sectionTitle: {
    fontFamily: FONTS.sansSemi,
    color: COLORS.ink,
    fontSize: 18,
    marginTop: 12,
    marginBottom: 10,
  },
  metrics: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  metric: {
    width: '48%',
    minHeight: 76,
    justifyContent: 'center',
    padding: 12,
    borderRadius: 10,
    backgroundColor: COLORS.sky,
  },
  metricValue: { fontFamily: FONTS.sansSemi, color: COLORS.ink, fontSize: 20 },
  metricLabel: { fontFamily: FONTS.sans, color: COLORS.text, fontSize: 11 },
  card: {
    padding: 14,
    marginBottom: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.addAmber,
    backgroundColor: COLORS.white,
  },
  accountName: { fontFamily: FONTS.sansSemi, color: COLORS.ink, fontSize: 14 },
  detail: { fontFamily: FONTS.sans, color: COLORS.text, fontSize: 11, marginTop: 3 },
  buttonRow: { flexDirection: 'row', gap: 8, marginTop: 12 },
  button: {
    minHeight: 38,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
    borderRadius: 8,
  },
  approveButton: { backgroundColor: COLORS.mint },
  rejectButton: { backgroundColor: COLORS.pink },
  buttonText: { fontFamily: FONTS.sansMedium, color: COLORS.ink, fontSize: 10 },
  loadMoreButton: { marginTop: 16 },
  empty: { ...common.emptyDesc, marginBottom: 14 },
  userRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.sky,
  },
});
