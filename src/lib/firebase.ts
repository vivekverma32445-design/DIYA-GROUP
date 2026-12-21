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
      return 'Firebase Auth provider abhi Console me enable nahi hai. Admin Firebase Console → Authentication → Sign-in method me Google aur Email/Password enable karein.';
    case 'auth/unauthorized-domain':
      return 'Ye domain Firebase Console → Authentication → Settings → Authorized domains me add nahi hai.';
    case 'auth/popup-blocked':
      return 'Browser ne Google popup block kar diya. Popup allow karein ya niche Email Link option use karein.';
    case 'auth/popup-closed-by-user':
      return 'Google verification popup band ho gaya. Kripya dubara try karein.';
    case 'auth/invalid-email':
      return 'Kripya sahi Email / Gmail address enter karein.';
    case 'auth/too-many-requests':
      return 'Bahut zyada attempts ho gaye hain. Kripya kuch minute baad dubara try karein.';
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'Ye Email pehle se Firebase par registered hai. Kripya "Verify with Google (1-Tap)" use karein ya "Reset Link bhejein" click karein.';
    case 'auth/network-request-failed':
      return 'Internet connection check karein aur dubara koshish karein.';
    default:
      return err instanceof Error ? err.message : 'Email verification failed.';
  }
}

export async function verifyGoogleEmailForReset(): Promise<{ idToken: string; email: string }> {
  const auth = getClientAuth();
  if (!auth) {
    throw new Error(
      'Firebase Web Auth configured nahi hai (VITE_FIREBASE_* keys missing). Kripya Admin se sampark karein.'
    );
  }
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const cred = await signInWithPopup(auth, provider);
  const email = (cred.user.email || '').trim().toLowerCase();
  if (!cred.user.emailVerified || !email) {
    throw new Error('Google account email verified nahi mila.');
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
    throw new Error(
      'Firebase Web Auth configured nahi hai (VITE_FIREBASE_* keys missing). Kripya Admin se sampark karein.'
    );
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
    throw new Error('Pehle upar Email daal kar verification link bhejein.');
  }
  await sendEmailVerification(auth.currentUser);
}

export async function sendFirebasePasswordResetEmailForExisting(email: string): Promise<void> {
  const auth = getClientAuth();
  if (!auth) {
    throw new Error(
      'Firebase Web Auth configured nahi hai (VITE_FIREBASE_* keys missing). Kripya Admin se sampark karein.'
    );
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
