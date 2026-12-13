import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Mail,
  MonitorSmartphone,
  Phone,
  ShieldCheck,
  User,
  UserPlus,
  X,
} from 'lucide-react';
import { apiRequest, evaluatePasswordStrength } from '../lib/api';
import type { Gender, LibrarySettings, PublicUser, Shift } from '../types';
import { BrandLogo } from './BrandLogo';

interface StudentAuthProps {
  settings: LibrarySettings;
  shifts?: Shift[];
  onBack: () => void;
  onLoginSuccess: (token: string, user: PublicUser) => void;
}

export const StudentAuthScreen: React.FC<StudentAuthProps> = ({
  settings,
  onBack,
  onLoginSuccess,
}) => {
  const [authTab, setAuthTab] = useState<'login' | 'register'>('login');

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
  const regPassRules = evaluatePasswordStrength(regPassword);

  // Forgot Password Modal
  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotMobile, setForgotMobile] = useState('');
  const [forgotNewPass, setForgotNewPass] = useState('');
  const [forgotConfirmPass, setForgotConfirmPass] = useState('');
  const [showForgotPass, setShowForgotPass] = useState(false);
  const [showForgotConfirm, setShowForgotConfirm] = useState(false);
  const [forgotMsg, setForgotMsg] = useState('');
  const [forgotErr, setForgotErr] = useState('');
  const forgotPassRules = evaluatePasswordStrength(forgotNewPass);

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
        }),
      });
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

        <motion.div
          initial={{ opacity: 0, y: 18, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ type: 'spring', stiffness: 340, damping: 28 }}
          className="rounded-3xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-6 sm:p-8 shadow-sm"
        >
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

          <AnimatePresence mode="wait">
            {authTab === 'login' ? (
              <motion.div
                key="student-login-tab"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.18 }}
              >
              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Mobile Number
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
                      placeholder="Enter mobile number"
                      className="w-full pl-18 pr-4 py-3 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-mono-num text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0B4F28]"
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
              </motion.div>
            ) : (
              <motion.form
                key="student-register-tab"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.18 }}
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
                    onChange={(e) => setRegEmail(e.target.value)}
                    placeholder="yourname@gmail.com"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0B4F28]"
                  />
                </div>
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
              </motion.form>
            )}
          </AnimatePresence>
        </motion.div>
      </div>

      <AnimatePresence>
        {forgotOpen && (
          <motion.div
            key="forgot-password-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={() => setForgotOpen(false)}
            className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <motion.div
              key="forgot-password-card"
              initial={{ opacity: 0, scale: 0.92, y: 18 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 12 }}
              transition={{ type: 'spring', stiffness: 380, damping: 28 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200 dark:border-slate-800"
            >
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Request Password Reset
                </h3>
                <button
                  type="button"
                  onClick={() => setForgotOpen(false)}
                  className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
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
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

interface AdminAuthScreenProps {
  settings: LibrarySettings;
  onBack: () => void;
  onLoginSuccess: (token: string, user: PublicUser) => void;
}

export const AdminAuthScreen: React.FC<AdminAuthScreenProps> = ({
  settings,
  onBack,
  onLoginSuccess,
}) => {
  const [mobile, setMobile] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: PublicUser }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ mobile, password, role: 'admin' }),
      });
      onLoginSuccess(res.token, res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Admin login failed.');
    } finally {
      setLoading(false);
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
          Back to Welcome
        </button>

        <motion.div
          initial={{ opacity: 0, y: 18, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ type: 'spring', stiffness: 340, damping: 28 }}
          className="rounded-3xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-6 sm:p-8 shadow-sm"
        >
          <div className="text-center mb-5">
            <div className="w-16 h-16 rounded-2xl bg-[#0B4F28] border-2 border-amber-400 text-amber-300 flex items-center justify-center mx-auto mb-3 shadow-sm">
              <ShieldCheck className="w-8 h-8" />
            </div>
            <h1 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">
              Administrator Portal
            </h1>
            <p className="text-xs font-semibold text-[#135D33] dark:text-emerald-400 mt-1">
              {settings.libraryName} · Operations Desk
            </p>
          </div>

          <div className="p-3.5 rounded-2xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 text-xs text-amber-900 dark:text-amber-200 mb-5">
            Authorized Personnel Only: Enter your 10-digit registered administrator mobile and security password to access the desk.
          </div>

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
                  className="w-full pl-18 pr-4 py-3 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-mono-num text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0B4F28]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Admin Security Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter admin password"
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
            </div>

            {error && (
              <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-xs font-medium text-red-700 dark:text-red-300">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3.5 rounded-xl bg-[#0B4F28] hover:bg-[#135D33] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
            >
              <ShieldCheck className="w-4 h-4" />
              {loading ? 'Verifying...' : 'Secure Admin Login'}
            </button>
          </form>

          <div className="mt-5 p-3.5 rounded-2xl bg-[#F7FAF8] dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
            <div className="flex items-center gap-2 min-w-0">
              <MonitorSmartphone className="w-4 h-4 text-[#0B4F28] dark:text-emerald-400 shrink-0" />
              <span className="font-mono-num truncate">Default: 9161417198 / Vision@2026</span>
            </div>
            <button
              type="button"
              onClick={() => {
                setMobile('9161417198');
                setPassword('Vision@2026');
              }}
              className="font-semibold text-[#0B4F28] dark:text-emerald-400 hover:underline shrink-0 cursor-pointer"
            >
              Fill
            </button>
          </div>
        </motion.div>
      </div>
    </div>
  );
};
