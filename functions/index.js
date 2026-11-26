const { initializeApp } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { FieldValue, getFirestore } = require('firebase-admin/firestore');
const { setGlobalOptions } = require('firebase-functions/v2');
const { HttpsError, onCall } = require('firebase-functions/v2/https');
const {
  buildLeaderboardEntry,
  cleanText,
  getRewardPoints,
  getStreakUpdate,
} = require('./domain');

setGlobalOptions({ region: 'us-central1', maxInstances: 10 });
initializeApp();

const db = getFirestore();
const ADMIN_EMAIL = 'hauraamnun@gmail.com';
const STORY_COSTS = Object.freeze({ 'story-binary-search': 50 });
const ACTIVITY_KINDS = new Set([
  'lesson',
  'quiz',
  'practice-game',
  'simulation',
  'story',
]);
const ACTIVITY_FIELDS = [
  'kind',
  'icon',
  'title',
  'subtitle',
  'correctCount',
  'totalQuestions',
  'correct',
  'total',
  'quizId',
  'level',
  'materiId',
  'mistakes',
];

function requireUid(request) {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Sign in to use this feature.');
  }
  return request.auth.uid;
}

function requireObject(value, label) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new HttpsError('invalid-argument', `${label} must be an object.`);
  }
  return value;
}

function optionalText(value, field, maxLength, fallback) {
  try {
    return cleanText(value, maxLength, fallback);
  } catch (error) {
    throw new HttpsError('invalid-argument', `${field}: ${error.message}`);
  }
}

function userResponse(uid, account) {
  return {
    uid,
    email: account.email || null,
    name: account.name || 'Siswa',
    photoURL: account.photoURL || null,
    isGuest: Boolean(account.isGuest),
    role: account.role || 'student',
    teacherApproved: account.teacherApproved === true,
    school: account.school || '',
    grade: account.grade || '',
    points: account.points || 0,
    lifetimePoints: account.lifetimePoints ?? account.points ?? 0,
    quizCount: account.quizCount || 0,
    currentStreak: account.currentStreak || 0,
    lastActivityDate: account.lastActivityDate || null,
    streakDays: account.streakDays || [],
    rewardedActivities: account.rewardedActivities || [],
    unlockedStories: account.unlockedStories || [],
  };
}

function writeLeaderboardEntry(transaction, uid, account) {
  const ref = db.collection('leaderboard').doc(uid);
  if (account.isGuest || account.role === 'admin') {
    transaction.delete(ref);
    return;
  }
  transaction.set(ref, {
    ...buildLeaderboardEntry(uid, account),
    updatedAt: FieldValue.serverTimestamp(),
  });
}

function sanitizeActivity(value) {
  const input = requireObject(value, 'result');
  if (!ACTIVITY_KINDS.has(input.kind)) {
    throw new HttpsError('invalid-argument', 'Activity kind is invalid.');
  }

  const result = { kind: input.kind };
  for (const field of ACTIVITY_FIELDS.slice(1)) {
    if (input[field] == null) continue;
    if (['correctCount', 'totalQuestions', 'correct', 'total', 'level', 'mistakes'].includes(field)) {
      if (!Number.isSafeInteger(input[field]) || input[field] < 0) {
        throw new HttpsError('invalid-argument', `${field} must be a non-negative integer.`);
      }
      if (field === 'level' && (input[field] < 1 || input[field] > 5)) {
        throw new HttpsError('invalid-argument', 'level must be between 1 and 5.');
      }
      result[field] = input[field];
      continue;
    }
    result[field] = optionalText(input[field], field, 160, '');
  }
  return result;
}

exports.ensureUserProfile = onCall(async (request) => {
  const uid = requireUid(request);
  const input = requireObject(request.data || {}, 'profile');
  const token = request.auth.token;
  const email = typeof token.email === 'string' ? token.email : null;
  const isGuest = token.firebase?.sign_in_provider === 'anonymous';
  const fallbackName = token.name || email?.split('@')[0] || 'Siswa';
  const name = optionalText(input.name, 'name', 50, fallbackName);
  const photoURL = optionalText(input.photoURL, 'photoURL', 2048, '');
  const userRef = db.collection('users').doc(uid);

  const account = await db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(userRef);
    const existing = snapshot.exists ? snapshot.data() : {};
    const role = email?.toLowerCase() === ADMIN_EMAIL &&
      token.email_verified === true
      ? 'admin'
      : existing.role === 'teacher' && existing.teacherApproved === true
        ? 'teacher'
        : 'student';
    const next = {
      uid,
      email,
      name,
      photoURL: photoURL || null,
      isGuest,
      role,
      teacherApproved: role === 'teacher',
      school: existing.school || '',
      grade: existing.grade || '',
      points: existing.points || 0,
      lifetimePoints: existing.lifetimePoints ?? existing.points ?? 0,
      quizCount: existing.quizCount || 0,
      currentStreak: existing.currentStreak || 0,
      lastActivityDate: existing.lastActivityDate || null,
      streakDays: existing.streakDays || [],
      rewardedActivities: existing.rewardedActivities || [],
      unlockedStories: existing.unlockedStories || [],
      updatedAt: FieldValue.serverTimestamp(),
    };
    if (!snapshot.exists) next.createdAt = FieldValue.serverTimestamp();

    transaction.set(userRef, next, { merge: true });
    writeLeaderboardEntry(transaction, uid, next);
    return next;
  });

  return userResponse(uid, account);
});

exports.updateUserProfile = onCall(async (request) => {
  const uid = requireUid(request);
  const input = requireObject(request.data || {}, 'profile');
  const name = optionalText(input.name, 'name', 50, '');
  if (!name) throw new HttpsError('invalid-argument', 'Name cannot be empty.');
  const school = optionalText(input.school, 'school', 100, '');
  const grade = optionalText(input.grade, 'grade', 40, '');
  const userRef = db.collection('users').doc(uid);

  const account = await db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(userRef);
    if (!snapshot.exists) {
      throw new HttpsError('failed-precondition', 'User profile is not initialized.');
    }
    const existing = snapshot.data();
    if (existing.role === 'teacher' && school !== existing.school) {
      throw new HttpsError(
        'permission-denied',
        'Approved teachers cannot change their school.',
      );
    }
    const next = {
      ...existing,
      name,
      school,
      grade,
      updatedAt: FieldValue.serverTimestamp(),
    };
    transaction.set(userRef, { name, school, grade, updatedAt: next.updatedAt }, { merge: true });
    writeLeaderboardEntry(transaction, uid, next);
    return next;
  });

  return userResponse(uid, account);
});

exports.recordLearningActivity = onCall(async (request) => {
  const uid = requireUid(request);
  const input = requireObject(request.data || {}, 'activity');
  if (
    typeof input.activityId !== 'string' ||
    !/^[A-Za-z0-9_-]{1,120}$/.test(input.activityId)
  ) {
    throw new HttpsError('invalid-argument', 'Activity ID is invalid.');
  }
  if (typeof input.localDate !== 'string') {
    throw new HttpsError('invalid-argument', 'Activity date is required.');
  }
  try {
    getStreakUpdate({}, input.localDate);
  } catch (error) {
    throw new HttpsError('invalid-argument', error.message);
  }
  const result = sanitizeActivity(input.result);
  let rewardPoints;
  try {
    rewardPoints = getRewardPoints(input.rewardKey || '');
  } catch (error) {
    throw new HttpsError('invalid-argument', error.message);
  }

  const accountRef = db.collection('users').doc(uid);
  const activityRef = accountRef.collection('activities').doc(input.activityId);
  return db.runTransaction(async (transaction) => {
    const [accountSnapshot, activitySnapshot] = await Promise.all([
      transaction.get(accountRef),
      transaction.get(activityRef),
    ]);
    if (!accountSnapshot.exists) {
      throw new HttpsError('failed-precondition', 'User profile is not initialized.');
    }

    const account = accountSnapshot.data();
    const todayStreak = getStreakUpdate(account, input.localDate);
    if (activitySnapshot.exists) {
      if (
        account.lastActivityDate !== input.localDate ||
        !account.streakDays?.includes(input.localDate)
      ) {
        transaction.set(accountRef, {
          ...todayStreak,
          updatedAt: FieldValue.serverTimestamp(),
        }, { merge: true });
      }
      return { points: account.points || 0, rewarded: false };
    }

    const rewardedActivities = account.rewardedActivities || [];
    const shouldReward =
      rewardPoints > 0 &&
      input.rewardKey &&
      !rewardedActivities.includes(input.rewardKey);
    const points = (account.points || 0) + (shouldReward ? rewardPoints : 0);
    const lifetimePoints =
      (account.lifetimePoints ?? account.points ?? 0) +
      (shouldReward ? rewardPoints : 0);
    const nextAccount = {
      ...account,
      points,
      lifetimePoints,
      ...todayStreak,
      ...(result.kind === 'quiz'
        ? { quizCount: (account.quizCount || 0) + 1 }
        : {}),
      rewardedActivities: shouldReward
        ? [...rewardedActivities, input.rewardKey]
        : rewardedActivities,
    };

    transaction.set(activityRef, {
      ...result,
      createdAt: FieldValue.serverTimestamp(),
      rewardPoints: shouldReward ? rewardPoints : 0,
    });
    transaction.set(accountRef, {
      points: nextAccount.points,
      lifetimePoints: nextAccount.lifetimePoints,
      ...todayStreak,
      ...(result.kind === 'quiz'
        ? { quizCount: nextAccount.quizCount }
        : {}),
      rewardedActivities: nextAccount.rewardedActivities,
      updatedAt: FieldValue.serverTimestamp(),
    }, { merge: true });
    writeLeaderboardEntry(transaction, uid, nextAccount);
    return { points, rewarded: Boolean(shouldReward) };
  });
});

exports.unlockStoryWithPoints = onCall(async (request) => {
  const uid = requireUid(request);
  const storyId = request.data?.storyId;
  const cost = STORY_COSTS[storyId];
  if (!cost) throw new HttpsError('invalid-argument', 'Story is not available.');

  const userRef = db.collection('users').doc(uid);
  return db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(userRef);
    if (!snapshot.exists) {
      throw new HttpsError('failed-precondition', 'User profile is not initialized.');
    }

    const account = snapshot.data();
    const unlockedStories = account.unlockedStories || [];
    if (unlockedStories.includes(storyId)) {
      return { success: true, points: account.points || 0, unlockedStories };
    }
    if ((account.points || 0) < cost) {
      return { success: false, points: account.points || 0, unlockedStories };
    }

    const nextUnlockedStories = [...unlockedStories, storyId];
    const points = account.points - cost;
    const nextAccount = { ...account, points };
    transaction.set(userRef, {
      points,
      unlockedStories: nextUnlockedStories,
      updatedAt: FieldValue.serverTimestamp(),
    }, { merge: true });
    writeLeaderboardEntry(transaction, uid, nextAccount);
    return { success: true, points, unlockedStories: nextUnlockedStories };
  });
});

function requireAdmin(request) {
  const uid = requireUid(request);
  if (
    request.auth.token.email !== ADMIN_EMAIL ||
    request.auth.token.email_verified !== true
  ) {
    throw new HttpsError('permission-denied', 'Admin access is required.');
  }
  return uid;
}

async function requireApprovedTeacher(request) {
  const uid = requireUid(request);
  if (request.auth.token.email_verified !== true) {
    throw new HttpsError('permission-denied', 'Verify your email first.');
  }
  const snapshot = await db.collection('users').doc(uid).get();
  const profile = snapshot.data();
  if (
    !snapshot.exists ||
    profile.role !== 'teacher' ||
    profile.teacherApproved !== true ||
    !profile.school
  ) {
    throw new HttpsError('permission-denied', 'Approved teacher access is required.');
  }
  return { uid, profile };
}

function safeProfile(uid, profile) {
  return {
    uid,
    name: profile.name || 'Siswa',
    email: profile.email || null,
    school: profile.school || '',
    grade: profile.grade || '',
    role: profile.role || 'student',
    teacherApproved: profile.teacherApproved === true,
    points: profile.points || 0,
    lifetimePoints: profile.lifetimePoints ?? profile.points ?? 0,
    quizCount: profile.quizCount || 0,
    currentStreak: profile.currentStreak || 0,
  };
}

exports.requestTeacherAccess = onCall(async (request) => {
  const uid = requireUid(request);
  if (request.auth.token.email_verified !== true) {
    throw new HttpsError('failed-precondition', 'Verify your email before applying.');
  }
  const userRef = db.collection('users').doc(uid);
  const applicationRef = db.collection('teacherApplications').doc(uid);
  return db.runTransaction(async (transaction) => {
    const [userSnapshot, applicationSnapshot] = await Promise.all([
      transaction.get(userRef),
      transaction.get(applicationRef),
    ]);
    if (!userSnapshot.exists) {
      throw new HttpsError('failed-precondition', 'Complete your profile first.');
    }
    const profile = userSnapshot.data();
    if (profile.role === 'admin' || profile.role === 'teacher') {
      throw new HttpsError('failed-precondition', 'This account already has an elevated role.');
    }
    if (!profile.school || !profile.grade) {
      throw new HttpsError(
        'failed-precondition',
        'Add your school and grade in your profile before applying.',
      );
    }
    if (applicationSnapshot.data()?.status === 'pending') {
      return { status: 'pending' };
    }
    transaction.set(applicationRef, {
      uid,
      email: request.auth.token.email || profile.email || null,
      name: profile.name || 'Pengguna',
      school: profile.school,
      grade: profile.grade,
      status: 'pending',
      createdAt: FieldValue.serverTimestamp(),
      reviewedAt: null,
    });
    return { status: 'pending' };
  });
});

exports.reviewTeacherApplication = onCall(async (request) => {
  const adminUid = requireAdmin(request);
  const uid = request.data?.uid;
  const decision = request.data?.decision;
  if (typeof uid !== 'string' || !['approve', 'reject'].includes(decision)) {
    throw new HttpsError('invalid-argument', 'A user ID and valid decision are required.');
  }
  const applicationRef = db.collection('teacherApplications').doc(uid);
  const userRef = db.collection('users').doc(uid);
  await db.runTransaction(async (transaction) => {
    const [applicationSnapshot, userSnapshot] = await Promise.all([
      transaction.get(applicationRef),
      transaction.get(userRef),
    ]);
    if (!applicationSnapshot.exists || !userSnapshot.exists) {
      throw new HttpsError('not-found', 'Teacher application or account was not found.');
    }
    const application = applicationSnapshot.data();
    if (application.status !== 'pending') {
      throw new HttpsError('failed-precondition', 'This application has already been reviewed.');
    }
    const reviewedAt = FieldValue.serverTimestamp();
    transaction.update(applicationRef, {
      status: decision === 'approve' ? 'approved' : 'rejected',
      reviewedBy: adminUid,
      reviewedAt,
    });
    if (decision === 'approve') {
      transaction.update(userRef, {
        role: 'teacher',
        teacherApproved: true,
        school: application.school,
        grade: application.grade,
        updatedAt: reviewedAt,
      });
    }
  });
  return { success: true };
});

exports.getTeacherDashboard = onCall(async (request) => {
  const { profile } = await requireApprovedTeacher(request);
  const snapshot = await db.collection('users')
    .where('school', '==', profile.school)
    .where('role', '==', 'student')
    .limit(100)
    .get();
  const students = await Promise.all(snapshot.docs.map(async (studentDoc) => {
    const student = studentDoc.data();
    const [progressSnapshot, activitySnapshot, worksheetSnapshot] = await Promise.all([
      studentDoc.ref.collection('progress').get(),
      studentDoc.ref.collection('activities').orderBy('createdAt', 'desc').limit(5).get(),
      studentDoc.ref.collection('lkpdSubmissions').orderBy('createdAt', 'desc').limit(5).get(),
    ]);
    return {
      uid: studentDoc.id,
      name: student.name || 'Siswa',
      grade: student.grade || '',
      points: student.points || 0,
      quizCount: student.quizCount || 0,
      currentStreak: student.currentStreak || 0,
      completedLessons: progressSnapshot.docs.filter((item) => item.data().completed === true).length,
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
});

exports.getAdminOverview = onCall(async (request) => {
  requireAdmin(request);
  const [users, teachers, students, pendingApplications, activities] = await Promise.all([
    db.collection('users').count().get(),
    db.collection('users').where('role', '==', 'teacher').count().get(),
    db.collection('users').where('role', '==', 'student').count().get(),
    db.collection('teacherApplications').where('status', '==', 'pending').count().get(),
    db.collectionGroup('activities').count().get(),
  ]);
  return {
    users: users.data().count,
    teachers: teachers.data().count,
    students: students.data().count,
    pendingApplications: pendingApplications.data().count,
    learningActivities: activities.data().count,
  };
});

exports.listAdminUsers = onCall(async (request) => {
  requireAdmin(request);
  const pageToken = request.data?.pageToken;
  if (pageToken != null && typeof pageToken !== 'string') {
    throw new HttpsError('invalid-argument', 'Invalid page token.');
  }
  const result = await getAuth().listUsers(100, pageToken || undefined);
  const users = await Promise.all(result.users.map(async (user) => {
    const snapshot = await db.collection('users').doc(user.uid).get();
    return {
      ...safeProfile(user.uid, snapshot.data() || {}),
      disabled: user.disabled,
    };
  }));
  return { users, nextPageToken: result.pageToken || null };
});

exports.setManagedUserDisabled = onCall(async (request) => {
  const adminUid = requireAdmin(request);
  const uid = request.data?.uid;
  const disabled = request.data?.disabled;
  if (typeof uid !== 'string' || typeof disabled !== 'boolean') {
    throw new HttpsError('invalid-argument', 'A user ID and disabled status are required.');
  }
  if (uid === adminUid) {
    throw new HttpsError('failed-precondition', 'You cannot disable your own admin account.');
  }
  const user = await getAuth().getUser(uid);
  if (user.email?.toLowerCase() === ADMIN_EMAIL) {
    throw new HttpsError('permission-denied', 'The primary admin account cannot be disabled here.');
  }
  await getAuth().updateUser(uid, { disabled });
  return { success: true, disabled };
});

exports.submitWorksheet = onCall(async (request) => {
  const uid = requireUid(request);
  const input = requireObject(request.data || {}, 'submission');
  if (
    typeof input.worksheetId !== 'string' ||
    !/^[A-Za-z0-9_-]{1,80}$/.test(input.worksheetId) ||
    typeof input.title !== 'string' ||
    input.title.trim().length < 1 ||
    input.title.trim().length > 100
  ) {
    throw new HttpsError('invalid-argument', 'Worksheet information is invalid.');
  }
  const answers = requireObject(input.answers, 'answers');
  const answerEntries = Object.entries(answers);
  if (
    answerEntries.length < 1 ||
    answerEntries.length > 10 ||
    answerEntries.some(([key, value]) =>
      !/^q[1-9][0-9]?$/.test(key) ||
      typeof value !== 'string' ||
      value.length > 1500
    )
  ) {
    throw new HttpsError('invalid-argument', 'Worksheet answers are invalid.');
  }
  const userRef = db.collection('users').doc(uid);
  const userSnapshot = await userRef.get();
  if (!userSnapshot.exists) {
    throw new HttpsError('failed-precondition', 'Complete your profile before submitting.');
  }
  const submissionRef = userRef.collection('lkpdSubmissions').doc();
  await submissionRef.set({
    worksheetId: input.worksheetId,
    title: input.title.trim(),
    answers,
    uid,
    createdAt: FieldValue.serverTimestamp(),
  });
  return { success: true, submissionId: submissionRef.id };
});
