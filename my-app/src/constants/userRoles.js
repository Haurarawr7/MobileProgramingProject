export const USER_ROLE_STUDENT = 'student';
export const USER_ROLE_TEACHER = 'teacher';
export const USER_ROLE_ADMIN = 'admin';
export const ADMIN_EMAIL = 'hauraamnun@gmail.com';

export const USER_ROLE_LABELS = Object.freeze({
  [USER_ROLE_STUDENT]: 'Siswa',
  [USER_ROLE_TEACHER]: 'Guru',
  [USER_ROLE_ADMIN]: 'Admin',
});

export function normalizeUserRole(role) {
  return Object.prototype.hasOwnProperty.call(USER_ROLE_LABELS, role)
    ? role
    : USER_ROLE_STUDENT;
}

export function isAdminEmail(email) {
  return typeof email === 'string' &&
    email.trim().toLowerCase() === ADMIN_EMAIL;
}
