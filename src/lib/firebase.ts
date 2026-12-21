import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  getAuth,
  GoogleAuthProvider,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  type Auth,
} from 'firebase/auth';
import { getFirestore, type Firestore } from 'firebase/firestore';

declare const __DIYA_FIREBASE_WEB_CONFIG__:
  | {
      apiKey?: string;
      authDomain?: string;
      projectId?: string;
      storageBucket?: string;
      messagingSenderId?: string;
      appId?: string;
      measurementId?: string;
    }
  | undefined;

function cleanConfigVal(raw: string | undefined): string {
  return String(raw || '')
    .trim()
    .replace(/^["']+|["']+$/g, '')
    .trim();
}

const injectedConfig =
  typeof __DIYA_FIREBASE_WEB_CONFIG__ !== 'undefined' && __DIYA_FIREBASE_WEB_CONFIG__
    ? __DIYA_FIREBASE_WEB_CONFIG__
    : {};

const firebaseConfig = {
  apiKey: cleanConfigVal(injectedConfig.apiKey || import.meta.env.VITE_FIREBASE_API_KEY),
  authDomain: cleanConfigVal(injectedConfig.authDomain || import.meta.env.VITE_FIREBASE_AUTH_DOMAIN),
  projectId: cleanConfigVal(injectedConfig.projectId || import.meta.env.VITE_FIREBASE_PROJECT_ID),
  storageBucket: cleanConfigVal(
    injectedConfig.storageBucket || import.meta.env.VITE_FIREBASE_STORAGE_BUCKET
  ),
  messagingSenderId: cleanConfigVal(
    injectedConfig.messagingSenderId || import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID
  ),
  appId: cleanConfigVal(injectedConfig.appId || import.meta.env.VITE_FIREBASE_APP_ID),
  measurementId: cleanConfigVal(
    injectedConfig.measurementId || import.meta.env.VITE_FIREBASE_MEASUREMENT_ID
  ),
};

export const isClientFirebaseConfigured = Boolean(
  firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.appId
);

let cachedApp: FirebaseApp | null = null;
let cachedDb: Firestore | null = null;
let cachedAuth: Auth | null = null;

export function getClientFirebaseApp(): FirebaseApp | null {
  if (!isClientFirebaseConfigured) return null;
  if (cachedApp) return cachedApp;
  cachedApp = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
  return cachedApp;
}

export function getClientFirestore(): Firestore | null {
  if (cachedDb) return cachedDb;
  const app = getClientFirebaseApp();
  if (!app) return null;
  cachedDb = getFirestore(app);
  return cachedDb;
}

export function getClientAuth(): Auth | null {
  if (cachedAuth) return cachedAuth;
  const app = getClientFirebaseApp();
  if (!app) return null;
  cachedAuth = getAuth(app);
  return cachedAuth;
}

export function formatFirebaseAuthError(err: unknown): string {
  const code =
    err && typeof err === 'object' && 'code' in err ? String((err as { code?: unknown }).code || '') : '';
  switch (code) {
    case 'auth/operation-not-allowed':
      return 'Firebase Auth provider is not enabled yet. Enable Google and Email/Password in Firebase Console → Authentication → Sign-in method.';
    case 'auth/unauthorized-domain':
      return `This domain (${typeof window !== 'undefined' ? window.location.hostname : 'current site'}) is not authorized yet. Add it in Firebase Console → Authentication → Settings → Authorized domains.`;
    case 'auth/popup-blocked':
      return 'Google sign-in popup was blocked by your browser. Allow popups or use the Email Verification Link option below.';
    case 'auth/popup-closed-by-user':
      return 'Google verification popup was closed before finishing. Please try again.';
    case 'auth/invalid-email':
      return 'Please enter a valid Gmail / Email address.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a few minutes and try again.';
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'This email already exists in Firebase Auth. Please use "Verify with Google (1-Tap)" or click "Send Reset Link".';
    case 'auth/network-request-failed':
      return 'Network error. Please check your internet connection and try again.';
    default:
      return err instanceof Error ? err.message : 'Email verification failed.';
  }
}

export async function verifyGoogleEmailForReset(): Promise<{ idToken: string; email: string }> {
  const auth = getClientAuth();
  if (!auth) {
    throw new Error('Email verification is not configured on this deployment yet. Please contact the Library Admin.');
  }
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const cred = await signInWithPopup(auth, provider);
  const email = (cred.user.email || '').trim().toLowerCase();
  if (!cred.user.emailVerified || !email) {
    throw new Error('Your Google account email could not be verified.');
  }
  const idToken = await cred.user.getIdToken(true);
  return { idToken, email };
}

export async function startEmailLinkVerificationForReset(
  email: string,
  desiredPassword: string
): Promise<{
  status: 'already_verified' | 'verification_sent' | 'existing_account';
  idToken?: string;
  email: string;
}> {
  const auth = getClientAuth();
  if (!auth) {
    throw new Error('Email verification is not configured on this deployment yet. Please contact the Library Admin.');
  }
  const cleanEmail = email.trim().toLowerCase();
  try {
    const cred = await createUserWithEmailAndPassword(auth, cleanEmail, desiredPassword);
    await sendEmailVerification(cred.user);
    return { status: 'verification_sent', email: cleanEmail };
  } catch (err) {
    const code =
      err && typeof err === 'object' && 'code' in err ? String((err as { code?: unknown }).code || '') : '';
    if (code === 'auth/email-already-in-use') {
      try {
        const cred = await signInWithEmailAndPassword(auth, cleanEmail, desiredPassword);
        await cred.user.reload();
        if (cred.user.emailVerified) {
          const idToken = await cred.user.getIdToken(true);
          return { status: 'already_verified', idToken, email: cleanEmail };
        }
        await sendEmailVerification(cred.user);
        return { status: 'verification_sent', email: cleanEmail };
      } catch {
        return { status: 'existing_account', email: cleanEmail };
      }
    }
    throw err;
  }
}

export async function resendCurrentUserVerificationEmail(): Promise<void> {
  const auth = getClientAuth();
  if (!auth?.currentUser) {
    throw new Error('Please enter your email and send a verification link first.');
  }
  await sendEmailVerification(auth.currentUser);
}

export async function sendFirebasePasswordResetEmailForExisting(email: string): Promise<void> {
  const auth = getClientAuth();
  if (!auth) {
    throw new Error('Email verification is not configured on this deployment yet. Please contact the Library Admin.');
  }
  await sendPasswordResetEmail(auth, email.trim().toLowerCase());
}

export async function checkEmailVerifiedAndGetToken(): Promise<{
  verified: boolean;
  idToken?: string;
  email?: string;
}> {
  const auth = getClientAuth();
  if (!auth?.currentUser) {
    return { verified: false };
  }
  await auth.currentUser.reload();
  if (!auth.currentUser.emailVerified) {
    return { verified: false, email: auth.currentUser.email || '' };
  }
  const idToken = await auth.currentUser.getIdToken(true);
  return {
    verified: true,
    idToken,
    email: (auth.currentUser.email || '').trim().toLowerCase(),
  };
}

export async function signOutFirebaseQuietly(): Promise<void> {
  const auth = getClientAuth();
  if (!auth) return;
  try {
    await signOut(auth);
  } catch {
    // ignore cleanup errors
  }
}
