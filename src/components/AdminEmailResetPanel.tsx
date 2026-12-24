import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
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

export const FIXED_ADMIN_RESET_EMAIL = 'diyasvdgroup563@gmail.com';

interface AdminEmailResetPanelProps {
  panel: 'library' | 'cyber-sac';
  onSuccess: (message: string) => void;
  submitLabel?: string;
}

export const AdminEmailResetPanel: React.FC<AdminEmailResetPanelProps> = ({
  panel,
  onSuccess,
  submitLabel = 'Reset Admin Password',
}) => {
  const isCafeSac = panel === 'cyber-sac';
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [step, setStep] = useState<'form' | 'awaiting_link'>('form');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [infoMsg, setInfoMsg] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);
  const [existingAccountResetSent, setExistingAccountResetSent] = useState(false);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = window.setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(t);
  }, [resendCooldown]);

  const primaryBtnClass = isCafeSac
    ? 'bg-[#0F2C5C] hover:bg-[#1E3A8A]'
    : 'bg-[#0B4F28] hover:bg-[#135D33]';
  const focusRingClass = isCafeSac ? 'focus:ring-[#0F2C5C]' : 'focus:ring-[#0B4F28]';
  const accentTextClass = isCafeSac
    ? 'text-[#0F2C5C] dark:text-blue-400'
    : 'text-[#0B4F28] dark:text-emerald-400';

  const validatePasswords = (): boolean => {
    if (newPassword.length < 6) {
      setError('New password must be at least 6 characters.');
      return false;
    }
    if (newPassword !== confirmPassword) {
      setError('New password and Confirm password do not match.');
      return false;
    }
    return true;
  };

  const completeResetWithToken = async (firebaseIdToken: string) => {
    const res = await apiRequest<{ ok: boolean; message?: string }>(
      '/api/auth/admin/complete-email-reset',
      {
        method: 'POST',
        body: JSON.stringify({
          panel,
          firebaseIdToken,
          newPassword,
          confirmPassword,
        }),
      }
    );
    await signOutFirebaseQuietly();
    onSuccess(
      res.message ||
        `${
          isCafeSac ? 'Cyber Cafe & SAC' : 'Digital Library'
        } Admin password updated successfully. Please sign in with your new password.`
    );
  };

  const handleGoogleVerify = async () => {
    setError('');
    setInfoMsg('');
    if (!validatePasswords()) return;
    setLoading(true);
    try {
      const { idToken, email } = await verifyGoogleEmailForReset();
      if (email.trim().toLowerCase() !== FIXED_ADMIN_RESET_EMAIL) {
        await signOutFirebaseQuietly();
        setError('This Google account is not authorized to reset the Admin password.');
        return;
      }
      await completeResetWithToken(idToken);
    } catch (err) {
      setError(formatFirebaseAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleSendVerificationLink = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setError('');
    setInfoMsg('');
    if (!validatePasswords()) return;
    setLoading(true);
    try {
      const result = await startEmailLinkVerificationForReset(
        FIXED_ADMIN_RESET_EMAIL,
        newPassword
      );
      if (result.status === 'already_verified' && result.idToken) {
        await completeResetWithToken(result.idToken);
        return;
      }
      if (result.status === 'existing_account') {
        setExistingAccountResetSent(true);
        try {
          await sendFirebasePasswordResetEmailForExisting(FIXED_ADMIN_RESET_EMAIL);
          setInfoMsg(
            'A verification reset link has been sent to the official Admin Gmail. Complete it from your inbox (check Spam too) and then tap "Verify & Reset" again — or use "Verify with Google (1-Tap)" below.'
          );
        } catch {
          setInfoMsg(
            'This Admin Gmail is already registered with Firebase. Please use "Verify with Google (1-Tap)" below to reset instantly.'
          );
        }
        return;
      }
      setStep('awaiting_link');
      setResendCooldown(60);
      setInfoMsg(
        'Verification link sent to the official Admin Gmail. Open the inbox (check Spam too), click the link, and then tap "I Verified — Update Password" below.'
      );
    } catch (err) {
      setError(formatFirebaseAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleCheckVerified = async () => {
    setError('');
    setLoading(true);
    try {
      const res = await checkEmailVerifiedAndGetToken();
      if (!res.verified || !res.idToken) {
        setError(
          'Email is not verified yet. Please click the verification link sent to the official Admin Gmail and try again.'
        );
        return;
      }
      if ((res.email || '').trim().toLowerCase() !== FIXED_ADMIN_RESET_EMAIL) {
        await signOutFirebaseQuietly();
        setError('Verified email does not match the authorized Admin account.');
        return;
      }
      await completeResetWithToken(res.idToken);
    } catch (err) {
      setError(formatFirebaseAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleResendLink = async () => {
    if (resendCooldown > 0) return;
    setError('');
    setLoading(true);
    try {
      await resendCurrentUserVerificationEmail();
      setResendCooldown(60);
      setInfoMsg('A fresh verification link was sent to the official Admin Gmail.');
    } catch (err) {
      setError(formatFirebaseAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4">

      {!isClientFirebaseConfigured && (
        <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs font-medium text-amber-800 dark:text-amber-300">
          Firebase email verification is not configured on this deployment yet.
        </div>
      )}

      {step === 'awaiting_link' ? (
        <div className="space-y-3">
          {infoMsg && (
            <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-xs font-medium text-emerald-800 dark:text-emerald-300 flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{infoMsg}</span>
            </div>
          )}
          {error && (
            <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-xs font-medium text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          <button
            type="button"
            disabled={loading}
            onClick={() => void handleCheckVerified()}
            className={`w-full py-3 rounded-xl ${primaryBtnClass} text-white font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60`}
          >
            {loading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <ShieldCheck className="w-4 h-4" />
            )}
            I Verified — Update Password
          </button>

          <div className="flex items-center justify-between gap-2 text-xs">
            <button
              type="button"
              disabled={resendCooldown > 0 || loading}
              onClick={() => void handleResendLink()}
              className={`inline-flex items-center gap-1 font-semibold ${accentTextClass} disabled:opacity-50 cursor-pointer`}
            >
              <RefreshCw className="w-3.5 h-3.5" />
              {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : 'Resend Verification Link'}
            </button>
            <button
              type="button"
              onClick={() => {
                setStep('form');
                setError('');
              }}
              className="font-semibold text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 cursor-pointer"
            >
              Change Password Input
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              New Admin Password
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type={showPassword ? 'text' : 'password'}
                required
                minLength={6}
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Enter new password (min 6 chars)"
                className={`w-full pl-10 pr-10 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 ${focusRingClass}`}
              />
              <button
                type="button"
                onClick={() => setShowPassword((s) => !s)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                aria-label="Toggle new password visibility"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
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
                type={showPassword ? 'text' : 'password'}
                required
                minLength={6}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter new password"
                className={`w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 ${focusRingClass}`}
              />
            </div>
          </div>

          {infoMsg && (
            <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-xs font-medium text-emerald-800 dark:text-emerald-300">
              {infoMsg}
            </div>
          )}

          {error && (
            <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-xs font-medium text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          <button
            type="button"
            disabled={loading || !isClientFirebaseConfigured}
            onClick={() => void handleSendVerificationLink()}
            className={`w-full py-3 rounded-xl ${primaryBtnClass} text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60`}
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Mail className="w-4 h-4" />}
            {existingAccountResetSent ? `Verify & ${submitLabel}` : 'Send Verification Link to Admin Gmail'}
          </button>

          <button
            type="button"
            disabled={loading || !isClientFirebaseConfigured}
            onClick={() => void handleGoogleVerify()}
            className="w-full py-2.5 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-white font-semibold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
          >
            <ShieldCheck className={`w-4 h-4 ${accentTextClass}`} />
            Verify with Google (1-Tap)
          </button>
        </div>
      )}
    </div>
  );
};
