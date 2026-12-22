// Firebase Authentication Service for MkV Sales Manager CRM
import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInWithPopup,
  signOut,
  sendPasswordResetEmail,
  updateProfile,
  onAuthStateChanged,
} from 'firebase/auth';
import { getFirebaseServices } from './firebase.js';
import { syncUserProfile } from './firebaseDb.js';

export const GUEST_USER = {
  uid: null,
  name: 'Гість',
  email: 'unauthorized',
  role: 'Неавторизований',
  isLoggedIn: false,
  provider: 'firebase',
};

export function mapFirebaseUser(firebaseUser) {
  if (!firebaseUser) {
    return { ...GUEST_USER };
  }
  const email = firebaseUser.email || 'user@mkv.crm';
  const fallbackName = email.split('@')[0];
  return {
    uid: firebaseUser.uid,
    name: firebaseUser.displayName || fallbackName,
    email,
    role: 'Таргетолог • Firebase Auth',
    isLoggedIn: true,
    provider: firebaseUser.providerData?.[0]?.providerId || 'password',
  };
}

export function formatFirebaseAuthError(error) {
  const code = error?.code || '';
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
      return 'Невірна електронна пошта або пароль. Якщо акаунта ще немає — перейдіть на вкладку «Реєстрація».';
    case 'auth/user-not-found':
      return 'Користувача з такою поштою не знайдено. Перейдіть на вкладку «Реєстрація».';
    case 'auth/email-already-in-use':
      return 'Акаунт із такою поштою вже існує. Спробуйте увійти на вкладці «Вхід».';
    case 'auth/weak-password':
      return 'Пароль занадто слабкий — Firebase вимагає щонайменше 6 символів.';
    case 'auth/invalid-email':
      return 'Некоректний формат електронної пошти.';
    case 'auth/popup-closed-by-user':
      return 'Вікно входу через Google було закрито до завершення авторизації.';
    case 'auth/operation-not-allowed':
      return 'Цей спосіб входу ще не увімкнено у Firebase Console (Authentication → Sign-in method).';
    case 'auth/too-many-requests':
      return 'Забагато спроб входу. Зачекайте кілька хвилин і спробуйте знову.';
    default:
      return error?.message || 'Помилка авторизації через Firebase Authentication.';
  }
}

export const firebaseAuthService = {
  async getCurrentUser() {
    const { auth } = getFirebaseServices();
    if (!auth) return { ...GUEST_USER };

    if (auth.currentUser) {
      return mapFirebaseUser(auth.currentUser);
    }

    // Wait briefly for Firebase Auth persistence hydration on initial page load
    return new Promise((resolve) => {
      let settled = false;
      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          resolve(mapFirebaseUser(auth.currentUser));
        }
      }, 1500);

      const unsubscribe = onAuthStateChanged(auth, (fbUser) => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          unsubscribe();
          resolve(mapFirebaseUser(fbUser));
        }
      });
    });
  },

  async loginWithEmail(email, password) {
    const { auth } = getFirebaseServices();
    if (!auth) throw new Error('Firebase Auth не ініціалізовано.');

    try {
      const credential = await signInWithEmailAndPassword(auth, email.trim(), password);
      const token = await credential.user.getIdToken();
      const user = mapFirebaseUser(credential.user);
      await syncUserProfile(user).catch(() => {});
      return { user, token };
    } catch (error) {
      throw new Error(formatFirebaseAuthError(error));
    }
  },

  async registerWithEmail(email, password, displayName = '') {
    const { auth } = getFirebaseServices();
    if (!auth) throw new Error('Firebase Auth не ініціалізовано.');

    try {
      const credential = await createUserWithEmailAndPassword(auth, email.trim(), password);
      const cleanName = displayName.trim() || email.trim().split('@')[0];
      if (cleanName) {
        await updateProfile(credential.user, { displayName: cleanName });
      }
      const token = await credential.user.getIdToken();
      const user = mapFirebaseUser({
        ...credential.user,
        displayName: cleanName,
      });
      await syncUserProfile(user).catch(() => {});
      return { user, token };
    } catch (error) {
      throw new Error(formatFirebaseAuthError(error));
    }
  },

  async loginWithGoogle() {
    const { auth, googleProvider } = getFirebaseServices();
    if (!auth || !googleProvider) throw new Error('Firebase Auth не ініціалізовано.');

    try {
      const credential = await signInWithPopup(auth, googleProvider);
      const token = await credential.user.getIdToken();
      const user = mapFirebaseUser(credential.user);
      await syncUserProfile(user).catch(() => {});
      return { user, token };
    } catch (error) {
      throw new Error(formatFirebaseAuthError(error));
    }
  },

  async logout() {
    const { auth } = getFirebaseServices();
    if (auth) {
      await signOut(auth);
    }
    return { user: { ...GUEST_USER }, token: null };
  },

  async resetPassword(email) {
    const { auth } = getFirebaseServices();
    if (!auth) throw new Error('Firebase Auth не ініціалізовано.');

    try {
      await sendPasswordResetEmail(auth, email.trim());
      return { sent: true, email: email.trim() };
    } catch (error) {
      throw new Error(formatFirebaseAuthError(error));
    }
  },

  subscribe(callback) {
    const { auth } = getFirebaseServices();
    if (!auth) return () => {};
    return onAuthStateChanged(auth, async (fbUser) => {
      const user = mapFirebaseUser(fbUser);
      const token = fbUser ? await fbUser.getIdToken().catch(() => '') : '';
      callback({ user, token });
    });
  },
};
