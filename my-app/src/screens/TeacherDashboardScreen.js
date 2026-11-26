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
import { getTeacherDashboard } from '../services/management';
import common from '../styles/common';

export default function TeacherDashboardScreen({
  user,
  onGenerateQr,
  onScanQr,
  onProfile,
  onLogout,
}) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      setData(await getTeacherDashboard());
    } catch (error) {
      console.warn('Gagal memuat dashboard Guru:', error);
      Alert.alert('Dashboard tidak dapat dimuat', error.message || 'Periksa koneksi internet.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => load(), 0);
    return () => clearTimeout(timer);
  }, [load]);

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
          <Text style={styles.eyebrow}>Dashboard Guru</Text>
          <Text style={styles.title}>{user?.name || 'Guru'}</Text>
          <Text style={styles.school}>{data?.school || user?.school || 'Sekolah belum diatur'}</Text>
        </View>
        <TouchableOpacity onPress={onLogout} accessibilityLabel="Keluar">
          <Ionicons name="log-out-outline" size={24} color={COLORS.secondary} />
        </TouchableOpacity>
      </View>

      <View style={styles.actionRow}>
        <TouchableOpacity style={styles.action} onPress={onGenerateQr}>
          <Ionicons name="qr-code-outline" size={20} color={COLORS.ink} />
          <Text style={styles.actionText}>Buat QR LKPD</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.action} onPress={onScanQr}>
          <Ionicons name="scan-outline" size={20} color={COLORS.ink} />
          <Text style={styles.actionText}>Pindai QR</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.action} onPress={onProfile}>
          <Ionicons name="person-outline" size={20} color={COLORS.ink} />
          <Text style={styles.actionText}>Profil</Text>
        </TouchableOpacity>
      </View>

      <Text style={styles.sectionTitle}>Progres siswa · {data?.students?.length || 0}</Text>
      {loading && !data ? (
        <ActivityIndicator size="large" color={COLORS.primary} />
      ) : data?.students?.length ? data.students.map((student) => (
        <View key={student.uid} style={styles.studentCard}>
          <Text style={styles.studentName}>{student.name}</Text>
          <Text style={styles.studentMeta}>
            {[student.grade, `${student.completedLessons} materi`, `${student.quizCount} kuis`,
              `${student.points} poin`, `${student.currentStreak} hari streak`]
              .filter(Boolean).join(' · ')}
          </Text>
          <Text style={styles.subheading}>Aktivitas terakhir</Text>
          {student.recentActivities.length ? student.recentActivities.map((activity, index) => (
            <Text key={`${student.uid}-activity-${index}`} style={styles.detail}>
              • {activity.title}{activity.subtitle ? ` — ${activity.subtitle}` : ''}
            </Text>
          )) : <Text style={styles.detail}>Belum ada aktivitas tercatat.</Text>}
          {student.lkpdSubmissions.length ? (
            <>
              <Text style={styles.subheading}>Jawaban LKPD</Text>
              {student.lkpdSubmissions.map((submission) => (
                <View key={submission.id} style={styles.submission}>
                  <Text style={styles.detail}>{submission.title}</Text>
                  {Object.entries(submission.answers || {}).map(([key, answer]) => (
                    <Text key={key} style={styles.answer}>{key}: {answer}</Text>
                  ))}
                </View>
              ))}
            </>
          ) : null}
        </View>
      )) : (
        <Text style={styles.empty}>
          Belum ada siswa dengan data sekolah dan kelas lengkap pada sekolah {data?.school || user?.school || 'ini'}.
        </Text>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 22, paddingBottom: 36 },
  header: { flexDirection: 'row', alignItems: 'center', marginBottom: 18 },
  eyebrow: { fontFamily: FONTS.sansMedium, color: COLORS.blue, fontSize: 13 },
  title: { fontFamily: FONTS.serif, color: COLORS.ink, fontSize: 30 },
  school: { fontFamily: FONTS.sans, color: COLORS.text, fontSize: 13 },
  actionRow: { flexDirection: 'row', gap: 8, marginBottom: 26 },
  action: {
    flex: 1,
    minHeight: 66,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.ink,
    backgroundColor: COLORS.sky,
  },
  actionText: { fontFamily: FONTS.sansMedium, color: COLORS.ink, fontSize: 11 },
  sectionTitle: {
    fontFamily: FONTS.sansSemi,
    color: COLORS.ink,
    fontSize: 19,
    marginBottom: 12,
  },
  studentCard: {
    padding: 14,
    marginBottom: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.addAmber,
    backgroundColor: COLORS.white,
  },
  studentName: { fontFamily: FONTS.sansSemi, color: COLORS.ink, fontSize: 16 },
  studentMeta: {
    fontFamily: FONTS.sans,
    color: COLORS.text,
    fontSize: 11,
    lineHeight: 17,
    marginTop: 4,
  },
  subheading: {
    fontFamily: FONTS.sansMedium,
    color: COLORS.ink,
    fontSize: 12,
    marginTop: 12,
    marginBottom: 4,
  },
  detail: { fontFamily: FONTS.sans, color: COLORS.text, fontSize: 11, lineHeight: 17 },
  answer: { fontFamily: FONTS.sans, color: COLORS.text, fontSize: 11, lineHeight: 16, marginLeft: 8 },
  submission: { paddingVertical: 6 },
  empty: { ...common.emptyDesc, textAlign: 'center', marginTop: 20 },
});
