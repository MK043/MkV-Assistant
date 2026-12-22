// Firebase App, Authentication & Cloud Firestore initialization (Modular SDK)
import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

function readEnv(key, fallback = '') {
  if (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env[key] !== undefined) {
    return import.meta.env[key];
  }
  if (typeof process !== 'undefined' && process.env && process.env[key] !== undefined) {
    return process.env[key];
  }
  return fallback;
}

export const firebaseConfig = {
  apiKey: readEnv('VITE_FIREBASE_API_KEY', 'AIzaSyD2cAqq7w9WKXVKeJZp3pxIMF_-QpXVmSU'),
  authDomain: readEnv('VITE_FIREBASE_AUTH_DOMAIN', 'mkv-sales-manager.firebaseapp.com'),
  projectId: readEnv('VITE_FIREBASE_PROJECT_ID', 'mkv-sales-manager'),
  storageBucket: readEnv('VITE_FIREBASE_STORAGE_BUCKET', 'mkv-sales-manager.firebasestorage.app'),
  messagingSenderId: readEnv('VITE_FIREBASE_MESSAGING_SENDER_ID', '614920600731'),
  appId: readEnv('VITE_FIREBASE_APP_ID', '1:614920600731:web:9c34491ba22d4c3cb95a3e'),
  measurementId: readEnv('VITE_FIREBASE_MEASUREMENT_ID', 'G-KEN6PJ2WHF'),
};

export function isFirebaseConfigured(config = firebaseConfig) {
  return Boolean(
    config &&
      config.apiKey &&
      !String(config.apiKey).includes('your_') &&
      config.projectId &&
      config.appId
  );
}

export function getBackendMode() {
  const explicitMode = String(readEnv('VITE_BACKEND_MODE', '')).toLowerCase();
  if (explicitMode === 'mock' || explicitMode === 'rest' || explicitMode === 'firebase') {
    return explicitMode;
  }
  if (readEnv('VITE_API_URL', '')) {
    return 'rest';
  }
  // In Node unit tests (no window), default to mock unless VITE_BACKEND_MODE=firebase is explicitly set
  if (typeof window === 'undefined') {
    return 'mock';
  }
  return isFirebaseConfigured() ? 'firebase' : 'mock';
}

let appInstance = null;
let authInstance = null;
let dbInstance = null;
let googleProviderInstance = null;

export function getFirebaseServices() {
  if (!isFirebaseConfigured()) {
    return { app: null, auth: null, db: null, googleProvider: null };
  }
  if (!appInstance) {
    appInstance = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
    authInstance = getAuth(appInstance);
    dbInstance = getFirestore(appInstance);
    googleProviderInstance = new GoogleAuthProvider();
    googleProviderInstance.setCustomParameters({ prompt: 'select_account' });
  }
  return {
    app: appInstance,
    auth: authInstance,
    db: dbInstance,
    googleProvider: googleProviderInstance,
  };
}
