import {
  collection,
  collectionGroup,
  doc,
  getCountFromServer,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  startAfter,
  where,
} from 'firebase/firestore';
import { auth, db } from './firebase';
import { ADMIN_EMAIL } from '../constants/userRoles';

const ADMIN_USER_PAGE_SIZE = 100;

function requireCurrentUser() {
  if (!auth.currentUser) {
    throw new Error('Silakan masuk kembali untuk melanjutkan.');
  }
  return auth.currentUser;
}

async function requireAdmin() {
  const user = requireCurrentUser();
  try {
    await user.reload();
    await user.getIdToken(true);
  } catch {
    throw new Error('Status akun Admin tidak dapat diperbarui. Coba masuk kembali.');
  }
  if (
    user.email?.toLowerCase() !== ADMIN_EMAIL ||
    user.emailVerified !== true
  ) {
    throw new Error('Akses ini hanya tersedia untuk Admin yang sudah memverifikasi email.');
  }
  return user;
}

export async function requestTeacherAccess() {
  const user = requireCurrentUser();
  try {
    await user.reload();
    await user.getIdToken(true);
  } catch {
    throw new Error('Status verifikasi email tidak dapat diperbarui.');
  }
  if (user.emailVerified !== true) {
    throw new Error('Verifikasi email sebelum mengajukan akses Guru.');
  }

  const profileRef = doc(db, 'users', user.uid);
  const profileSnapshot = await getDoc(profileRef);
  if (!profileSnapshot.exists()) {
    throw new Error('Lengkapi profil sebelum mengajukan akses Guru.');
  }
  const profile = profileSnapshot.data();
  if (profile.role !== 'student' || profile.teacherApproved === true) {
    throw new Error('Akun ini sudah memiliki peran khusus.');
  }
  if (!profile.school?.trim() || !profile.grade?.trim()) {
    throw new Error('Isi nama sekolah dan kelas pada profil terlebih dahulu.');
  }

  const applicationRef = doc(db, 'teacherApplications', user.uid);
  const applicationSnapshot = await getDoc(applicationRef);
  const status = applicationSnapshot.data()?.status;
  if (status === 'pending') return { status };
  if (status === 'approved') {
    throw new Error('Pengajuan akun ini sudah disetujui Admin.');
  }

  await setDoc(applicationRef, {
    uid: user.uid,
    email: user.email || profile.email || null,
    name: profile.name || 'Pengguna',
    school: profile.school.trim(),
    grade: profile.grade.trim(),
    status: 'pending',
    createdAt: serverTimestamp(),
    reviewedAt: null,
  });
  return { status: 'pending' };
}

export async function reviewTeacherApplication(uid, decision) {
  const admin = await requireAdmin();
  if (typeof uid !== 'string' || !['approve', 'reject'].includes(decision)) {
    throw new Error('Pengajuan atau keputusan tidak valid.');
  }

  const applicationRef = doc(db, 'teacherApplications', uid);
  const profileRef = doc(db, 'users', uid);
  await runTransaction(db, async (transaction) => {
    const [applicationSnapshot, profileSnapshot] = await Promise.all([
      transaction.get(applicationRef),
      transaction.get(profileRef),
    ]);
    if (!applicationSnapshot.exists() || !profileSnapshot.exists()) {
      throw new Error('Pengajuan Guru atau profil akun tidak ditemukan.');
    }

    const application = applicationSnapshot.data();
    if (application.status !== 'pending') {
      throw new Error('Pengajuan ini sudah ditinjau.');
    }

    const reviewedAt = serverTimestamp();
    transaction.update(applicationRef, {
      status: decision === 'approve' ? 'approved' : 'rejected',
      reviewedBy: admin.uid,
      reviewedAt,
    });
    if (decision === 'approve') {
      transaction.update(profileRef, {
        role: 'teacher',
        teacherApproved: true,
        school: application.school,
        grade: application.grade,
        updatedAt: reviewedAt,
      });
    }
  });
}

export async function getTeacherDashboard() {
  const user = requireCurrentUser();
  const profileSnapshot = await getDoc(doc(db, 'users', user.uid));
  const profile = profileSnapshot.data();
  if (
    !profileSnapshot.exists() ||
    profile.role !== 'teacher' ||
    profile.teacherApproved !== true ||
    !profile.school
  ) {
    throw new Error('Dashboard hanya tersedia untuk akun Guru yang disetujui Admin.');
  }

  const studentSnapshot = await getDocs(query(
    collection(db, 'users'),
    where('school', '==', profile.school),
    where('role', '==', 'student'),
    limit(100),
  ));
  const completeStudentProfiles = studentSnapshot.docs.filter((studentDoc) => {
    const student = studentDoc.data();
    return typeof student.school === 'string' &&
      student.school.trim().length > 0 &&
      typeof student.grade === 'string' &&
      student.grade.trim().length > 0;
  });
  const students = await Promise.all(completeStudentProfiles.map(async (studentDoc) => {
    const student = studentDoc.data();
    const [progressSnapshot, activitySnapshot, worksheetSnapshot] = await Promise.all([
      getDocs(collection(db, 'users', studentDoc.id, 'progress')),
      getDocs(query(
        collection(db, 'users', studentDoc.id, 'activities'),
        orderBy('createdAt', 'desc'),
        limit(5),
      )),
      getDocs(query(
        collection(db, 'users', studentDoc.id, 'lkpdSubmissions'),
        orderBy('createdAt', 'desc'),
        limit(5),
      )),
    ]);
    return {
      uid: studentDoc.id,
      name: student.name || 'Siswa',
      grade: student.grade || '',
      points: student.points || 0,
      quizCount: student.quizCount || 0,
      currentStreak: student.currentStreak || 0,
      completedLessons: progressSnapshot.docs.filter(
        (item) => item.data().completed === true,
      ).length,
      recentActivities: activitySnapshot.docs.map((item) => {
        const activity = item.data();
        return {
          title: activity.title || 'Aktivitas belajar',
          subtitle: activity.subtitle || '',
          kind: activity.kind || '',
        };
      }),
      lkpdSubmissions: worksheetSnapshot.docs.map((item) => {
        const worksheet = item.data();
        return {
          id: item.id,
          title: worksheet.title,
          answers: worksheet.answers || {},
          submittedAt: worksheet.createdAt?.toDate?.().toISOString() || null,
        };
      }),
    };
  }));
  return { school: profile.school, students };
}

export async function getAdminOverview() {
  await requireAdmin();
  const [users, teachers, students, pendingApplications, learningActivities] =
    await Promise.all([
      getCountFromServer(collection(db, 'users')),
      getCountFromServer(query(
        collection(db, 'users'),
        where('role', '==', 'teacher'),
      )),
      getCountFromServer(query(
        collection(db, 'users'),
        where('role', '==', 'student'),
      )),
      getCountFromServer(query(
        collection(db, 'teacherApplications'),
        where('status', '==', 'pending'),
      )),
      getCountFromServer(collectionGroup(db, 'activities')),
    ]);
  return {
    users: users.data().count,
    teachers: teachers.data().count,
    students: students.data().count,
    pendingApplications: pendingApplications.data().count,
    learningActivities: learningActivities.data().count,
  };
}

export async function listAdminUsers(pageToken) {
  await requireAdmin();
  const constraints = [orderBy('name')];
  if (pageToken) constraints.push(startAfter(pageToken));
  constraints.push(limit(ADMIN_USER_PAGE_SIZE));

  const snapshot = await getDocs(query(
    collection(db, 'users'),
    ...constraints,
  ));
  return {
    users: snapshot.docs.map((item) => ({ uid: item.id, ...item.data() })),
    nextPageToken: snapshot.size === ADMIN_USER_PAGE_SIZE
      ? snapshot.docs[snapshot.docs.length - 1]
      : null,
  };
}

export async function submitWorksheet(worksheet) {
  const user = requireCurrentUser();
  const answers = worksheet?.answers;
  const entries = answers && typeof answers === 'object'
    ? Object.entries(answers)
    : [];
  if (
    typeof worksheet?.worksheetId !== 'string' ||
    !/^[A-Za-z0-9_-]{1,80}$/.test(worksheet.worksheetId) ||
    typeof worksheet.title !== 'string' ||
    worksheet.title.trim().length < 1 ||
    worksheet.title.trim().length > 100 ||
    entries.length < 1 ||
    entries.length > 10 ||
    entries.some(([key, value]) =>
      !/^q[1-9][0-9]?$/.test(key) ||
      typeof value !== 'string' ||
      value.length > 1500
    )
  ) {
    throw new Error('Data LKPD atau jawaban tidak valid.');
  }

  const submissionRef = doc(collection(db, 'users', user.uid, 'lkpdSubmissions'));
  await setDoc(submissionRef, {
    worksheetId: worksheet.worksheetId,
    title: worksheet.title.trim(),
    answers,
    uid: user.uid,
    createdAt: serverTimestamp(),
  });
}

export async function getTeacherApplicationStatus(uid) {
  const snapshot = await getDoc(doc(db, 'teacherApplications', uid));
  return snapshot.exists() ? snapshot.data() : null;
}

export async function listTeacherApplications() {
  await requireAdmin();
  const snapshot = await getDocs(collection(db, 'teacherApplications'));
  return snapshot.docs
    .map((item) => ({ id: item.id, ...item.data() }))
    .filter((item) => item.status === 'pending')
    .sort((first, second) =>
      (second.createdAt?.toMillis?.() || 0) - (first.createdAt?.toMillis?.() || 0),
    );
}
