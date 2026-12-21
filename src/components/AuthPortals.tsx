import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  MonitorSmartphone,
  Phone,
  RefreshCw,
  ShieldCheck,
  User,
  UserPlus,
  X,
} from 'lucide-react';
import { apiRequest, evaluatePasswordStrength } from '../lib/api';
import {
  checkEmailVerifiedAndGetToken,
  formatFirebaseAuthError,
  isClientFirebaseConfigured,
  resendCurrentUserVerificationEmail,
  sendFirebasePasswordResetEmailForExisting,
  signOutFirebaseQuietly,
  startEmailLinkVerificationForReset,
  verifyGoogleEmailForReset,
} from '../lib/firebase';
import { getSavedAuthTab, saveAuthTab } from '../lib/appState';
import { useBackStep } from '../lib/backNavigation';
import type {
  AdminPanelScope,
  CyberCafeSettings,
  Gender,
  LibrarySettings,
  PublicUser,
  Shift,
} from '../types';
import { BrandLogo, CYBER_CAFE_LOGO_URL, SAMRAT_CLUB_LOGO_URL } from './BrandLogo';
import { PublicGallerySection, SectionSocialLinks } from './GalleryAndSocial';

interface StudentAuthProps {
  settings: LibrarySettings;
  cafeSettings?: CyberCafeSettings;
  shifts?: Shift[];
  onBack: () => void;
  onLoginSuccess: (token: string, user: PublicUser) => void;
}

export const StudentAuthScreen: React.FC<StudentAuthProps> = ({
  settings,
  cafeSettings,
  onBack,
  onLoginSuccess,
}) => {
  const [authTab, setAuthTab] = useState<'login' | 'register'>(() => getSavedAuthTab());

  // Login State
  const [mobile, setMobile] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Register State
  const [regName, setRegName] = useState('');
  const [regMobile, setRegMobile] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regGender, setRegGender] = useState<Gender>('Male');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');
  const [showRegPass, setShowRegPass] = useState(false);
  const [showRegConfirmPass, setShowRegConfirmPass] = useState(false);
  const [regLoading, setRegLoading] = useState(false);
  const [regError, setRegError] = useState('');
  const [regVerifyStep, setRegVerifyStep] = useState<'idle' | 'link_sent' | 'existing_user' | 'verified'>('idle');
  const [regVerifiedEmail, setRegVerifiedEmail] = useState('');
  const [regVerifiedToken, setRegVerifiedToken] = useState('');
  const [regVerifyLoading, setRegVerifyLoading] = useState(false);
  const [regVerifyMsg, setRegVerifyMsg] = useState('');
  const [regVerifyErr, setRegVerifyErr] = useState('');
  const [regResendCooldown, setRegResendCooldown] = useState(0);
  const regPassRules = evaluatePasswordStrength(regPassword);

  // Forgot Password Modal
  const [forgotOpen, setForgotOpen] = useState(false);

  useEffect(() => {
    saveAuthTab(authTab);
  }, [authTab]);

  useBackStep(
    authTab === 'register',
    () => setAuthTab('login'),
    30,
    'student-auth-register-tab'
  );
  useBackStep(forgotOpen, () => closeForgotModal(), 40, 'forgot-password-modal');
  const [forgotMobile, setForgotMobile] = useState('');
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotNewPass, setForgotNewPass] = useState('');
  const [forgotConfirmPass, setForgotConfirmPass] = useState('');
  const [showForgotPass, setShowForgotPass] = useState(false);
  const [showForgotConfirm, setShowForgotConfirm] = useState(false);
  const [forgotMsg, setForgotMsg] = useState('');
  const [forgotErr, setForgotErr] = useState('');
  const [forgotLoading, setForgotLoading] = useState(false);
  const [emailVerifyStep, setEmailVerifyStep] = useState<'choose' | 'link_sent' | 'existing_user' | 'google_verified'>('choose');
  const [verifiedEmailAddr, setVerifiedEmailAddr] = useState('');
  const [verifiedIdToken, setVerifiedIdToken] = useState('');
  const [needsMobileDisambig, setNeedsMobileDisambig] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const forgotPassRules = evaluatePasswordStrength(forgotNewPass);
  const passwordResetMode = settings.passwordResetMode || 'email';

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = window.setInterval(() => {
      setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(t);
  }, [resendCooldown]);

  useEffect(() => {
    if (regResendCooldown <= 0) return;
    const t = window.setInterval(() => {
      setRegResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(t);
  }, [regResendCooldown]);

  const isRegEmailVerified = Boolean(
    regVerifiedToken &&
      regVerifiedEmail &&
      regVerifiedEmail === regEmail.trim().toLowerCase()
  );

  const resetRegEmailVerification = () => {
    setRegVerifyStep('idle');
    setRegVerifiedEmail('');
    setRegVerifiedToken('');
    setRegVerifyMsg('');
    setRegVerifyErr('');
    setRegResendCooldown(0);
    void signOutFirebaseQuietly();
  };

  const handleRegGoogleVerify = async () => {
    setRegVerifyErr('');
    setRegVerifyMsg('');
    setRegError('');
    setRegVerifyLoading(true);
    try {
      const { idToken, email } = await verifyGoogleEmailForReset();
      setRegEmail(email);
      setRegVerifiedEmail(email);
      setRegVerifiedToken(idToken);
      setRegVerifyStep('verified');
      setRegVerifyMsg(`Email verified via Google (${email}).`);
    } catch (err) {
      setRegVerifyErr(formatFirebaseAuthError(err));
    } finally {
      setRegVerifyLoading(false);
    }
  };

  const handleRegSendVerificationLink = async () => {
    setRegVerifyErr('');
    setRegVerifyMsg('');
    setRegError('');
    const cleanEmail = regEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setRegVerifyErr('Please enter a valid Gmail / Email address first.');
      return;
    }
    if (!regPassRules.valid) {
      setRegVerifyErr('Please create a strong password below before sending the verification link.');
      return;
    }
    setRegVerifyLoading(true);
    try {
      const out = await startEmailLinkVerificationForReset(cleanEmail, regPassword);
      if (out.status === 'already_verified' && out.idToken) {
        setRegVerifiedEmail(out.email);
        setRegVerifiedToken(out.idToken);
        setRegVerifyStep('verified');
        setRegVerifyMsg(`Email already verified (${out.email}).`);
      } else if (out.status === 'existing_account') {
        setRegVerifyStep('existing_user');
        setRegVerifyErr(
          'This email is already in Firebase Auth. Tap "Verify with Google (1-Tap)" above or send a reset link.'
        );
      } else {
        setRegVerifiedEmail(out.email);
        setRegVerifyStep('link_sent');
        setRegResendCooldown(60);
        setRegVerifyMsg(
          `Verification link sent to ${out.email}. Check Inbox and Spam / Promotions folder, then tap "I Have Verified My Email".`
        );
      }
    } catch (err) {
      setRegVerifyErr(formatFirebaseAuthError(err));
    } finally {
      setRegVerifyLoading(false);
    }
  };

  const handleRegCheckVerified = async () => {
    setRegVerifyErr('');
    setRegVerifyMsg('');
    setRegVerifyLoading(true);
    try {
      const res = await checkEmailVerifiedAndGetToken();
      if (!res.verified || !res.idToken || !res.email) {
        setRegVerifyErr(
          'Email is not verified yet. Open the link from your Inbox / Spam folder, then tap this button again.'
        );
        return;
      }
      setRegEmail(res.email);
      setRegVerifiedEmail(res.email);
      setRegVerifiedToken(res.idToken);
      setRegVerifyStep('verified');
      setRegVerifyMsg(`Email verified (${res.email}). You can now register.`);
    } catch (err) {
      setRegVerifyErr(formatFirebaseAuthError(err));
    } finally {
      setRegVerifyLoading(false);
    }
  };

  const handleRegResendLink = async () => {
    if (regResendCooldown > 0) return;
    setRegVerifyErr('');
    setRegVerifyLoading(true);
    try {
      await resendCurrentUserVerificationEmail();
      setRegResendCooldown(60);
      setRegVerifyMsg('Verification link re-sent. Please check your Inbox and Spam folder.');
    } catch (err) {
      setRegVerifyErr(formatFirebaseAuthError(err));
    } finally {
      setRegVerifyLoading(false);
    }
  };

  const handleRegSendResetLink = async () => {
    setRegVerifyErr('');
    setRegVerifyLoading(true);
    try {
      await sendFirebasePasswordResetEmailForExisting(regEmail);
      setRegResendCooldown(60);
      setRegVerifyMsg(
        `Password link sent to ${regEmail.trim()}. After setting it via email, enter that same password below and tap Verify, or use "Verify with Google (1-Tap)".`
      );
      setRegVerifyStep('idle');
    } catch (err) {
      setRegVerifyErr(formatFirebaseAuthError(err));
    } finally {
      setRegVerifyLoading(false);
    }
  };

  const resetForgotModalState = () => {
    setForgotErr('');
    setForgotMsg('');
    setForgotLoading(false);
    setEmailVerifyStep('choose');
    setVerifiedEmailAddr('');
    setVerifiedIdToken('');
    setNeedsMobileDisambig(false);
    setResendCooldown(0);
  };

  const closeForgotModal = () => {
    setForgotOpen(false);
    resetForgotModalState();
    void signOutFirebaseQuietly();
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: PublicUser }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ mobile, password, role: 'student' }),
      });
      onLoginSuccess(res.token, res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setRegError('');

    if (!regName.trim() || regName.trim().length < 2) {
      setRegError('Please enter your full name.');
      return;
    }
    if (!/^\d{10}$/.test(regMobile)) {
      setRegError('Please enter a valid 10-digit mobile number.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(regEmail.trim())) {
      setRegError('Please enter a valid Gmail / Email address.');
      return;
    }
    if (!regPassRules.valid) {
      setRegError(
        'Password must meet all Required Password Standards (8+ chars, uppercase, lowercase, number, special character).'
      );
      return;
    }
    if (regPassword !== regConfirmPassword) {
      setRegError('Password and Confirm Password do not match.');
      return;
    }
    if (passwordResetMode !== 'admin' && isClientFirebaseConfigured && !isRegEmailVerified) {
      setRegError('Please verify your Gmail / Email address before creating your account.');
      return;
    }

    setRegLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: PublicUser }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          fullName: regName.trim(),
          mobile: regMobile,
          email: regEmail.trim(),
          gender: regGender,
          password: regPassword,
          confirmPassword: regConfirmPassword,
          ...(isRegEmailVerified ? { firebaseIdToken: regVerifiedToken } : {}),
        }),
      });
      void signOutFirebaseQuietly();
      onLoginSuccess(res.token, res.user);
    } catch (err) {
      setRegError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setRegLoading(false);
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setForgotErr('');
    setForgotMsg('');
    if (!/^\d{10}$/.test(forgotMobile)) {
      setForgotErr('Please enter your 10-digit registered mobile number.');
      return;
    }
    if (!forgotPassRules.valid) {
      setForgotErr('New password must meet all Required Password Standards.');
      return;
    }
    if (forgotNewPass !== forgotConfirmPass) {
      setForgotErr('New Password and Confirm Password do not match.');
      return;
    }
    try {
      const res = await apiRequest<{ message: string }>('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ mobile: forgotMobile, newPassword: forgotNewPass }),
      });
      setForgotMsg(res.message);
      setForgotNewPass('');
      setForgotConfirmPass('');
    } catch (err) {
      setForgotErr(err instanceof Error ? err.message : 'Failed to submit request.');
    }
  };

  const completeVerifiedEmailPasswordReset = async (token: string, desiredPass: string) => {
    const res = await apiRequest<{
      ok: boolean;
      message: string;
      mobile?: string;
    }>('/api/auth/forgot-password/complete-email-reset', {
      method: 'POST',
      body: JSON.stringify({
        firebaseIdToken: token,
        newPassword: desiredPass,
        mobile: forgotMobile.trim() || undefined,
      }),
    });
    if (res.mobile) setMobile(res.mobile);
    setForgotMsg(res.message);
    setForgotNewPass('');
    setForgotConfirmPass('');
    setNeedsMobileDisambig(false);
    setVerifiedIdToken('');
    setEmailVerifyStep('choose');
    void signOutFirebaseQuietly();
  };

  const handleGoogleVerify = async () => {
    setForgotErr('');
    setForgotMsg('');
    setForgotLoading(true);
    try {
      const { idToken, email } = await verifyGoogleEmailForReset();
      setVerifiedIdToken(idToken);
      setVerifiedEmailAddr(email);
      setForgotEmail(email);
      setEmailVerifyStep('google_verified');
      setForgotMsg(`Google email verified (${email}). Now set your new password below.`);
    } catch (err) {
      setForgotErr(formatFirebaseAuthError(err));
    } finally {
      setForgotLoading(false);
    }
  };

  const handleGoogleFinalReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setForgotErr('');
    setForgotMsg('');
    if (!verifiedIdToken) {
      setForgotErr('Please verify your Google email first.');
      return;
    }
    if (!forgotPassRules.valid) {
      setForgotErr('New password must meet all Required Password Standards.');
      return;
    }
    if (forgotNewPass !== forgotConfirmPass) {
      setForgotErr('New Password and Confirm Password do not match.');
      return;
    }
    if (needsMobileDisambig && !/^\d{10}$/.test(forgotMobile)) {
      setForgotErr('Please enter your 10-digit registered mobile number.');
      return;
    }
    setForgotLoading(true);
    try {
      await completeVerifiedEmailPasswordReset(verifiedIdToken, forgotNewPass);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to update password.';
      if (msg.toLowerCase().includes('multiple student accounts')) {
        setNeedsMobileDisambig(true);
      }
      setForgotErr(msg);
    } finally {
      setForgotLoading(false);
    }
  };

  const handleSendEmailVerification = async (e: React.FormEvent) => {
    e.preventDefault();
    setForgotErr('');
    setForgotMsg('');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(forgotEmail.trim())) {
      setForgotErr('Please enter your registered Gmail / Email address.');
      return;
    }
    if (!forgotPassRules.valid) {
      setForgotErr('New password must meet all Required Password Standards.');
      return;
    }
    if (forgotNewPass !== forgotConfirmPass) {
      setForgotErr('New Password and Confirm Password do not match.');
      return;
    }
    setForgotLoading(true);
    try {
      const out = await startEmailLinkVerificationForReset(forgotEmail, forgotNewPass);
      if (out.status === 'already_verified' && out.idToken) {
        await completeVerifiedEmailPasswordReset(out.idToken, forgotNewPass);
      } else if (out.status === 'existing_account') {
        setEmailVerifyStep('existing_user');
        setForgotErr(
          'This email is already registered in Firebase Auth. Use "Verify with Google (1-Tap)" above or click "Send Reset Link" below.'
        );
      } else {
        setVerifiedEmailAddr(out.email);
        setEmailVerifyStep('link_sent');
        setResendCooldown(60);
        setForgotMsg(
          `Verification link sent to ${out.email}. Check your Inbox and Spam / Promotions folder.`
        );
      }
    } catch (err) {
      setForgotErr(formatFirebaseAuthError(err));
    } finally {
      setForgotLoading(false);
    }
  };

  const handleCheckEmailVerified = async () => {
    setForgotErr('');
    setForgotMsg('');
    setForgotLoading(true);
    try {
      const res = await checkEmailVerifiedAndGetToken();
      if (!res.verified || !res.idToken) {
        setForgotErr(
          'Email is not verified yet. Open the verification link from your Inbox / Spam folder, then tap this button again.'
        );
        return;
      }
      await completeVerifiedEmailPasswordReset(res.idToken, forgotNewPass);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Verification check failed.';
      if (msg.toLowerCase().includes('multiple student accounts')) {
        setNeedsMobileDisambig(true);
      }
      setForgotErr(msg);
    } finally {
      setForgotLoading(false);
    }
  };

  const handleResendVerification = async () => {
    if (resendCooldown > 0) return;
    setForgotErr('');
    setForgotLoading(true);
    try {
      await resendCurrentUserVerificationEmail();
      setResendCooldown(60);
      setForgotMsg('Verification link re-sent. Please check your Inbox and Spam folder.');
    } catch (err) {
      setForgotErr(formatFirebaseAuthError(err));
    } finally {
      setForgotLoading(false);
    }
  };

  const handleSendExistingResetLink = async () => {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(forgotEmail.trim())) {
      setForgotErr('Please enter a valid email address.');
      return;
    }
    setForgotErr('');
    setForgotLoading(true);
    try {
      await sendFirebasePasswordResetEmailForExisting(forgotEmail);
      setResendCooldown(60);
      setForgotMsg(
        `Reset link sent to ${forgotEmail.trim()}. Set your password via that email link, then enter the same password below and tap "Send Verification Link" — or simply use "Verify with Google (1-Tap)".`
      );
      setEmailVerifyStep('choose');
    } catch (err) {
      setForgotErr(formatFirebaseAuthError(err));
    } finally {
      setForgotLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7FAF8] dark:bg-[#0B120E] flex flex-col justify-center py-8 px-4">
      <div className="max-w-md w-full mx-auto">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 dark:text-slate-300 hover:text-[#0B4F28] mb-6 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Portals
        </button>

        <div className="rounded-3xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-6 sm:p-8 shadow-sm">
          <div className="text-center mb-5">
            <div className="flex justify-center mb-3">
              <BrandLogo customLogoUrl={settings.customLogoUrl} size="lg" />
            </div>
            <h1 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">
              {authTab === 'login' ? 'Student Portal Login' : 'Create Student Account'}
            </h1>
            <p className="text-xs font-semibold text-[#135D33] dark:text-emerald-400 mt-1">
              {settings.libraryName} · Self-Study Center
            </p>
          </div>

          {/* Login / Register Switcher */}
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-[#F7FAF8] dark:bg-slate-800 border border-[#DCE8DF] dark:border-slate-700 mb-6">
            <button
              type="button"
              onClick={() => {
                setAuthTab('login');
                setError('');
              }}
              className={`py-2.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                authTab === 'login'
                  ? 'bg-[#0B4F28] text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Login
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthTab('register');
                setRegError('');
              }}
              className={`py-2.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                authTab === 'register'
                  ? 'bg-[#0B4F28] text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Register
            </button>
          </div>

          {authTab === 'login' ? (
            <div>
              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Mobile Number or Student Login ID
                  </label>
                  <div className="relative flex items-center">
                    <User className="w-4 h-4 text-slate-400 absolute left-3.5" />
                    <input
                      type="text"
                      required
                      maxLength={32}
                      value={mobile}
                      onChange={(e) => setMobile(e.target.value.trimStart())}
                      placeholder="10-digit mobile or Student ID (e.g. VDL-2026-1001)"
                      className="w-full pl-10 pr-4 py-3 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-mono-num text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0B4F28]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter password"
                      className="w-full pl-10 pr-10 py-3 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0B4F28]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((s) => !s)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                      aria-label="Toggle password"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  <div className="flex justify-end mt-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setForgotOpen(true);
                        setForgotMsg('');
                        setForgotErr('');
                      }}
                      className="text-xs font-semibold text-[#0B4F28] dark:text-emerald-400 hover:underline cursor-pointer"
                    >
                      Forgot Password?
                    </button>
                  </div>
                </div>

                {error && (
                  <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-xs font-medium text-red-700 dark:text-red-300">
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3.5 rounded-xl bg-[#0B4F28] hover:bg-[#135D33] text-white font-semibold text-sm transition-colors cursor-pointer disabled:opacity-60"
                >
                  {loading ? 'Signing in...' : 'Login'}
                </button>
              </form>

              <p className="mt-4 text-center text-xs text-slate-500 dark:text-slate-400">
                New here?{' '}
                <button
                  type="button"
                  onClick={() => setAuthTab('register')}
                  className="font-bold text-[#0B4F28] dark:text-emerald-400 hover:underline cursor-pointer"
                >
                  Register Account First
                </button>
              </p>

              {/* Sample Student Quick-Fill Helper */}
              <div className="mt-4 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
                <span className="font-mono-num truncate">Sample: 9876543210 / Student@123</span>
                <button
                  type="button"
                  onClick={() => {
                    setMobile('9876543210');
                    setPassword('Student@123');
                  }}
                  className="font-semibold text-[#0B4F28] dark:text-emerald-400 hover:underline shrink-0 cursor-pointer"
                >
                  Fill
                </button>
              </div>
              </div>
            ) : (
              <form
                onSubmit={handleRegister}
                className="space-y-3.5"
              >
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Full Name *
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={regName}
                    onChange={(e) => setRegName(e.target.value)}
                    placeholder="Enter your full name"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0B4F28]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Mobile Number *
                </label>
                <div className="relative flex items-center">
                  <Phone className="w-4 h-4 text-slate-400 absolute left-3.5" />
                  <span className="absolute left-10 text-sm font-semibold text-slate-500">+91</span>
                  <input
                    type="tel"
                    required
                    maxLength={10}
                    value={regMobile}
                    onChange={(e) => setRegMobile(e.target.value.replace(/\D/g, '').slice(0, 10))}
                    placeholder="10-digit mobile number"
                    className="w-full pl-18 pr-4 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-mono-num text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0B4F28]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Gmail / Email *
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    value={regEmail}
                    onChange={(e) => {
                      const next = e.target.value;
                      setRegEmail(next);
                      if (
                        regVerifiedEmail &&
                        next.trim().toLowerCase() !== regVerifiedEmail
                      ) {
                        resetRegEmailVerification();
                      }
                    }}
                    placeholder="yourname@gmail.com"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0B4F28]"
                  />
                </div>

                {/* Inline Email Verification for Registration */}
                {passwordResetMode !== 'admin' && (
                  <div className="mt-2.5">
                    {isRegEmailVerified ? (
                      <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[#EAF7EF] dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-[#0B4F28] dark:text-emerald-200">
                        <span className="flex items-center gap-1.5 font-semibold truncate">
                          <CheckCircle2 className="w-4 h-4 shrink-0" />
                          Verified: {regVerifiedEmail}
                        </span>
                        <button
                          type="button"
                          onClick={resetRegEmailVerification}
                          className="text-[11px] font-bold underline shrink-0 cursor-pointer"
                        >
                          Change
                        </button>
                      </div>
                    ) : !isClientFirebaseConfigured ? (
                      <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-[11px] text-amber-800 dark:text-amber-200">
                        Email verification is not active on this domain yet. You can still complete registration now.
                      </div>
                    ) : regVerifyStep === 'link_sent' ? (
                      <div className="p-3 rounded-xl bg-[#EAF7EF] dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 space-y-2 text-xs">
                        <p className="text-[#0B4F28] dark:text-emerald-200 font-semibold">
                          Verification link sent to {regVerifiedEmail}. Check Inbox &amp; Spam folder.
                        </p>
                        {regVerifyErr && (
                          <p className="text-[11px] font-semibold text-red-600 dark:text-red-300">
                            {regVerifyErr}
                          </p>
                        )}
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            disabled={regVerifyLoading}
                            onClick={handleRegCheckVerified}
                            className="flex-1 py-2 px-3 rounded-lg bg-[#0B4F28] hover:bg-[#135D33] disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            {regVerifyLoading ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            )}
                            I Have Verified My Email
                          </button>
                          <button
                            type="button"
                            disabled={regResendCooldown > 0 || regVerifyLoading}
                            onClick={handleRegResendLink}
                            className="py-2 px-2.5 rounded-lg border border-emerald-300 dark:border-emerald-700 text-[#0B4F28] dark:text-emerald-300 text-[11px] font-semibold disabled:opacity-50 cursor-pointer"
                          >
                            {regResendCooldown > 0 ? `Resend (${regResendCooldown}s)` : 'Resend'}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="p-3 rounded-xl bg-[#F7FAF8] dark:bg-slate-800/50 border border-[#DCE8DF] dark:border-slate-700 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                            Verify Email Before Registering
                          </span>
                          <span className="text-[10px] font-semibold text-[#0B4F28] dark:text-emerald-400">
                            Required
                          </span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <button
                            type="button"
                            disabled={regVerifyLoading}
                            onClick={handleRegGoogleVerify}
                            className="py-2 px-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 hover:border-[#0B4F28] text-slate-800 dark:text-white text-[11px] font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                          >
                            {regVerifyLoading ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0B4F28]" />
                            ) : (
                              <ShieldCheck className="w-3.5 h-3.5 text-[#0B4F28]" />
                            )}
                            Verify with Google
                          </button>
                          <button
                            type="button"
                            disabled={regVerifyLoading}
                            onClick={handleRegSendVerificationLink}
                            className="py-2 px-3 rounded-lg bg-[#0B4F28] hover:bg-[#135D33] text-white text-[11px] font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                          >
                            <Mail className="w-3.5 h-3.5" />
                            Send Email Link
                          </button>
                        </div>
                        {regVerifyStep === 'existing_user' && (
                          <button
                            type="button"
                            disabled={regVerifyLoading}
                            onClick={handleRegSendResetLink}
                            className="w-full py-1.5 px-3 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200 text-[11px] font-semibold cursor-pointer"
                          >
                            Send Firebase Reset Link
                          </button>
                        )}
                        {regVerifyErr && (
                          <p className="text-[11px] font-semibold text-red-600 dark:text-red-300">
                            {regVerifyErr}
                          </p>
                        )}
                        {regVerifyMsg && (
                          <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                            {regVerifyMsg}
                          </p>
                        )}
                        <p className="text-[10px] text-slate-500 dark:text-slate-400">
                          For Email Link, enter your password below first. Google 1-Tap works instantly.
                        </p>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Gender *
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  {(['Male', 'Female'] as const).map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => setRegGender(g)}
                      className={`py-2.5 px-3 rounded-xl text-sm font-semibold border transition-colors cursor-pointer ${
                        regGender === g
                          ? 'bg-[#0B4F28] border-[#0B4F28] text-white'
                          : 'bg-[#F7FAF8] dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {g}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Password *
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type={showRegPass ? 'text' : 'password'}
                    required
                    minLength={8}
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                    placeholder="Create strong password (min 8 chars)"
                    className="w-full pl-10 pr-10 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0B4F28]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowRegPass((s) => !s)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    aria-label="Toggle password"
                  >
                    {showRegPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-[#F7FAF8] dark:bg-slate-800/40 border border-[#DCE8DF] dark:border-slate-700 text-xs space-y-1.5">
                <p className="font-bold text-slate-800 dark:text-slate-200 mb-1">
                  Required Password Standards
                </p>
                {[
                  { ok: regPassRules.len, label: 'Minimum 8 characters' },
                  { ok: regPassRules.upper, label: 'At least one uppercase letter (A-Z)' },
                  { ok: regPassRules.lower, label: 'At least one lowercase letter (a-z)' },
                  { ok: regPassRules.num, label: 'At least one number (0-9)' },
                  { ok: regPassRules.special, label: 'At least one special character (!@#$%^&*...)' },
                ].map((r) => (
                  <div
                    key={r.label}
                    className={`flex items-center gap-2 ${
                      r.ok ? 'text-emerald-700 dark:text-emerald-400 font-semibold' : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span>{r.label}</span>
                  </div>
                ))}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Confirm Password *
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type={showRegConfirmPass ? 'text' : 'password'}
                    required
                    minLength={8}
                    value={regConfirmPassword}
                    onChange={(e) => setRegConfirmPassword(e.target.value)}
                    placeholder="Re-enter password to confirm"
                    className="w-full pl-10 pr-10 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0B4F28]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowRegConfirmPass((s) => !s)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    aria-label="Toggle confirm password"
                  >
                    {showRegConfirmPass ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              {regError && (
                <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-xs font-medium text-red-700 dark:text-red-300">
                  {regError}
                </div>
              )}

              <button
                type="submit"
                disabled={regLoading}
                className="w-full py-3.5 rounded-xl bg-[#0B4F28] hover:bg-[#135D33] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
              >
                <UserPlus className="w-4 h-4" />
                {regLoading ? 'Creating Account...' : 'Register & Enter App'}
              </button>

              <p className="text-center text-[11px] text-slate-500 dark:text-slate-400">
                After registering, tap <strong>Register for Admission</strong> on the Home screen to scan the Library QR and apply for a seat.
              </p>
              </form>
            )}
        </div>

        {/* Library Official Visiting Card (if uploaded by Admin) */}
        {settings.visitingCardUrl && (
          <div className="mt-5 rounded-3xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-4 shadow-xs">
            <p className="text-xs font-bold text-[#0B4F28] dark:text-emerald-400 mb-2">
              Official Library Visiting Card
            </p>
            <img
              src={settings.visitingCardUrl}
              alt="Official Library Visiting Card"
              className="w-full rounded-2xl border border-slate-200 dark:border-slate-700 object-contain max-h-64 bg-slate-50 dark:bg-slate-950"
            />
          </div>
        )}

        {/* Library Social Links (Empty links auto-hidden) */}
        <div className="mt-4 flex justify-center">
          <SectionSocialLinks
            links={{
              youtube: settings.socialYoutube,
              twitter: settings.socialTwitter,
              facebook: settings.socialFacebook,
              instagram: settings.socialInstagram,
              telegram: settings.socialTelegram,
              whatsapp: settings.socialWhatsapp,
            }}
          />
        </div>
      </div>

      {/* Pre-Login Gallery (Library & All Sections) */}
      <div className="max-w-4xl w-full mx-auto mt-8">
        <PublicGallerySection
          libraryGallery={settings.libraryGallery}
          cafeGallery={cafeSettings?.cafeGallery}
          sacGallery={cafeSettings?.sacGallery}
          defaultCategory="library"
          title="Library & Campus Gallery"
        />
      </div>

      <AnimatePresence>
        {forgotOpen && (
          <motion.div
            key="forgot-password-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={closeForgotModal}
            className="fixed inset-0 z-[90] bg-black/65 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <motion.div
              key="forgot-password-card"
              initial={{ opacity: 0, scale: 0.92, y: 18 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 12 }}
              transition={{ type: 'spring', stiffness: 380, damping: 28 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full max-h-[90vh] overflow-y-auto p-6 shadow-2xl border border-slate-200 dark:border-slate-800"
            >
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  {passwordResetMode === 'admin'
                    ? 'Request Password Reset'
                    : 'Reset Password via Email'}
                </h3>
                <button
                  type="button"
                  onClick={closeForgotModal}
                  className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {passwordResetMode === 'admin' ? (
                <>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
                    Enter your registered mobile and desired new password. Your request goes to the Admin Password Requests tab — your password updates only when Admin approves it.
                  </p>
                  <form onSubmit={handleForgotSubmit} className="space-y-3">
                    <input
                      type="tel"
                      required
                      maxLength={10}
                      value={forgotMobile}
                      onChange={(e) => setForgotMobile(e.target.value.replace(/\D/g, '').slice(0, 10))}
                      placeholder="10-digit registered mobile"
                      className="w-full px-4 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-mono-num"
                    />
                    <div className="relative">
                      <input
                        type={showForgotPass ? 'text' : 'password'}
                        required
                        minLength={8}
                        value={forgotNewPass}
                        onChange={(e) => setForgotNewPass(e.target.value)}
                        placeholder="New strong password (min 8 chars)"
                        className="w-full pl-4 pr-10 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
                      />
                      <button
                        type="button"
                        onClick={() => setShowForgotPass((s) => !s)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                        aria-label="Toggle new password"
                      >
                        {showForgotPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                    <div className="p-3 rounded-2xl bg-[#F7FAF8] dark:bg-slate-800/40 border border-[#DCE8DF] dark:border-slate-700 text-[11px] space-y-1">
                      <p className="font-bold text-slate-800 dark:text-slate-200">Required Password Standards</p>
                      {[
                        { ok: forgotPassRules.len, label: 'Minimum 8 characters' },
                        { ok: forgotPassRules.upper, label: 'At least one uppercase letter (A-Z)' },
                        { ok: forgotPassRules.lower, label: 'At least one lowercase letter (a-z)' },
                        { ok: forgotPassRules.num, label: 'At least one number (0-9)' },
                        { ok: forgotPassRules.special, label: 'At least one special character (!@#$%^&*...)' },
                      ].map((r) => (
                        <div
                          key={r.label}
                          className={`flex items-center gap-1.5 ${
                            r.ok ? 'text-emerald-700 dark:text-emerald-400 font-semibold' : 'text-slate-500'
                          }`}
                        >
                          <CheckCircle2 className="w-3 h-3 shrink-0" />
                          <span>{r.label}</span>
                        </div>
                      ))}
                    </div>
                    <div className="relative">
                      <input
                        type={showForgotConfirm ? 'text' : 'password'}
                        required
                        minLength={8}
                        value={forgotConfirmPass}
                        onChange={(e) => setForgotConfirmPass(e.target.value)}
                        placeholder="Confirm new password"
                        className="w-full pl-4 pr-10 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
                      />
                      <button
                        type="button"
                        onClick={() => setShowForgotConfirm((s) => !s)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                        aria-label="Toggle confirm password"
                      >
                        {showForgotConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                    {forgotErr && (
                      <p className="text-xs font-semibold text-red-600 bg-red-50 dark:bg-red-950/40 p-2.5 rounded-xl">
                        {forgotErr}
                      </p>
                    )}
                    {forgotMsg && (
                      <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 p-2.5 rounded-xl">
                        {forgotMsg}
                      </p>
                    )}
                    <button
                      type="submit"
                      className="w-full py-2.5 rounded-xl bg-[#0B4F28] hover:bg-[#135D33] text-white text-sm font-semibold cursor-pointer"
                    >
                      Send Request to Admin
                    </button>
                  </form>
                </>
              ) : (
                <div className="space-y-3.5">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Verify your registered Gmail / Email to reset your password instantly without waiting for Admin approval.
                  </p>

                  {!isClientFirebaseConfigured && (
                    <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-200">
                      Email verification is not configured on this website yet. Please contact the Library Admin (Admin can also enable Admin Approval backup mode from the Admin Panel).
                    </div>
                  )}

                  {emailVerifyStep === 'google_verified' ? (
                    <form onSubmit={handleGoogleFinalReset} className="space-y-3">
                      <div className="p-3 rounded-xl bg-[#EAF7EF] dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-[#0B4F28] dark:text-emerald-200 flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                        <span className="truncate font-semibold">Verified: {verifiedEmailAddr}</span>
                      </div>

                      {needsMobileDisambig && (
                        <input
                          type="tel"
                          required
                          maxLength={10}
                          value={forgotMobile}
                          onChange={(e) => setForgotMobile(e.target.value.replace(/\D/g, '').slice(0, 10))}
                          placeholder="10-digit registered mobile"
                          className="w-full px-4 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-mono-num"
                        />
                      )}

                      <div className="relative">
                        <input
                          type={showForgotPass ? 'text' : 'password'}
                          required
                          minLength={8}
                          value={forgotNewPass}
                          onChange={(e) => setForgotNewPass(e.target.value)}
                          placeholder="New strong password (min 8 chars)"
                          className="w-full pl-4 pr-10 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
                        />
                        <button
                          type="button"
                          onClick={() => setShowForgotPass((s) => !s)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                          aria-label="Toggle new password"
                        >
                          {showForgotPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>

                      <div className="p-3 rounded-2xl bg-[#F7FAF8] dark:bg-slate-800/40 border border-[#DCE8DF] dark:border-slate-700 text-[11px] space-y-1">
                        <p className="font-bold text-slate-800 dark:text-slate-200">Required Password Standards</p>
                        {[
                          { ok: forgotPassRules.len, label: 'Minimum 8 characters' },
                          { ok: forgotPassRules.upper, label: 'At least one uppercase letter (A-Z)' },
                          { ok: forgotPassRules.lower, label: 'At least one lowercase letter (a-z)' },
                          { ok: forgotPassRules.num, label: 'At least one number (0-9)' },
                          { ok: forgotPassRules.special, label: 'At least one special character (!@#$%^&*...)' },
                        ].map((r) => (
                          <div
                            key={r.label}
                            className={`flex items-center gap-1.5 ${
                              r.ok ? 'text-emerald-700 dark:text-emerald-400 font-semibold' : 'text-slate-500'
                            }`}
                          >
                            <CheckCircle2 className="w-3 h-3 shrink-0" />
                            <span>{r.label}</span>
                          </div>
                        ))}
                      </div>

                      <div className="relative">
                        <input
                          type={showForgotConfirm ? 'text' : 'password'}
                          required
                          minLength={8}
                          value={forgotConfirmPass}
                          onChange={(e) => setForgotConfirmPass(e.target.value)}
                          placeholder="Confirm new password"
                          className="w-full pl-4 pr-10 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
                        />
                        <button
                          type="button"
                          onClick={() => setShowForgotConfirm((s) => !s)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                          aria-label="Toggle confirm password"
                        >
                          {showForgotConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>

                      {forgotErr && (
                        <p className="text-xs font-semibold text-red-600 bg-red-50 dark:bg-red-950/40 p-2.5 rounded-xl">
                          {forgotErr}
                        </p>
                      )}
                      {forgotMsg && (
                        <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 p-2.5 rounded-xl">
                          {forgotMsg}
                        </p>
                      )}

                      <button
                        type="submit"
                        disabled={forgotLoading}
                        className="w-full py-2.5 rounded-xl bg-[#0B4F28] hover:bg-[#135D33] disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                      >
                        {forgotLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                        Update Password Now
                      </button>
                    </form>
                  ) : emailVerifyStep === 'link_sent' ? (
                    <div className="space-y-3">
                      <div className="p-3.5 rounded-2xl bg-[#EAF7EF] dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-[#0B4F28] dark:text-emerald-200 space-y-1">
                        <p className="font-bold flex items-center gap-1.5">
                          <Mail className="w-4 h-4 shrink-0" />
                          Verification Link Sent!
                        </p>
                        <p>
                          Email: <span className="font-semibold">{verifiedEmailAddr}</span>
                        </p>
                        <p className="text-[11px] opacity-90">
                          Please check your <strong>Inbox</strong> and <strong>Spam / Promotions</strong> folder. After clicking the verification link, tap the button below.
                        </p>
                      </div>

                      {needsMobileDisambig && (
                        <input
                          type="tel"
                          maxLength={10}
                          value={forgotMobile}
                          onChange={(e) => setForgotMobile(e.target.value.replace(/\D/g, '').slice(0, 10))}
                          placeholder="10-digit registered mobile"
                          className="w-full px-4 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-mono-num"
                        />
                      )}

                      {forgotErr && (
                        <p className="text-xs font-semibold text-red-600 bg-red-50 dark:bg-red-950/40 p-2.5 rounded-xl">
                          {forgotErr}
                        </p>
                      )}
                      {forgotMsg && (
                        <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 p-2.5 rounded-xl">
                          {forgotMsg}
                        </p>
                      )}

                      <button
                        type="button"
                        disabled={forgotLoading}
                        onClick={handleCheckEmailVerified}
                        className="w-full py-2.5 rounded-xl bg-[#0B4F28] hover:bg-[#135D33] disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                      >
                        {forgotLoading ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <CheckCircle2 className="w-4 h-4" />
                        )}
                        I Have Verified — Update Password
                      </button>

                      <div className="flex items-center justify-between gap-2 text-xs">
                        <button
                          type="button"
                          disabled={resendCooldown > 0 || forgotLoading}
                          onClick={handleResendVerification}
                          className="inline-flex items-center gap-1 font-semibold text-[#0B4F28] dark:text-emerald-400 disabled:text-slate-400 cursor-pointer"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : 'Resend Link'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEmailVerifyStep('choose');
                            setForgotErr('');
                          }}
                          className="font-semibold text-slate-500 hover:text-slate-700 cursor-pointer"
                        >
                          Change Email
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      {/* Option 1: Instant Google 1-Tap */}
                      <button
                        type="button"
                        disabled={forgotLoading || !isClientFirebaseConfigured}
                        onClick={handleGoogleVerify}
                        className="w-full py-2.5 px-4 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:border-[#0B4F28] disabled:opacity-50 text-slate-800 dark:text-white text-sm font-bold flex items-center justify-center gap-2.5 cursor-pointer shadow-xs"
                      >
                        {forgotLoading ? (
                          <Loader2 className="w-4 h-4 animate-spin text-[#0B4F28]" />
                        ) : (
                          <ShieldCheck className="w-4 h-4 text-[#0B4F28]" />
                        )}
                        Verify with Google (1-Tap — Fastest)
                      </button>

                      {emailVerifyStep === 'existing_user' && (
                        <button
                          type="button"
                          disabled={forgotLoading || !isClientFirebaseConfigured}
                          onClick={handleSendExistingResetLink}
                          className="w-full py-2 px-4 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200 text-xs font-bold cursor-pointer"
                        >
                          Send Firebase Reset Link to {forgotEmail || 'Email'}
                        </button>
                      )}

                      <div className="flex items-center gap-2 text-[11px] text-slate-400">
                        <div className="flex-1 h-px bg-slate-200 dark:bg-slate-800" />
                        <span>OR VERIFY VIA EMAIL LINK</span>
                        <div className="flex-1 h-px bg-slate-200 dark:bg-slate-800" />
                      </div>

                      <form onSubmit={handleSendEmailVerification} className="space-y-3">
                        <input
                          type="email"
                          required
                          value={forgotEmail}
                          onChange={(e) => setForgotEmail(e.target.value)}
                          placeholder="Registered Gmail / Email address"
                          className="w-full px-4 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
                        />
                        {needsMobileDisambig && (
                          <input
                            type="tel"
                            maxLength={10}
                            value={forgotMobile}
                            onChange={(e) => setForgotMobile(e.target.value.replace(/\D/g, '').slice(0, 10))}
                            placeholder="10-digit registered mobile"
                            className="w-full px-4 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-mono-num"
                          />
                        )}
                        <div className="relative">
                          <input
                            type={showForgotPass ? 'text' : 'password'}
                            required
                            minLength={8}
                            value={forgotNewPass}
                            onChange={(e) => setForgotNewPass(e.target.value)}
                            placeholder="New strong password (min 8 chars)"
                            className="w-full pl-4 pr-10 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
                          />
                          <button
                            type="button"
                            onClick={() => setShowForgotPass((s) => !s)}
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                            aria-label="Toggle new password"
                          >
                            {showForgotPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                        <div className="p-3 rounded-2xl bg-[#F7FAF8] dark:bg-slate-800/40 border border-[#DCE8DF] dark:border-slate-700 text-[11px] space-y-1">
                          <p className="font-bold text-slate-800 dark:text-slate-200">Required Password Standards</p>
                          {[
                            { ok: forgotPassRules.len, label: 'Minimum 8 characters' },
                            { ok: forgotPassRules.upper, label: 'At least one uppercase letter (A-Z)' },
                            { ok: forgotPassRules.lower, label: 'At least one lowercase letter (a-z)' },
                            { ok: forgotPassRules.num, label: 'At least one number (0-9)' },
                            { ok: forgotPassRules.special, label: 'At least one special character (!@#$%^&*...)' },
                          ].map((r) => (
                            <div
                              key={r.label}
                              className={`flex items-center gap-1.5 ${
                                r.ok ? 'text-emerald-700 dark:text-emerald-400 font-semibold' : 'text-slate-500'
                              }`}
                            >
                              <CheckCircle2 className="w-3 h-3 shrink-0" />
                              <span>{r.label}</span>
                            </div>
                          ))}
                        </div>
                        <div className="relative">
                          <input
                            type={showForgotConfirm ? 'text' : 'password'}
                            required
                            minLength={8}
                            value={forgotConfirmPass}
                            onChange={(e) => setForgotConfirmPass(e.target.value)}
                            placeholder="Confirm new password"
                            className="w-full pl-4 pr-10 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
                          />
                          <button
                            type="button"
                            onClick={() => setShowForgotConfirm((s) => !s)}
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                            aria-label="Toggle confirm password"
                          >
                            {showForgotConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>

                        {forgotErr && (
                          <p className="text-xs font-semibold text-red-600 bg-red-50 dark:bg-red-950/40 p-2.5 rounded-xl">
                            {forgotErr}
                          </p>
                        )}
                        {forgotMsg && (
                          <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 p-2.5 rounded-xl">
                            {forgotMsg}
                          </p>
                        )}

                        <button
                          type="submit"
                          disabled={forgotLoading || !isClientFirebaseConfigured}
                          className="w-full py-2.5 rounded-xl bg-[#0B4F28] hover:bg-[#135D33] disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                        >
                          {forgotLoading ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <Mail className="w-4 h-4" />
                          )}
                          Send Verification Link
                        </button>
                      </form>
                    </>
                  )}
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

interface AdminAuthScreenProps {
  settings: LibrarySettings;
  panelTarget?: AdminPanelScope;
  onBack: () => void;
  onLoginSuccess: (token: string, user: PublicUser) => void;
}

export const AdminAuthScreen: React.FC<AdminAuthScreenProps> = ({
  settings,
  panelTarget = 'library',
  onBack,
  onLoginSuccess,
}) => {
  const isCafeSac = panelTarget === 'cyber-sac';

  const [mobile, setMobile] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Forgot Password via Master Key (Cyber Cafe & SAC Admin only)
  const [forgotMode, setForgotMode] = useState(false);
  const [masterKey, setMasterKey] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showMasterKey, setShowMasterKey] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [resetLoading, setResetLoading] = useState(false);

  useBackStep(
    forgotMode,
    () => {
      setForgotMode(false);
      setError('');
    },
    25,
    'admin-forgot-password'
  );

  useEffect(() => {
    setError('');
    setSuccessMsg('');
    setMobile('');
    setPassword('');
    setForgotMode(false);
    setMasterKey('');
    setNewPassword('');
    setConfirmNewPassword('');
  }, [isCafeSac]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: PublicUser }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          mobile,
          password,
          role: 'admin',
          adminPanel: panelTarget,
        }),
      });
      onLoginSuccess(res.token, res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Admin login failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    if (!masterKey.trim()) {
      setError('Please enter your Administrator Master Key.');
      return;
    }
    if (newPassword.length < 6) {
      setError('New password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setError('New password and Confirm password do not match.');
      return;
    }

    setResetLoading(true);
    try {
      const endpoint = isCafeSac
        ? '/api/auth/cafe-admin/forgot-password'
        : '/api/auth/library-admin/forgot-password';
      const res = await apiRequest<{ ok: boolean; message?: string }>(
        endpoint,
        {
          method: 'POST',
          body: JSON.stringify({
            masterKey: masterKey.trim(),
            newPassword,
            confirmPassword: confirmNewPassword,
          }),
        }
      );
      setForgotMode(false);
      setMasterKey('');
      setNewPassword('');
      setConfirmNewPassword('');
      setPassword('');
      setSuccessMsg(
        res.message || 'Password updated successfully. Sign in with your new password.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reset password.');
    } finally {
      setResetLoading(false);
    }
  };

  const primaryBtnClass = isCafeSac
    ? 'bg-[#0F2C5C] hover:bg-[#1E3A8A]'
    : 'bg-[#0B4F28] hover:bg-[#135D33]';
  const focusRingClass = isCafeSac ? 'focus:ring-[#0F2C5C]' : 'focus:ring-[#0B4F28]';

  return (
    <div className="min-h-screen bg-[#F7FAF8] dark:bg-[#0B120E] flex flex-col justify-center py-8 px-4">
      <div className="max-w-md w-full mx-auto">
        <button
          type="button"
          onClick={() => {
            if (forgotMode) {
              setForgotMode(false);
              setError('');
            } else {
              onBack();
            }
          }}
          className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 dark:text-slate-300 hover:text-[#0B4F28] mb-6 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          {forgotMode
            ? isCafeSac
              ? 'Back to Cyber Cafe Admin Login'
              : 'Back to Library Admin Login'
            : 'Back to Admin Panels'}
        </button>

        <div className="rounded-3xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-6 sm:p-8 shadow-sm">
          <div className="text-center mb-5">
            {isCafeSac ? (
              <div className="flex items-center justify-center -space-x-2 mb-3">
                <div className="w-14 h-14 rounded-2xl bg-white border border-blue-200 p-1 shadow-sm overflow-hidden z-10">
                  <img
                    src={CYBER_CAFE_LOGO_URL}
                    alt="Diya's Cyber Cafe"
                    className="w-full h-full object-contain rounded-xl"
                  />
                </div>
                <div className="w-14 h-14 rounded-full bg-white border border-amber-300 p-1 shadow-sm overflow-hidden">
                  <img
                    src={SAMRAT_CLUB_LOGO_URL}
                    alt="Samrat Ashok Club"
                    className="w-full h-full object-contain rounded-full"
                  />
                </div>
              </div>
            ) : (
              <div className="w-16 h-16 rounded-2xl bg-[#0B4F28] border-2 border-amber-400 text-amber-300 flex items-center justify-center mx-auto mb-3 shadow-sm">
                <ShieldCheck className="w-8 h-8" />
              </div>
            )}

            <h1 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">
              {forgotMode
                ? 'Reset Panel Password'
                : isCafeSac
                ? 'Cyber Cafe & SAC Admin'
                : 'Digital Library Admin'}
            </h1>
            <p
              className={`text-xs font-semibold mt-1 ${
                isCafeSac
                  ? 'text-[#0F2C5C] dark:text-blue-400'
                  : 'text-[#135D33] dark:text-emerald-400'
              }`}
            >
              {isCafeSac
                ? "Diya's Cyber Cafe & Samrat Ashok Club · Operations"
                : `${settings.libraryName} · Operations Desk`}
            </p>
          </div>

          {forgotMode ? (
            <>
              <div
                className={`p-3.5 rounded-2xl border text-xs mb-5 ${
                  isCafeSac
                    ? 'bg-blue-50/80 dark:bg-blue-950/30 border-blue-200 dark:border-blue-900/60 text-blue-900 dark:text-blue-200'
                    : 'bg-emerald-50/80 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900/60 text-emerald-900 dark:text-emerald-200'
                }`}
              >
                Enter your Administrator Master Key and choose a new password for the{' '}
                {isCafeSac
                  ? 'Cyber Cafe & Samrat Ashok Club Admin Panel'
                  : 'Digital Library Admin Panel'}
                .
              </div>

              <form onSubmit={handleResetPassword} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Administrator Master Key
                  </label>
                  <div className="relative">
                    <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type={showMasterKey ? 'text' : 'password'}
                      required
                      autoComplete="off"
                      value={masterKey}
                      onChange={(e) => setMasterKey(e.target.value)}
                      placeholder="Enter Master Key"
                      className={`w-full pl-10 pr-10 py-3 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-mono-num text-slate-900 dark:text-white focus:outline-none focus:ring-2 ${focusRingClass}`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowMasterKey((s) => !s)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                      aria-label="Toggle master key"
                    >
                      {showMasterKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    New Panel Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type={showNewPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      autoComplete="new-password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Enter new password (min 6 chars)"
                      className={`w-full pl-10 pr-10 py-3 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 ${focusRingClass}`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPassword((s) => !s)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                      aria-label="Toggle new password"
                    >
                      {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Confirm New Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type={showNewPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      autoComplete="new-password"
                      value={confirmNewPassword}
                      onChange={(e) => setConfirmNewPassword(e.target.value)}
                      placeholder="Re-enter new password"
                      className={`w-full pl-10 pr-4 py-3 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 ${focusRingClass}`}
                    />
                  </div>
                </div>

                {error && (
                  <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-xs font-medium text-red-700 dark:text-red-300">
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={resetLoading}
                  className={`w-full py-3.5 rounded-xl ${primaryBtnClass} text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60`}
                >
                  <KeyRound className="w-4 h-4" />
                  {resetLoading ? 'Updating Password...' : 'Reset Panel Password'}
                </button>
              </form>
            </>
          ) : (
            <>
              <div
                className={`p-3.5 rounded-2xl border text-xs mb-5 ${
                  isCafeSac
                    ? 'bg-blue-50/80 dark:bg-blue-950/30 border-blue-200 dark:border-blue-900/60 text-blue-900 dark:text-blue-200'
                    : 'bg-amber-50/80 dark:bg-amber-950/30 border-amber-200 dark:border-amber-900/60 text-amber-900 dark:text-amber-200'
                }`}
              >
                Authorized Personnel Only: Enter your 10-digit registered{' '}
                {isCafeSac ? 'Cyber Cafe & Samrat Ashok Club' : 'Digital Library'} administrator
                mobile and password.
              </div>

              {successMsg && (
                <div className="mb-4 p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900 text-xs font-medium text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{successMsg}</span>
                </div>
              )}

              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Administrator Mobile / ID
                  </label>
                  <div className="relative flex items-center">
                    <Phone className="w-4 h-4 text-slate-400 absolute left-3.5" />
                    <span className="absolute left-10 text-sm font-semibold text-slate-500">+91</span>
                    <input
                      type="tel"
                      required
                      maxLength={10}
                      value={mobile}
                      onChange={(e) => setMobile(e.target.value.replace(/\D/g, '').slice(0, 10))}
                      placeholder="Enter 10-digit admin mobile"
                      className={`w-full pl-18 pr-4 py-3 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-mono-num text-slate-900 dark:text-white focus:outline-none focus:ring-2 ${focusRingClass}`}
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Admin Security Password
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setError('');
                        setSuccessMsg('');
                        setForgotMode(true);
                      }}
                      className={`text-xs font-semibold hover:underline cursor-pointer ${
                        isCafeSac
                          ? 'text-[#0F2C5C] dark:text-blue-400'
                          : 'text-[#0B4F28] dark:text-emerald-400'
                      }`}
                    >
                      Forgot Password?
                    </button>
                  </div>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter admin password"
                      className={`w-full pl-10 pr-10 py-3 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 ${focusRingClass}`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((s) => !s)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                      aria-label="Toggle password"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {error && (
                  <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-xs font-medium text-red-700 dark:text-red-300">
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className={`w-full py-3.5 rounded-xl ${primaryBtnClass} text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60`}
                >
                  <ShieldCheck className="w-4 h-4" />
                  {loading
                    ? 'Verifying...'
                    : isCafeSac
                    ? 'Login to Cyber Cafe & SAC Admin'
                    : 'Login to Library Admin'}
                </button>
              </form>

              {!isCafeSac && (
                <div className="mt-5 p-3.5 rounded-2xl bg-[#F7FAF8] dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
                  <div className="flex items-center gap-2 min-w-0">
                    <MonitorSmartphone className="w-4 h-4 text-[#0B4F28] dark:text-emerald-400 shrink-0" />
                    <span className="truncate">Forgot password? Reset securely with Master Key.</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setError('');
                      setSuccessMsg('');
                      setForgotMode(true);
                    }}
                    className="font-semibold text-[#0B4F28] dark:text-emerald-400 hover:underline shrink-0 cursor-pointer"
                  >
                    Reset
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
