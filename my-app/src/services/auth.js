import { auth, isFirebaseConfigured } from './firebase';
import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  updateProfile,
  signInAnonymously,
  signOut,
  sendEmailVerification,
  sendPasswordResetEmail,
  GoogleAuthProvider,
  signInWithCredential,
  onAuthStateChanged,
} from 'firebase/auth';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { syncUserProfile, updateUserProfile } from './userData';
import {
  normalizeUserRole,
  isAdminEmail,
  USER_ROLE_LABELS,
  USER_ROLE_ADMIN,
  USER_ROLE_STUDENT,
  USER_ROLE_TEACHER,
} from '../constants/userRoles';

const USER_SESSION_KEY = '@user_session';

async function refreshEmailVerification(user) {
  if (!user) return;

  try {
    await user.reload();
    await user.getIdToken(true);
  } catch (error) {
    console.warn('Gagal memperbarui status verifikasi email:', error);
  }
}

/**
 * Mendapatkan sesi user yang tersimpan di storage lokal.
 */
export async function getSavedUser() {
  try {
    if (!isFirebaseConfigured) {
      await AsyncStorage.removeItem(USER_SESSION_KEY);
      return null;
    }

    await new Promise((resolve, reject) => {
      let unsubscribe;
      unsubscribe = onAuthStateChanged(
        auth,
        () => {
          unsubscribe?.();
          resolve();
        },
        (error) => {
          unsubscribe?.();
          reject(error);
        },
      );
    });

    const user = auth.currentUser;
    if (!user) {
      await AsyncStorage.removeItem(USER_SESSION_KEY);
      return null;
    }
    await refreshEmailVerification(user);

    const userData = {
      uid: user.uid,
      email: user.email,
      name: user.displayName || user.email?.split('@')[0] || 'Tamu',
      photoURL: user.photoURL,
      isGuest: user.isAnonymous,
      emailVerified: user.emailVerified,
      role: isAdminEmail(user.email) && user.emailVerified
        ? USER_ROLE_ADMIN
        : USER_ROLE_STUDENT,
    };
    try {
      const syncedUser = await syncUserProfile(userData);
      await saveUserSession(syncedUser);
      return syncedUser;
    } catch (syncError) {
      console.warn('Gagal menyinkronkan profil pengguna:', syncError);
      await saveUserSession(userData);
      return { ...userData, syncError: 'Profil belum dapat disinkronkan.' };
    }
  } catch (err) {
    console.warn('Gagal membaca sesi pengguna:', err);
    return null;
  }
}

/**
 * Menyimpan sesi user ke storage lokal.
 */
export async function saveUserSession(userData) {
  try {
    if (userData) {
      const sessionUser = Object.fromEntries(
        [
          'uid',
          'email',
          'name',
          'photoURL',
          'isGuest',
          'role',
          'school',
          'grade',
          'teacherApproved',
          'points',
          'lifetimePoints',
          'quizCount',
          'rewardedActivities',
          'unlockedStories',
        ]
          .filter((key) => userData[key] !== undefined)
          .map((key) => [key, userData[key]]),
      );
      await AsyncStorage.setItem(USER_SESSION_KEY, JSON.stringify(sessionUser));
    } else {
      await AsyncStorage.removeItem(USER_SESSION_KEY);
    }
  } catch (err) {
    console.warn('Gagal menyimpan sesi pengguna:', err);
  }
}

/**
 * Login dengan Email & Password.
 */
export async function loginWithEmail(email, password, role = USER_ROLE_STUDENT) {
  const cleanEmail = email.trim().toLowerCase();
  const selectedRole = normalizeUserRole(role);

  if (!isFirebaseConfigured) {
    return { success: false, error: 'Layanan autentikasi belum dikonfigurasi.' };
  }

  try {
    const userCredential = await signInWithEmailAndPassword(auth, cleanEmail, password);
    const user = userCredential.user;
    await refreshEmailVerification(user);
    if (selectedRole === USER_ROLE_TEACHER && !user.emailVerified) {
      try {
        await sendEmailVerification(user);
      } catch (error) {
        await rejectAuthenticatedSession('Gagal mengirim email verifikasi.');
        return { success: false, error: formatAuthError(error.code) };
      }
      await rejectAuthenticatedSession('Email Guru belum diverifikasi.');
      return {
        success: false,
        error: `Tautan verifikasi dikirim ke ${cleanEmail}. Verifikasi email lalu masuk kembali sebagai Guru.`,
      };
    }

    const userData = {
      uid: user.uid,
      email: user.email,
      name: user.displayName || user.email.split('@')[0],
      isGuest: false,
      role: selectedRole,
      emailVerified: user.emailVerified,
    };
    const session = await createUserSession(userData, selectedRole);
    if (session.error) return { success: false, error: session.error };
    return { success: true, ...session };
  } catch (error) {
    return {
      success: false,
      error: formatAuthError(error.code),
      errorCode: error.code,
    };
  }
}

/**
 * Registrasi Akun Baru (Buat Akun).
 */
export async function registerWithEmail(
  name,
  email,
  password,
  role = USER_ROLE_STUDENT,
) {
  const cleanEmail = email.trim().toLowerCase();
  const cleanName = name.trim();
  const selectedRole = normalizeUserRole(role);
  if (selectedRole === USER_ROLE_ADMIN) {
    return { success: false, error: 'Akun Admin hanya dapat digunakan oleh email admin yang sudah terdaftar.' };
  }
  const accountRole = selectedRole === USER_ROLE_TEACHER
    ? USER_ROLE_STUDENT
    : selectedRole;

  if (!isFirebaseConfigured) {
    return { success: false, error: 'Layanan autentikasi belum dikonfigurasi.' };
  }

  try {
    const userCredential = await createUserWithEmailAndPassword(auth, cleanEmail, password);
    const user = userCredential.user;
    await refreshEmailVerification(user);

    if (cleanName) {
      await updateProfile(user, { displayName: cleanName });
    }

    if (selectedRole === USER_ROLE_TEACHER && !user.emailVerified) {
      try {
        await sendEmailVerification(user);
      } catch (error) {
        await rejectAuthenticatedSession('Gagal mengirim email verifikasi.');
        return { success: false, error: formatAuthError(error.code) };
      }
      await rejectAuthenticatedSession('Email Guru belum diverifikasi.');
      return {
        success: true,
        verificationRequired: true,
        verificationMessage:
          `Tautan verifikasi dikirim ke ${cleanEmail}. Verifikasi email tersebut, lalu masuk sebagai Guru.`,
      };
    }

    const userData = {
      uid: user.uid,
      email: user.email,
      name: cleanName || user.email.split('@')[0],
      isGuest: false,
      role: accountRole,
      emailVerified: user.emailVerified,
    };
    const session = await createUserSession(userData, accountRole);
    if (session.error) return { success: false, error: session.error };
    return { success: true, ...session };
  } catch (error) {
    return { success: false, error: formatAuthError(error.code) };
  }
}

/**
 * Masuk sebagai Tamu (Guest Mode).
 */
export async function loginAsGuest() {
  if (!isFirebaseConfigured) {
    return { success: false, error: 'Layanan autentikasi belum dikonfigurasi.' };
  }

  try {
    const userCredential = await signInAnonymously(auth);
    const user = userCredential.user;
    const userData = {
      uid: user.uid,
      email: null,
      name: 'Tamu',
      isGuest: true,
      role: USER_ROLE_STUDENT,
      emailVerified: user.emailVerified,
    };
    const session = await createUserSession(userData, USER_ROLE_STUDENT);
    if (session.error) return { success: false, error: session.error };
    return { success: true, ...session };
  } catch (error) {
    return { success: false, error: formatAuthError(error.code) };
  }
}

/**
 * Login dengan Akun Google (Google Sign-In).
 */
export async function loginWithGoogleCredential(
  idToken,
  userInfo = null,
  role = USER_ROLE_STUDENT,
) {
  const selectedRole = normalizeUserRole(role);
  if (!isFirebaseConfigured) {
    return { success: false, error: 'Layanan autentikasi belum dikonfigurasi.' };
  }
  if (!idToken) {
    return { success: false, error: 'Google tidak mengembalikan token autentikasi.' };
  }

  try {
    const credential = GoogleAuthProvider.credential(idToken);
    const userCredential = await signInWithCredential(auth, credential);
    const user = userCredential.user;
    await refreshEmailVerification(user);
    const name =
      user.displayName ||
      userInfo?.name ||
      user.email?.split('@')[0] ||
      'Pengguna Google';
    const photoURL = userInfo?.picture || user.photoURL || null;
    if (user.displayName !== name || user.photoURL !== photoURL) {
      await updateProfile(user, { displayName: name, photoURL });
    }
    const userData = {
      uid: user.uid,
      email: user.email,
      name,
      photoURL,
      isGuest: false,
      role: selectedRole,
      emailVerified: user.emailVerified,
    };
    const session = await createUserSession(userData, selectedRole);
    if (session.error) return { success: false, error: session.error };
    return { success: true, ...session };
  } catch (error) {
    return { success: false, error: formatAuthError(error.code) };
  }
}

export async function getGoogleUserInfo(accessToken) {
  if (!accessToken) return null;
  try {
    const response = await fetch('https://www.googleapis.com/userinfo/v2/me', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!response.ok) {
      throw new Error(`Google profile request failed (${response.status}).`);
    }
    return await response.json();
  } catch (error) {
    console.warn('Gagal mengambil profil Google:', error);
    return null;
  }
}

export async function saveAuthenticatedProfile(profile) {
  const user = auth.currentUser;
  if (!user) {
    return { success: false, error: 'Sesi pengguna telah berakhir. Silakan masuk kembali.' };
  }

  const name = profile.name.trim();
  if (!name) {
    return { success: false, error: 'Nama tidak boleh kosong.' };
  }

  try {
    await updateProfile(user, { displayName: name });
    const updatedProfile = await updateUserProfile(user.uid, {
      ...profile,
      name,
    });
    const userData = {
      uid: user.uid,
      email: user.email,
      name,
      photoURL: user.photoURL,
      isGuest: user.isAnonymous,
      role: normalizeUserRole(user.role),
      ...updatedProfile,
    };
    await saveUserSession(userData);
    return { success: true, user: userData };
  } catch (error) {
    console.warn('Gagal menyimpan perubahan profil:', error);
    const message = error.code?.startsWith('auth/')
      ? formatAuthError(error.code)
      : error.message || 'Periksa koneksi internet lalu coba lagi.';
    return { success: false, error: message };
  }
}

/**
 * Lupa Kata Sandi (Kirim email reset).
 */
export async function resetPassword(email) {
  const cleanEmail = email.trim().toLowerCase();
  if (!isFirebaseConfigured) {
    return { success: false, error: 'Layanan autentikasi belum dikonfigurasi.' };
  }
  try {
    await sendPasswordResetEmail(auth, cleanEmail);
    return { success: true };
  } catch (error) {
    return { success: false, error: formatAuthError(error.code) };
  }
}

/**
 * Keluar / Logout.
 */
export async function logoutUser() {
  if (isFirebaseConfigured) {
    try {
      await signOut(auth);
    } catch (error) {
      return { success: false, error: formatAuthError(error.code) };
    }
  }
  await saveUserSession(null);
  return { success: true };
}

/**
 * Terjemahan pesan error Firebase ke Bahasa Indonesia yang ramah.
 */
function formatAuthError(errorCode) {
  switch (errorCode) {
    case 'auth/invalid-email':
      return 'Format alamat email tidak valid.';
    case 'auth/user-disabled':
      return 'Akun ini telah dinonaktifkan.';
    case 'auth/user-not-found':
      return 'Akun dengan email ini tidak ditemukan.';
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'Email atau kata sandi yang Anda masukkan salah.';
    case 'auth/email-already-in-use':
      return 'Email ini sudah terdaftar. Silakan masuk.';
    case 'auth/weak-password':
      return 'Kata sandi terlalu lemah. Gunakan minimal 8 karakter.';
    case 'auth/operation-not-allowed':
      return 'Metode masuk ini belum diaktifkan di Firebase Authentication.';
    case 'auth/invalid-api-key':
    case 'auth/api-key-not-valid.-please-pass-a-valid-api-key.':
      return 'Konfigurasi Firebase tidak valid. Periksa Firebase Console.';
    case 'auth/app-not-authorized':
      return 'Aplikasi ini belum diizinkan di Firebase Console.';
    case 'auth/unauthorized-domain':
      return 'Domain aplikasi belum diizinkan untuk autentikasi Firebase.';
    case 'auth/network-request-failed':
      return 'Koneksi internet bermasalah. Periksa jaringan Anda.';
    case 'auth/too-many-requests':
      return 'Terlalu banyak percobaan gagal. Silakan coba lagi nanti.';
    default:
      return 'Terjadi kesalahan autentikasi. Silakan coba lagi.';
  }
}

async function createUserSession(userData, expectedRole) {
  if (
    expectedRole === USER_ROLE_TEACHER &&
    userData.emailVerified !== true
  ) {
      return rejectAuthenticatedSession(
        'Verifikasi email Anda sebelum masuk sebagai Guru.',
      );
  }

  let syncedUser = userData;
  let syncError;
  try {
    syncedUser = await syncUserProfile(userData);
  } catch (error) {
    console.warn('Gagal menyinkronkan profil pengguna:', error);
    syncError = 'Profil belum dapat disinkronkan ke database.';
  }
  const actualRole = normalizeUserRole(syncedUser.role);
  if (
    actualRole === USER_ROLE_ADMIN &&
    isAdminEmail(userData.email) &&
    userData.emailVerified === true
  ) {
    expectedRole = USER_ROLE_ADMIN;
  }
  if (expectedRole && actualRole !== expectedRole) {
    if (expectedRole === USER_ROLE_TEACHER) {
      return rejectAuthenticatedSession(
        'Akses Guru belum disetujui admin. Masuk sebagai Siswa, lalu ajukan akses Guru dari Profil.',
      );
    }
    return rejectAuthenticatedSession(
      `Akun ini terdaftar sebagai ${USER_ROLE_LABELS[actualRole]}. Pilih peran tersebut untuk masuk.`,
    );
  }
  await saveUserSession(syncedUser);
  return { user: syncedUser, syncError };
}

async function rejectAuthenticatedSession(errorMessage) {
  try {
    await signOut(auth);
  } catch (error) {
    console.warn('Gagal membatalkan sesi yang tidak diizinkan:', error);
  }
  await saveUserSession(null);
  return { error: errorMessage };
}
