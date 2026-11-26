import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  View,
  Text,
  TextInput,
  ScrollView,
  TouchableOpacity,
  Switch,
  StyleSheet,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS } from '../constants/colors';
import { MENU } from '../constants/data';
import common from '../styles/common';
import SummaryCard from '../components/SummaryCard';
import {
  getTeacherApplicationStatus,
  requestTeacherAccess,
} from '../services/management';

const EMPTY_LEARNING_STATS = {
  completedLessons: 0,
  quizCount: 0,
  points: 0,
  summary: [],
};

export default function ProfileScreen({
  onBack,
  onLogout,
  user,
  learningStats = EMPTY_LEARNING_STATS,
  onSaveProfile,
  onOpenInfo,
}) {
  const [notif, setNotif] = useState(true);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [requestingTeacher, setRequestingTeacher] = useState(false);
  const [teacherApplication, setTeacherApplication] = useState(null);
  const [profileDraft, setProfileDraft] = useState(null);
  const name = profileDraft?.name ?? user?.name ?? '';
  const school = profileDraft?.school ?? user?.school ?? '';
  const grade = profileDraft?.grade ?? user?.grade ?? '';
  const displayName = user?.name || 'Siswa';
  const initial = displayName.charAt(0).toUpperCase();

  useEffect(() => {
    let active = true;
    if (!user?.uid || user.role !== 'student') return undefined;
    getTeacherApplicationStatus(user.uid)
      .then((application) => {
        if (active) {
          setTeacherApplication({
            uid: user.uid,
            status: application?.status || null,
          });
        }
      })
      .catch((error) => {
        console.warn('Gagal memeriksa pengajuan Guru:', error);
      });
    return () => {
      active = false;
    };
  }, [user?.role, user?.uid]);
  const teacherApplicationStatus = teacherApplication?.uid === user?.uid
    ? teacherApplication.status
    : null;

  const startEditing = () => {
    setProfileDraft({
      name: user?.name || '',
      school: user?.school || '',
      grade: user?.grade || '',
    });
    setEditing(true);
  };

  const saveProfile = async () => {
    if (!name.trim()) {
      Alert.alert('Nama belum diisi', 'Masukkan nama sebelum menyimpan profil.');
      return;
    }
    if (user?.role === 'student' && !user?.isGuest && !school.trim()) {
      Alert.alert('Sekolah belum diisi', 'Isi nama sekolah agar Guru di sekolahmu dapat menemukan profilmu.');
      return;
    }
    if (user?.role === 'student' && !user?.isGuest && !grade.trim()) {
      Alert.alert('Kelas belum diisi', 'Isi kelas agar Guru dapat mengetahui kelasmu.');
      return;
    }

    setSaving(true);
    try {
      const result = await onSaveProfile?.({ name, school, grade });
      if (!result?.success) {
        Alert.alert('Gagal menyimpan profil', result?.error || 'Silakan coba lagi.');
        return;
      }
      setEditing(false);
      setProfileDraft(null);
    } catch (error) {
      console.warn('Gagal menyimpan profil', error);
      Alert.alert('Gagal menyimpan profil', 'Periksa koneksi internet lalu coba lagi.');
    } finally {
      setSaving(false);
    }
  };

  const profileBadges = [
    learningStats.completedLessons > 0
      ? { id: 'first-lesson', icon: 'book-outline', label: 'Mulai belajar' }
      : null,
    learningStats.quizCount > 0
      ? { id: 'first-quiz', icon: 'help-circle-outline', label: 'Kuis pertama' }
      : null,
    learningStats.points >= 50
      ? { id: 'points', icon: 'trophy-outline', label: '50 poin' }
      : null,
    learningStats.completedLessons >= 3
      ? { id: 'three-lessons', icon: 'library-outline', label: '3 materi selesai' }
      : null,
    (user?.currentStreak || 0) >= 7
      ? { id: 'week-streak', icon: 'flame-outline', label: 'Streak 7 hari' }
      : null,
    learningStats.points >= 100
      ? { id: 'hundred-points', icon: 'star-outline', label: '100 poin' }
      : null,
    new Set((user?.activities || [])
      .filter((activity) => activity.kind === 'simulation')
      .map((activity) => activity.materiId)
      .filter(Boolean)).size >= 6
      ? { id: 'simulations', icon: 'game-controller-outline', label: '6 simulasi' }
      : null,
  ].filter(Boolean);

  const handleTeacherRequest = async () => {
    setRequestingTeacher(true);
    try {
      const result = await requestTeacherAccess();
      setTeacherApplication({ uid: user.uid, status: result.status });
      Alert.alert(
        'Pengajuan terkirim',
        'Admin akan meninjau sekolah dan kelas pada profilmu sebelum menyetujui akses Guru.',
      );
    } catch (error) {
      console.warn('Gagal mengirim pengajuan Guru:', error);
      Alert.alert('Pengajuan gagal', error.message || 'Lengkapi profil dan verifikasi email terlebih dahulu.');
    } finally {
      setRequestingTeacher(false);
    }
  };

  return (
    <ScrollView
      contentContainerStyle={common.content}
      showsVerticalScrollIndicator={false}
    >
      <TouchableOpacity
        onPress={onBack}
        hitSlop={12}
        style={{ marginBottom: 16 }}
      >
        <Ionicons name="arrow-back" size={28} color={COLORS.secondary} />
      </TouchableOpacity>

      {/* Header */}
      <View style={common.header}>
        <View>
          <Text style={common.greeting}>Akun kamu</Text>
          <Text style={common.title}>Profil</Text>
        </View>
      </View>

      {/* Identitas */}
      <View style={styles.profileCard}>
        {user?.photoURL ? (
          <Image source={{ uri: user.photoURL }} style={styles.avatarImage} />
        ) : (
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{initial}</Text>
          </View>
        )}
        <View style={styles.profileInfo}>
          <Text style={styles.profileName} numberOfLines={1}>
            {displayName}
          </Text>
          <Text style={styles.profileSub}>{user?.email || 'Akun tamu'}</Text>
          {user?.school || user?.grade ? (
            <Text style={styles.profileSub}>
              {[user.grade, user.school].filter(Boolean).join(' · ')}
            </Text>
          ) : user?.role === 'student' && !user?.isGuest ? (
            <Text style={styles.profileHint}>Isi sekolah dan kelas agar terlihat di dashboard Guru.</Text>
          ) : null}
        </View>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Edit profil"
          onPress={() => {
            if (editing) {
              setEditing(false);
              setProfileDraft(null);
            } else {
              startEditing();
            }
          }}
          hitSlop={10}
        >
          <Ionicons
            name={editing ? 'close-outline' : 'create-outline'}
            size={22}
            color={COLORS.ink}
          />
        </TouchableOpacity>
      </View>

      {editing ? (
        <View style={styles.editCard}>
          <Text style={styles.editTitle}>Edit profil</Text>
          {user?.role === 'student' && !user?.isGuest ? (
            <Text style={styles.editHint}>
              Sekolah dan kelas wajib diisi agar Guru dari sekolahmu dapat melihat progresmu.
            </Text>
          ) : null}
          {[
            { label: 'Nama', key: 'name', value: name, placeholder: 'Nama kamu' },
            { label: 'Sekolah', key: 'school', value: school, placeholder: 'Nama sekolah' },
            { label: 'Kelas', key: 'grade', value: grade, placeholder: 'Contoh: Kelas X' },
          ].map((field) => (
            <View key={field.label} style={styles.editField}>
              <Text style={styles.editLabel}>{field.label}</Text>
              <TextInput
                accessibilityLabel={field.label}
                style={styles.editInput}
                value={field.value}
                onChangeText={(value) =>
                  setProfileDraft((current) => ({ ...current, [field.key]: value }))
                }
                editable={user?.role !== 'teacher' || field.key !== 'school'}
                placeholder={field.placeholder}
                placeholderTextColor={COLORS.muted}
                autoCapitalize="words"
              />
            </View>
          ))}
          <TouchableOpacity
            disabled={saving}
            style={styles.saveButton}
            onPress={saveProfile}
            activeOpacity={0.85}
          >
            {saving ? (
              <ActivityIndicator color={COLORS.ink} />
            ) : (
              <Text style={styles.saveButtonText}>Simpan ke akun</Text>
            )}
          </TouchableOpacity>
        </View>
      ) : null}

      {/* Ringkasan */}
      <Text style={[common.sectionTitle, common.sectionTitleSolo]}>
        Ringkasan Belajar
      </Text>
      <View style={common.summaryRow}>
        {learningStats.summary.map((item) => (
          <SummaryCard key={item.id} value={item.value} label={item.label} isProfile />
        ))}
      </View>

      {/* Pencapaian */}
      <Text style={[common.sectionTitle, common.sectionTitleSolo]}>
        Pencapaian
      </Text>
      <View style={styles.badgeRow}>
        {profileBadges.length ? profileBadges.map((b) => (
          <View key={b.id} style={styles.badge}>
            <View style={styles.badgeIcon}>
              <Ionicons name={b.icon} size={22} color={COLORS.primary} />
            </View>
            <Text style={styles.badgeLabel}>{b.label}</Text>
          </View>
        )) : (
          <Text style={styles.noBadges}>Selesaikan materi atau kuis untuk membuka pencapaian.</Text>
        )}
      </View>

      {user?.role === 'student' && !user?.isGuest ? (
        <View style={styles.teacherApplication}>
          <Text style={styles.teacherApplicationTitle}>Akses Guru</Text>
          <Text style={styles.teacherApplicationText}>
            Pengajuan memerlukan email terverifikasi serta nama sekolah dan kelas pada profil.
          </Text>
          {teacherApplicationStatus === 'pending' ? (
            <Text style={styles.teacherPending}>Pengajuan sedang menunggu persetujuan Admin.</Text>
          ) : (
            <TouchableOpacity
              style={styles.teacherButton}
              disabled={requestingTeacher}
              onPress={handleTeacherRequest}
            >
              {requestingTeacher ? (
                <ActivityIndicator color={COLORS.ink} />
              ) : (
                <Text style={styles.teacherButtonText}>
                  {teacherApplicationStatus === 'rejected' ? 'Ajukan lagi' : 'Ajukan akses Guru'}
                </Text>
              )}
            </TouchableOpacity>
          )}
        </View>
      ) : null}

      {/* Pengaturan */}
      <Text style={[common.sectionTitle, common.sectionTitleSolo]}>
        Pengaturan
      </Text>
      <View style={styles.menuBox}>
        <View style={[styles.menuRow, common.activityDivider]}>
          <Ionicons name="notifications-outline" size={22} color={COLORS.text} />
          <Text style={styles.menuLabel}>Notifikasi belajar</Text>
          <Switch
            value={notif}
            onValueChange={setNotif}
            trackColor={{ false: COLORS.addCreamDark, true: COLORS.primaryMid }}
            thumbColor={COLORS.white}
          />
        </View>
        {MENU.map((m, i) => (
          <TouchableOpacity
            key={m.id}
            style={[
              styles.menuRow,
              i < MENU.length - 1 && common.activityDivider,
            ]}
            activeOpacity={0.7}
            onPress={() => {
              if (m.id === 'edit') {
                if (editing) {
                  setEditing(false);
                  setProfileDraft(null);
                } else {
                  startEditing();
                }
                return;
              }
              onOpenInfo?.(m.id);
            }}
          >
            <Ionicons name={m.icon} size={22} color={COLORS.text} />
            <Text style={styles.menuLabel}>{m.label}</Text>
            <Ionicons name="chevron-forward" size={20} color={COLORS.muted} />
          </TouchableOpacity>
        ))}
      </View>

      {/* Keluar */}
      <TouchableOpacity
        style={common.logoutButton}
        activeOpacity={0.85}
        onPress={onLogout}
      >
        <Ionicons name="log-out-outline" size={20} color={COLORS.secondary} />
        <Text style={common.logoutText}>Keluar</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.addAmber,
    gap: 16,
    marginBottom: 28,
  },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontSize: 26, fontWeight: '800', color: COLORS.white },
  profileInfo: { flex: 1 },
  avatarImage: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: COLORS.sky,
  },
  profileName: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.primary,
    marginBottom: 4,
  },
  profileSub: { fontSize: 13, color: COLORS.text },
  profileHint: { fontSize: 11, lineHeight: 15, color: COLORS.blue, marginTop: 4 },
  editCard: {
    padding: 16,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.addAmber,
    marginBottom: 24,
  },
  editTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.primary,
    marginBottom: 14,
  },
  editHint: { fontSize: 12, lineHeight: 18, color: COLORS.text, marginBottom: 12 },
  editField: { marginBottom: 12 },
  editLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.text,
    marginBottom: 6,
  },
  editInput: {
    minHeight: 44,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.addCreamDark,
    paddingHorizontal: 12,
    fontSize: 14,
    color: COLORS.ink,
  },
  saveButton: {
    minHeight: 46,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    backgroundColor: COLORS.yellow,
    marginTop: 4,
  },
  saveButtonText: { fontSize: 14, fontWeight: '700', color: COLORS.ink },

  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginBottom: 28 },
  teacherApplication: {
    padding: 14,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.addAmber,
    backgroundColor: COLORS.white,
    marginBottom: 24,
  },
  teacherApplicationTitle: { fontWeight: '700', color: COLORS.ink, marginBottom: 4 },
  teacherApplicationText: { fontSize: 12, lineHeight: 18, color: COLORS.text },
  teacherPending: { fontSize: 12, color: COLORS.blue, fontWeight: '600', marginTop: 10 },
  teacherButton: {
    minHeight: 42,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 8,
    backgroundColor: COLORS.yellow,
    marginTop: 10,
  },
  teacherButtonText: { color: COLORS.ink, fontWeight: '700' },
  noBadges: { fontSize: 13, color: COLORS.text, marginBottom: 28 },
  badge: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.addAmber,
  },
  badgeIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: COLORS.addCreamDark,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  badgeLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.text,
    textAlign: 'center',
  },

  menuBox: {
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.addAmber,
    paddingHorizontal: 14,
    marginBottom: 24,
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    gap: 14,
  },
  menuLabel: { flex: 1, fontSize: 14, fontWeight: '600', color: COLORS.primary },
});
