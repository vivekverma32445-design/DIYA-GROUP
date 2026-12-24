import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import QRCode from 'qrcode';
import {
  ArrowLeft,
  Banknote,
  Camera,
  Check,
  CheckCircle2,
  ClipboardPaste,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  Lock,
  MapPin,
  Phone,
  QrCode,
  ShieldAlert,
  Smartphone,
  Upload,
  User,
} from 'lucide-react';
import {
  addMonthsToDateDisplay,
  apiRequest,
  buildUpiUri,
  calculateShiftFee,
  compressAndUploadImage,
  DEFAULT_BOYS_SEAT_RANGES,
  DEFAULT_GIRLS_SEAT_RANGES,
  evaluatePasswordStrength,
  formatAadhaarNumberInput,
  formatDisplayDate,
  formatSeatCode,
  getIstToday,
} from '../lib/api';
import {
  clearRegFormDraft,
  getSavedRegFormDraft,
  saveRegFormDraft,
} from '../lib/appState';
import { useBackStep } from '../lib/backNavigation';
import type { Gender, LibrarySettings, PublicUser, SeatView, Shift, ShiftId } from '../types';
import { WhatsappGroupJoinCard } from './GalleryAndSocial';
import { SeatGrid } from './SeatGrid';

interface QrRegistrationFormProps {
  qrPayloadVerified: string;
  settings: LibrarySettings;
  shifts: Shift[];
  existingUser?: PublicUser | null;
  onBack: () => void;
  onSuccess: (token: string, user: PublicUser) => void;
}

export const QrRegistrationForm: React.FC<QrRegistrationFormProps> = ({
  qrPayloadVerified,
  settings,
  shifts,
  existingUser,
  onBack,
  onSuccess,
}) => {
  const initialDraftRef = useRef(getSavedRegFormDraft());
  const draft = initialDraftRef.current;
  const errorBannerRef = useRef<HTMLDivElement | null>(null);
  const [validationAttempted, setValidationAttempted] = useState(false);

  const cleanInitialField = (v?: string | null) => {
    const s = String(v || '').trim();
    return !s || s === '—' || s === '-' || s.toUpperCase() === 'N/A' ? '' : s;
  };

  const lockedEmail = existingUser?.email ? cleanInitialField(existingUser.email) : '';
  const lockedMobile = existingUser?.mobile
    ? String(existingUser.mobile).replace(/\D/g, '').slice(-10)
    : '';
  const isEmailLocked = Boolean(lockedEmail);
  const isMobileLocked = Boolean(lockedMobile);

  const [fullName, setFullName] = useState(cleanInitialField(draft?.fullName ?? existingUser?.fullName));
  const [fatherName, setFatherName] = useState(cleanInitialField(draft?.fatherName ?? existingUser?.fatherName));
  const [gender, setGender] = useState<Gender>(draft?.gender ?? existingUser?.gender ?? 'Male');
  const [email, setEmail] = useState(lockedEmail || cleanInitialField(draft?.email));
  const [mobile, setMobile] = useState(lockedMobile || (draft?.mobile ?? ''));
  const [address, setAddress] = useState(cleanInitialField(draft?.address ?? existingUser?.address));
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const passRules = evaluatePasswordStrength(password);

  const [aadhaarFrontUrl, setAadhaarFrontUrl] = useState(
    draft?.aadhaarFrontUrl ?? existingUser?.aadhaarFrontUrl ?? existingUser?.aadhaarUrl ?? ''
  );
  const [aadhaarBackUrl, setAadhaarBackUrl] = useState(
    draft?.aadhaarBackUrl ?? existingUser?.aadhaarBackUrl ?? ''
  );
  const [aadhaarNumber, setAadhaarNumber] = useState(
    draft?.aadhaarNumber ?? formatAadhaarNumberInput(existingUser?.aadhaarNumber || '')
  );
  const [photoUrl, setPhotoUrl] = useState(draft?.photoUrl ?? existingUser?.photoUrl ?? '');
  const [uploadingAadhaarFront, setUploadingAadhaarFront] = useState(false);
  const [uploadingAadhaarBack, setUploadingAadhaarBack] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  const [shiftId, setShiftId] = useState<ShiftId>(
    (draft?.shiftId as ShiftId | undefined) || existingUser?.shiftId || shifts[0]?.id || 'shift_1'
  );
  const [planDuration, setPlanDuration] = useState<number>(
    Math.max(1, Math.round(Number(draft?.planDuration) || 1))
  );
  const [customDurationOpen, setCustomDurationOpen] = useState<boolean>(
    Boolean(draft?.planDuration && ![1, 2, 3, 6, 12].includes(Number(draft.planDuration)))
  );
  const [selectedSeat, setSelectedSeat] = useState<number | null>(draft?.selectedSeat ?? null);

  const [paymentMethod, setPaymentMethod] = useState<'UPI' | 'CASH'>(draft?.paymentMethod ?? 'UPI');
  const [utr, setUtr] = useState(draft?.utr ?? '');
  const [paymentScreenshotUrl, setPaymentScreenshotUrl] = useState(
    draft?.paymentScreenshotUrl ?? ''
  );
  const [uploadingScreenshot, setUploadingScreenshot] = useState(false);
  const [dynamicQrDataUrl, setDynamicQrDataUrl] = useState('');
  const [copiedUpi, setCopiedUpi] = useState(false);

  const [seats, setSeats] = useState<SeatView[]>([]);
  const [loadingSeats, setLoadingSeats] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [submittedResult, setSubmittedResult] = useState<{
    token: string;
    user: PublicUser;
  } | null>(null);

  useBackStep(
    Boolean(submittedResult),
    () => {
      if (submittedResult) {
        onSuccess(submittedResult.token, submittedResult.user);
      }
    },
    35,
    'qr-reg-submitted-screen'
  );

  const enabledShifts = shifts.filter((s) => s.enabled !== false);
  const availableShifts = enabledShifts.length > 0 ? enabledShifts : shifts;
  const activeShift = availableShifts.find((s) => s.id === shiftId) || availableShifts[0];
  const boysRangeLabel = settings.boysSeatRanges || DEFAULT_BOYS_SEAT_RANGES;
  const girlsRangeLabel = settings.girlsSeatRanges || DEFAULT_GIRLS_SEAT_RANGES;

  const fee1Mo = calculateShiftFee(activeShift, 1);
  const fee2Mo = calculateShiftFee(activeShift, 2);
  const fee3Mo = calculateShiftFee(activeShift, 3);
  const fee6Mo = calculateShiftFee(activeShift, 6);
  const fee12Mo = calculateShiftFee(activeShift, 12);
  const feeAmount = calculateShiftFee(activeShift, planDuration);

  const prevGenderShiftRef = useRef({ gender, shiftId });
  useEffect(() => {
    if (
      prevGenderShiftRef.current.gender !== gender ||
      prevGenderShiftRef.current.shiftId !== shiftId
    ) {
      prevGenderShiftRef.current = { gender, shiftId };
      setSelectedSeat(null);
    }
  }, [gender, shiftId]);

  useEffect(() => {
    if (lockedEmail && email !== lockedEmail) {
      setEmail(lockedEmail);
    }
    if (lockedMobile && mobile !== lockedMobile) {
      setMobile(lockedMobile);
    }
  }, [lockedEmail, lockedMobile, email, mobile]);

  useEffect(() => {
    if (submittedResult) return;
    saveRegFormDraft({
      fullName,
      fatherName,
      gender,
      email,
      mobile,
      address,
      aadhaarFrontUrl,
      aadhaarBackUrl,
      aadhaarNumber,
      photoUrl,
      shiftId,
      planDuration,
      selectedSeat,
      paymentMethod,
      utr,
      paymentScreenshotUrl,
    });
  }, [
    submittedResult,
    fullName,
    fatherName,
    gender,
    email,
    mobile,
    address,
    aadhaarFrontUrl,
    aadhaarBackUrl,
    aadhaarNumber,
    photoUrl,
    shiftId,
    planDuration,
    selectedSeat,
    paymentMethod,
    utr,
    paymentScreenshotUrl,
  ]);

  useEffect(() => {
    let mounted = true;
    setLoadingSeats(true);
    apiRequest<{ seats: SeatView[] }>(`/api/seats?shiftId=${shiftId}`)
      .then((res) => {
        if (mounted) setSeats(res.seats);
      })
      .catch(() => undefined)
      .finally(() => {
        if (mounted) setLoadingSeats(false);
      });
    return () => {
      mounted = false;
    };
  }, [shiftId]);

  const cleanMobileForNote = mobile.replace(/\D/g, '').slice(-10) || 'Student';
  const paymentNote = `${activeShift?.code || 'SHIFT'} ${planDuration}Mo Seat ${
    selectedSeat ? formatSeatCode(selectedSeat) : ''
  } ${cleanMobileForNote}`.trim();
  const upiUri = buildUpiUri(settings.upiId, settings.upiPayeeName, feeAmount, paymentNote);

  useEffect(() => {
    let active = true;
    if (paymentMethod !== 'UPI' || feeAmount <= 0) return;
    QRCode.toDataURL(upiUri, {
      width: 640,
      margin: 3,
      color: { dark: '#000000', light: '#FFFFFF' },
      errorCorrectionLevel: 'H',
    })
      .then((url) => {
        if (active) setDynamicQrDataUrl(url);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [upiUri, paymentMethod, feeAmount]);

  const handleFileUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    kind: 'aadhaarFront' | 'aadhaarBack' | 'photo' | 'upi'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    if (kind === 'aadhaarFront') setUploadingAadhaarFront(true);
    else if (kind === 'aadhaarBack') setUploadingAadhaarBack(true);
    else if (kind === 'photo') setUploadingPhoto(true);
    else setUploadingScreenshot(true);
    try {
      const uploadPrefix =
        kind === 'aadhaarFront'
          ? 'aadhaar-front'
          : kind === 'aadhaarBack'
          ? 'aadhaar-back'
          : kind;
      const url = await compressAndUploadImage(file, uploadPrefix);
      if (kind === 'aadhaarFront') setAadhaarFrontUrl(url);
      else if (kind === 'aadhaarBack') setAadhaarBackUrl(url);
      else if (kind === 'photo') setPhotoUrl(url);
      else setPaymentScreenshotUrl(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Image upload failed.');
    } finally {
      if (kind === 'aadhaarFront') setUploadingAadhaarFront(false);
      else if (kind === 'aadhaarBack') setUploadingAadhaarBack(false);
      else if (kind === 'photo') setUploadingPhoto(false);
      else setUploadingScreenshot(false);
      e.target.value = '';
    }
  };

  const handlePasteUtr = async () => {
    try {
      const clip = await navigator.clipboard.readText();
      if (clip && clip.trim()) {
        setUtr(clip.trim().replace(/\s+/g, ''));
      }
    } catch {
      // Clipboard read not supported or denied; user can paste manually into input
    }
  };

  const handleCopyUpiId = async () => {
    try {
      await navigator.clipboard.writeText(settings.upiId);
      setCopiedUpi(true);
      setTimeout(() => setCopiedUpi(false), 1800);
    } catch {
      // ignore
    }
  };

  const failValidation = (msg: string) => {
    setError(msg);
    requestAnimationFrame(() => {
      errorBannerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationAttempted(true);
    setError('');

    const cleanFullName = fullName.trim();
    const cleanFatherName = fatherName.trim();
    const cleanEmail = email.trim();
    const cleanMobile = mobile.replace(/\D/g, '').slice(-10);
    const cleanAddress = address.trim();
    const aadhaarDigits = aadhaarNumber.replace(/\D/g, '');

    if (cleanFullName.length < 2) {
      failValidation('Please enter your Full Name (minimum 2 characters).');
      return;
    }
    if (
      cleanFatherName.length < 2 ||
      cleanFatherName === '—' ||
      cleanFatherName === '-' ||
      cleanFatherName.toUpperCase() === 'N/A'
    ) {
      failValidation("Please enter your Father's / Guardian Name.");
      return;
    }
    if (gender !== 'Male' && gender !== 'Female') {
      failValidation('Please select Male or Female gender.');
      return;
    }
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      failValidation('Please enter a valid Email / Gmail address.');
      return;
    }
    if (!/^\d{10}$/.test(cleanMobile)) {
      failValidation('Mobile number must be exactly 10 digits.');
      return;
    }
    if (!existingUser && !passRules.valid) {
      failValidation('Please create a strong password meeting all Required Password Standards.');
      return;
    }
    if (cleanAddress.length < 5) {
      failValidation('Please enter your complete Residential Address.');
      return;
    }
    if (!aadhaarFrontUrl) {
      failValidation('Please upload the Front Side photo of your Aadhaar Card.');
      return;
    }
    if (!aadhaarBackUrl) {
      failValidation('Please upload the Back Side photo of your Aadhaar Card.');
      return;
    }
    if (aadhaarDigits.length !== 12 && aadhaarDigits.length !== 16) {
      failValidation('Please enter a valid 12-digit Aadhaar number (or 16-digit VID).');
      return;
    }
    if (!photoUrl) {
      failValidation('Please upload your Student Live / Profile Photo.');
      return;
    }
    if (!selectedSeat) {
      failValidation(
        `Please select an available green seat in the ${
          gender === 'Male' ? `Boys (${boysRangeLabel})` : `Girls (${girlsRangeLabel})`
        } section.`
      );
      return;
    }
    if (paymentMethod === 'UPI') {
      if (!paymentScreenshotUrl) {
        failValidation('Please upload your UPI payment screenshot after paying.');
        return;
      }
      if (utr.trim().length < 6) {
        failValidation('Please enter or paste your UPI UTR / Transaction ID (minimum 6 characters).');
        return;
      }
    }

    setSubmitting(true);
    try {
      const res = await apiRequest<{ token: string; user: PublicUser }>('/api/registrations', {
        method: 'POST',
        body: JSON.stringify({
          qrPayloadVerified,
          fullName: fullName.trim(),
          fatherName: fatherName.trim(),
          gender,
          email: email.trim(),
          mobile: cleanMobile,
          address: address.trim(),
          password: existingUser ? undefined : password,
          aadhaarUrl: aadhaarFrontUrl,
          aadhaarFrontUrl,
          aadhaarBackUrl,
          aadhaarNumber: aadhaarDigits,
          photoUrl,
          shiftId,
          planDuration,
          seatNumber: selectedSeat,
          paymentMethod,
          utr: paymentMethod === 'UPI' ? utr.trim() : null,
          paymentScreenshotUrl: paymentMethod === 'UPI' ? paymentScreenshotUrl : null,
        }),
      });
      clearRegFormDraft();
      setSubmittedResult({ token: res.token, user: res.user });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit registration.');
    } finally {
      setSubmitting(false);
    }
  };

  if (submittedResult) {
    return (
      <div className="min-h-screen bg-[#F7FAF8] dark:bg-[#0B120E] flex flex-col justify-center py-8 px-4">
        <motion.div
          initial={{ opacity: 0, scale: 0.9, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ type: 'spring', stiffness: 360, damping: 26 }}
          className="max-w-lg w-full mx-auto rounded-3xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-6 sm:p-8 shadow-lg text-center"
        >
          <motion.div
            initial={{ scale: 0.5, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 420, damping: 20, delay: 0.1 }}
            className="w-16 h-16 rounded-2xl bg-[#EAF7EF] dark:bg-emerald-950/70 text-[#0B4F28] dark:text-emerald-400 flex items-center justify-center mx-auto mb-4"
          >
            <CheckCircle2 className="w-9 h-9" />
          </motion.div>
          <span className="inline-block px-3 py-1 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 text-xs font-extrabold uppercase tracking-wider">
            Pending Admin Approval
          </span>
          <h1 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white mt-3">
            Request Sent to Library Admin!
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300 mt-2.5 leading-relaxed">
            Your admission &amp; membership request has been submitted to the Library Admin for verification. Once Admin reviews your Aadhaar card, photo, and{' '}
            {paymentMethod === 'UPI' ? 'UPI payment details' : 'desk cash payment'} and gives approval, your seat and membership will be activated automatically.
          </p>

          <div className="mt-5 rounded-2xl bg-[#F7FAF8] dark:bg-slate-800/70 border border-[#DCE8DF] dark:border-slate-700 p-4 text-left space-y-2 text-xs">
            <div className="flex justify-between gap-2">
              <span className="text-slate-500 dark:text-slate-400">Student Name</span>
              <span className="font-bold text-slate-900 dark:text-white">{fullName.trim()}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500 dark:text-slate-400">Father&apos;s Name</span>
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                {fatherName.trim()}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500 dark:text-slate-400">Address</span>
              <span className="font-semibold text-slate-800 dark:text-slate-200 text-right">
                {address.trim()}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500 dark:text-slate-400">Shift &amp; Plan</span>
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                {activeShift?.name} ({planDuration} Month{planDuration > 1 ? 's' : ''})
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500 dark:text-slate-400">Requested Seat</span>
              <span className="font-mono-num font-bold text-[#0B4F28] dark:text-emerald-400">
                Seat {formatSeatCode(selectedSeat)} (
                {gender === 'Male' ? 'Boys' : 'Girls'})
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500 dark:text-slate-400">Payment Mode</span>
              <span className="font-bold text-slate-900 dark:text-white">
                {paymentMethod === 'UPI' ? `Online UPI (UTR: ${utr.trim()})` : 'Cash at Library Desk'}
              </span>
            </div>
            <div className="flex justify-between gap-2 pt-2 border-t border-slate-200 dark:border-slate-700">
              <span className="text-slate-500 dark:text-slate-400">Plan Fee</span>
              <span className="font-mono-num font-extrabold text-slate-900 dark:text-white">
                ₹{feeAmount.toLocaleString('en-IN')}
              </span>
            </div>
          </div>

          {/* Gender-based WhatsApp Group Join Card after Apply/Admission */}
          <div className="mt-4 text-left">
            <WhatsappGroupJoinCard
              title={
                gender === 'Male'
                  ? 'Join Library Boys WhatsApp Group'
                  : 'Join Library Girls WhatsApp Group'
              }
              subtitle="Get daily library updates, seat notices, and timings directly on WhatsApp."
              url={
                gender === 'Male'
                  ? settings.boysWhatsappGroupLink
                  : settings.girlsWhatsappGroupLink
              }
            />
          </div>

          <button
            type="button"
            onClick={() => onSuccess(submittedResult.token, submittedResult.user)}
            className="mt-5 w-full py-3.5 px-5 rounded-xl bg-[#0B4F28] hover:bg-[#135D33] text-white font-bold text-sm transition-colors cursor-pointer"
          >
            Go to Home Dashboard
          </button>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F7FAF8] dark:bg-[#0B120E] py-6 pb-24 px-4 sm:px-6">
      <div className="max-w-4xl mx-auto animate-view-enter">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-slate-300 hover:text-[#0B4F28] mb-4 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Back
        </button>

        {/* Verified QR Banner */}
        <div className="rounded-2xl bg-[#EAF7EF] dark:bg-emerald-950/50 border border-[#BFE2CB] dark:border-emerald-900 p-4 mb-6 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#0B4F28] text-white flex items-center justify-center shrink-0">
            <QrCode className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-sm font-bold text-[#0B4F28] dark:text-emerald-300">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              Library Admission QR Verified
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
              Complete your admission profile, upload KYC photos, choose your seat &amp; payment option for {settings.libraryName}.
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} noValidate className="space-y-6">
          {/* 1. Personal & KYC Details */}
          <div className="rounded-3xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-5 sm:p-7 shadow-xs">
            <h2 className="font-display text-lg font-extrabold text-slate-900 dark:text-white mb-4">
              1. Student Personal &amp; Contact Details
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Full Name *
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Enter student full name"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0B4F28]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Father&apos;s Name *
                </label>
                <input
                  type="text"
                  required
                  value={fatherName}
                  onChange={(e) => setFatherName(e.target.value)}
                  placeholder="Enter father's full name"
                  className="w-full px-4 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0B4F28]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Gender (Determines Seat Section) *
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  {(['Male', 'Female'] as const).map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => setGender(g)}
                      className={`py-2.5 px-3 rounded-xl text-sm font-semibold border transition-colors cursor-pointer ${
                        gender === g
                          ? 'bg-[#0B4F28] border-[#0B4F28] text-white'
                          : 'bg-[#F7FAF8] dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {g === 'Male' ? `Male (${boysRangeLabel})` : `Female (${girlsRangeLabel})`}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Email / Gmail *
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  disabled={isEmailLocked}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="student@gmail.com"
                  className="w-full px-4 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0B4F28] disabled:opacity-60 disabled:cursor-not-allowed"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Mobile Number (10-digit) *
                </label>
                <div className="relative flex items-center">
                  <Phone className="w-4 h-4 text-slate-400 absolute left-3.5" />
                  <span className="absolute left-10 text-sm font-semibold text-slate-500">+91</span>
                  <input
                    type="tel"
                    required
                    maxLength={10}
                    value={mobile}
                    disabled={isMobileLocked}
                    onChange={(e) => setMobile(e.target.value.replace(/\D/g, '').slice(0, 10))}
                    placeholder="10-digit mobile number"
                    className="w-full pl-18 pr-4 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-mono-num text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0B4F28] disabled:opacity-60 disabled:cursor-not-allowed"
                  />
                </div>
              </div>

              {!existingUser && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Create Portal Password *
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={8}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Create strong password (min 8 chars)"
                      className="w-full pl-10 pr-10 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0B4F28]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((s) => !s)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                      aria-label="Toggle password visibility"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              )}

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Residential Address *
                </label>
                <div className="relative">
                  <MapPin className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="Village / Mohalla, Post, District, Pin Code"
                    className={`w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#F7FAF8] dark:bg-slate-800 border text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0B4F28] ${
                      validationAttempted && address.trim().length < 5
                        ? 'border-red-400'
                        : 'border-slate-200 dark:border-slate-700'
                    }`}
                  />
                </div>
              </div>

              {!existingUser && (
                <div className="sm:col-span-2 p-3.5 rounded-2xl bg-[#F7FAF8] dark:bg-slate-800/40 border border-[#DCE8DF] dark:border-slate-700 text-xs space-y-1.5">
                  <p className="font-bold text-slate-800 dark:text-slate-200 mb-1">
                    Required Password Standards
                  </p>
                  {[
                    { ok: passRules.len, label: 'Minimum 8 characters' },
                    { ok: passRules.upper, label: 'At least one uppercase letter (A-Z)' },
                    { ok: passRules.lower, label: 'At least one lowercase letter (a-z)' },
                    { ok: passRules.num, label: 'At least one number (0-9)' },
                    { ok: passRules.special, label: 'At least one special character (!@#$%^&*...)' },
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
              )}
            </div>

            {/* Document & Live Photo Uploads */}
            <div className="mt-5 pt-5 border-t border-[#DCE8DF] dark:border-slate-800 space-y-4">
              {/* Both Sides Aadhaar Card Upload */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Aadhaar Front Side */}
                <div
                  className={`rounded-2xl border border-dashed p-4 transition-colors ${
                    validationAttempted && !aadhaarFrontUrl
                      ? 'border-red-400 bg-red-50/60 dark:bg-red-950/20'
                      : 'border-slate-300 dark:border-slate-700 bg-[#F7FAF8] dark:bg-slate-800/40'
                  }`}
                >
                  <p className="text-xs font-bold text-slate-800 dark:text-slate-200 mb-1">
                    Aadhaar Card — Front Side *
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mb-3">
                    Upload clear front photo showing your name &amp; photo
                  </p>

                  {aadhaarFrontUrl && (
                    <img
                      src={aadhaarFrontUrl}
                      alt="Aadhaar Front preview"
                      className="w-full h-36 object-cover rounded-xl border border-slate-200 dark:border-slate-700 mb-3 bg-white animate-modal-pop"
                    />
                  )}

                  <div className="grid grid-cols-2 gap-2">
                    <label className="py-2 px-3 rounded-xl bg-[#0B4F28] text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer hover:bg-[#135D33]">
                      <Camera className="w-3.5 h-3.5" />
                      {uploadingAadhaarFront ? 'Uploading...' : 'Camera'}
                      <input
                        type="file"
                        accept="image/*"
                        capture="environment"
                        onChange={(e) => void handleFileUpload(e, 'aadhaarFront')}
                        className="hidden"
                      />
                    </label>
                    <label className="py-2 px-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer hover:bg-slate-50">
                      <Upload className="w-3.5 h-3.5" />
                      Gallery
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => void handleFileUpload(e, 'aadhaarFront')}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>

                {/* Aadhaar Back Side */}
                <div
                  className={`rounded-2xl border border-dashed p-4 transition-colors ${
                    validationAttempted && !aadhaarBackUrl
                      ? 'border-red-400 bg-red-50/60 dark:bg-red-950/20'
                      : 'border-slate-300 dark:border-slate-700 bg-[#F7FAF8] dark:bg-slate-800/40'
                  }`}
                >
                  <p className="text-xs font-bold text-slate-800 dark:text-slate-200 mb-1">
                    Aadhaar Card — Back Side *
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mb-3">
                    Upload clear back photo showing address &amp; QR
                  </p>

                  {aadhaarBackUrl && (
                    <img
                      src={aadhaarBackUrl}
                      alt="Aadhaar Back preview"
                      className="w-full h-36 object-cover rounded-xl border border-slate-200 dark:border-slate-700 mb-3 bg-white animate-modal-pop"
                    />
                  )}

                  <div className="grid grid-cols-2 gap-2">
                    <label className="py-2 px-3 rounded-xl bg-[#0B4F28] text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer hover:bg-[#135D33]">
                      <Camera className="w-3.5 h-3.5" />
                      {uploadingAadhaarBack ? 'Uploading...' : 'Camera'}
                      <input
                        type="file"
                        accept="image/*"
                        capture="environment"
                        onChange={(e) => void handleFileUpload(e, 'aadhaarBack')}
                        className="hidden"
                      />
                    </label>
                    <label className="py-2 px-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer hover:bg-slate-50">
                      <Upload className="w-3.5 h-3.5" />
                      Gallery
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => void handleFileUpload(e, 'aadhaarBack')}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>
              </div>

              {/* Aadhaar Number + Student Profile Photo */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
                {/* Aadhaar Number Input */}
                <div
                  className={`rounded-2xl border p-4 bg-[#F7FAF8] dark:bg-slate-800/40 ${
                    validationAttempted && aadhaarNumber.replace(/\D/g, '').length !== 12 && aadhaarNumber.replace(/\D/g, '').length !== 16
                      ? 'border-red-400'
                      : 'border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-2.5">
                    Aadhaar Number *
                  </label>
                  <input
                    type="text"
                    required
                    inputMode="numeric"
                    maxLength={19}
                    value={aadhaarNumber}
                    onChange={(e) => setAadhaarNumber(formatAadhaarNumberInput(e.target.value))}
                    placeholder="3456 5777 5667"
                    className="w-full px-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm font-mono-num font-bold tracking-wider text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0B4F28]"
                  />
                </div>

                {/* Student Photo Upload */}
                <div
                  className={`rounded-2xl border border-dashed p-4 transition-colors ${
                    validationAttempted && !photoUrl
                      ? 'border-red-400 bg-red-50/60 dark:bg-red-950/20'
                      : 'border-slate-300 dark:border-slate-700 bg-[#F7FAF8] dark:bg-slate-800/40'
                  }`}
                >
                  <p className="text-xs font-bold text-slate-800 dark:text-slate-200 mb-1">
                    Student Live / Profile Photo *
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mb-3">
                    Take a selfie or upload recent passport-size photo
                  </p>

                  {photoUrl && (
                    <img
                      src={photoUrl}
                      alt="Student preview"
                      className="w-28 h-28 mx-auto object-cover rounded-2xl border-2 border-[#0B4F28] mb-3 bg-white animate-modal-pop"
                    />
                  )}

                  <div className="grid grid-cols-2 gap-2">
                    <label className="py-2 px-3 rounded-xl bg-[#0B4F28] text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer hover:bg-[#135D33]">
                      <Camera className="w-3.5 h-3.5" />
                      {uploadingPhoto ? 'Uploading...' : 'Take Photo'}
                      <input
                        type="file"
                        accept="image/*"
                        capture="user"
                        onChange={(e) => void handleFileUpload(e, 'photo')}
                        className="hidden"
                      />
                    </label>
                    <label className="py-2 px-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer hover:bg-slate-50">
                      <Upload className="w-3.5 h-3.5" />
                      Gallery
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => void handleFileUpload(e, 'photo')}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* 2. Shift & Plan Selection */}
          <div className="rounded-3xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-5 sm:p-7 shadow-xs">
            <h2 className="font-display text-lg font-extrabold text-slate-900 dark:text-white mb-4">
              2. Select Shift &amp; Subscription Plan
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {availableShifts.map((shift) => {
                const selected = shift.id === shiftId;
                return (
                  <button
                    key={shift.id}
                    type="button"
                    onClick={() => setShiftId(shift.id)}
                    className={`p-4 rounded-2xl border text-left transition-all cursor-pointer ${
                      selected
                        ? 'bg-[#0B4F28] border-[#0B4F28] text-white shadow-sm'
                        : 'bg-[#F7FAF8] dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white hover:border-[#0B4F28]/50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-[11px] font-bold px-2 py-0.5 rounded-md ${
                          selected
                            ? 'bg-white/20 text-white'
                            : 'bg-[#EAF7EF] dark:bg-emerald-950/70 text-[#0B4F28] dark:text-emerald-300'
                        }`}
                      >
                        {shift.code}
                      </span>
                      <span className="font-mono-num text-sm font-extrabold">
                        ₹{shift.fee1Month}/mo
                      </span>
                    </div>
                    <p className="font-bold text-sm mt-2">{shift.name}</p>
                    <p
                      className={`font-mono-num text-xs mt-0.5 ${
                        selected ? 'text-emerald-100' : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {shift.startTime} – {shift.endTime}
                    </p>
                  </button>
                );
              })}
            </div>

            {/* Duration Selector: Presets + Custom Months (No 3-month cap) */}
            <div className="mt-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 p-4 rounded-2xl bg-[#F7FAF8] dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
              <div className="flex-1 space-y-2.5">
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                  {[
                    { months: 1, label: '1 Mo', price: fee1Mo },
                    { months: 2, label: '2 Mo', price: fee2Mo },
                    { months: 3, label: '3 Mo', price: fee3Mo },
                    { months: 6, label: '6 Mo', price: fee6Mo },
                    { months: 12, label: '12 Mo', price: fee12Mo },
                  ].map((opt) => {
                    const active = !customDurationOpen && planDuration === opt.months;
                    return (
                      <button
                        key={opt.months}
                        type="button"
                        onClick={() => {
                          setCustomDurationOpen(false);
                          setPlanDuration(opt.months);
                        }}
                        className={`px-2 py-2.5 rounded-xl text-xs font-bold transition-colors cursor-pointer text-center ${
                          active
                            ? 'bg-[#0B4F28] text-white shadow-xs'
                            : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-[#0B4F28]/40'
                        }`}
                      >
                        <span className="block">{opt.label}</span>
                        <span
                          className={`font-mono-num text-[11px] font-extrabold block mt-0.5 ${
                            active ? 'text-emerald-200' : 'text-[#0B4F28] dark:text-emerald-400'
                          }`}
                        >
                          ₹{opt.price.toLocaleString('en-IN')}
                        </span>
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => setCustomDurationOpen(true)}
                    className={`px-2 py-2.5 rounded-xl text-xs font-bold transition-colors cursor-pointer text-center ${
                      customDurationOpen
                        ? 'bg-[#0B4F28] text-white shadow-xs'
                        : 'bg-white dark:bg-slate-900 border border-dashed border-[#0B4F28]/50 text-[#0B4F28] dark:text-emerald-300 hover:bg-[#EAF7EF]'
                    }`}
                  >
                    <span className="block">Custom</span>
                    <span
                      className={`text-[10px] font-semibold block mt-0.5 ${
                        customDurationOpen ? 'text-emerald-200' : 'opacity-80'
                      }`}
                    >
                      Any Mo
                    </span>
                  </button>
                </div>

                {customDurationOpen && (
                  <div className="flex flex-wrap items-center gap-2.5 pt-1">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      Enter Months:
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={120}
                      step={1}
                      value={planDuration}
                      onChange={(e) => {
                        const raw = parseInt(e.target.value, 10);
                        if (Number.isFinite(raw)) {
                          setPlanDuration(Math.max(1, Math.min(120, raw)));
                        }
                      }}
                      className="w-24 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-[#0B4F28]/50 text-sm font-mono-num font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0B4F28]"
                    />
                    <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      Month{planDuration > 1 ? 's' : ''} ({planDuration * 30} days validity)
                    </span>
                  </div>
                )}
              </div>

              <div className="text-left lg:text-right shrink-0 lg:pl-4 lg:border-l border-slate-200 dark:border-slate-700">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Payable Fee ({planDuration} Month{planDuration > 1 ? 's' : ''} · {planDuration * 30}d)
                </p>
                <p className="font-mono-num text-2xl font-extrabold text-[#0B4F28] dark:text-emerald-400">
                  ₹{feeAmount.toLocaleString('en-IN')}
                </p>
                <p className="font-mono-num text-[11px] font-semibold text-slate-500 dark:text-slate-400 mt-0.5">
                  {formatDisplayDate(getIstToday())} To {addMonthsToDateDisplay(getIstToday(), planDuration)}
                </p>
              </div>
            </div>
          </div>

          {/* 3. Interactive Seat Selection */}
          <div className="rounded-3xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-5 sm:p-7 shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
              <div>
                <h2 className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
                  3. Select Your Preferred Seat (
                  {gender === 'Male' ? `Boys: ${boysRangeLabel}` : `Girls: ${girlsRangeLabel}`})
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Only available green seats in your gender section are shown and selectable.
                </p>
              </div>
              {selectedSeat && (
                <div className="px-3.5 py-2 rounded-xl bg-[#0B4F28] text-white text-xs font-bold whitespace-nowrap">
                  Selected: Seat {formatSeatCode(selectedSeat)}
                </div>
              )}
            </div>

            {loadingSeats ? (
              <div className="py-12 text-center text-sm text-slate-500">Loading live seat map...</div>
            ) : (
              <SeatGrid
                seats={seats}
                selectedSeat={selectedSeat}
                onSelectSeat={(seat) => setSelectedSeat(seat.seatNumber)}
                restrictToGender={gender}
                registrationMode
                hideStats
                settings={settings}
              />
            )}
          </div>

          {/* 4. Payment Option (Online UPI Dynamic QR / Cash) */}
          <div className="rounded-3xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-5 sm:p-7 shadow-xs space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
                  4. Payment Method (₹{feeAmount.toLocaleString('en-IN')})
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Pay instantly online via UPI QR / UPI App, or choose Cash to pay at the reception desk.
                </p>
              </div>
            </div>

            {/* Online UPI vs Cash Toggle Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setPaymentMethod('UPI')}
                className={`p-4 rounded-2xl border-2 text-left transition-all cursor-pointer flex items-start gap-3 ${
                  paymentMethod === 'UPI'
                    ? 'bg-[#EAF7EF] dark:bg-emerald-950/50 border-[#0B4F28] text-slate-900 dark:text-white'
                    : 'bg-[#F7FAF8] dark:bg-slate-800/50 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                }`}
              >
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                    paymentMethod === 'UPI'
                      ? 'bg-[#0B4F28] text-white'
                      : 'bg-white dark:bg-slate-900 text-slate-500'
                  }`}
                >
                  <Smartphone className="w-5 h-5" />
                </div>
                <div>
                  <p className="font-bold text-sm">Online UPI Payment</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Pay ₹{feeAmount.toLocaleString('en-IN')} via GPay, PhonePe, Paytm or any UPI app
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setPaymentMethod('CASH')}
                className={`p-4 rounded-2xl border-2 text-left transition-all cursor-pointer flex items-start gap-3 ${
                  paymentMethod === 'CASH'
                    ? 'bg-[#EAF7EF] dark:bg-emerald-950/50 border-[#0B4F28] text-slate-900 dark:text-white'
                    : 'bg-[#F7FAF8] dark:bg-slate-800/50 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                }`}
              >
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                    paymentMethod === 'CASH'
                      ? 'bg-[#0B4F28] text-white'
                      : 'bg-white dark:bg-slate-900 text-slate-500'
                  }`}
                >
                  <Banknote className="w-5 h-5" />
                </div>
                <div>
                  <p className="font-bold text-sm">Cash at Library Desk</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Submit admission request now &amp; pay ₹{feeAmount} cash directly to Admin
                  </p>
                </div>
              </button>
            </div>

            <AnimatePresence mode="wait">
              {paymentMethod === 'UPI' ? (
                <motion.div
                  key="qr-reg-upi-panel"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.18 }}
                  className="grid grid-cols-1 md:grid-cols-12 gap-5 pt-2 items-start"
                >
                {/* Left: PhonePe-Styled Fixed-Amount Dynamic QR + Pay via UPI App */}
                <div className="md:col-span-6 rounded-3xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-5 text-center shadow-xs space-y-3.5">
                  <div className="flex items-center justify-center gap-2">
                    <span className="w-8 h-8 rounded-full bg-[#5F259F] text-white font-bold text-sm flex items-center justify-center">
                      पे
                    </span>
                    <span className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
                      PhonePe / UPI Accepted
                    </span>
                  </div>
                  <p className="text-[11px] font-extrabold tracking-widest uppercase text-[#5F259F] dark:text-purple-300">
                    Scan &amp; Pay · ₹{feeAmount.toLocaleString('en-IN')}
                  </p>

                  <div className="bg-white rounded-2xl p-3 inline-flex flex-col items-center justify-center border border-slate-200">
                    {settings.paymentQrUrl ? (
                      <img
                        src={settings.paymentQrUrl}
                        alt={`Official Payment QR for ₹${feeAmount}`}
                        className="w-52 h-52 object-contain rounded-lg"
                      />
                    ) : dynamicQrDataUrl ? (
                      <img
                        src={dynamicQrDataUrl}
                        alt={`UPI QR for ₹${feeAmount}`}
                        className="w-48 h-48 object-contain"
                      />
                    ) : (
                      <div className="w-48 h-48 bg-slate-100 animate-pulse rounded-xl" />
                    )}
                    <p className="mt-2 font-display text-sm font-extrabold text-slate-900">
                      {settings.upiPayeeName}
                    </p>
                    <p className="font-mono-num text-[11px] font-semibold text-slate-500">
                      {settings.upiId}
                    </p>
                  </div>

                  {/* Direct "Pay via UPI App" Button (opens GPay, PhonePe, Paytm on mobile) */}
                  <a
                    href={upiUri}
                    className="w-full py-3.5 px-4 rounded-xl bg-[#0B4F28] hover:bg-[#135D33] text-white font-bold text-sm flex items-center justify-center gap-2 shadow-sm transition-colors"
                  >
                    <Smartphone className="w-4 h-4" />
                    Pay ₹{feeAmount.toLocaleString('en-IN')} via UPI App
                    <ExternalLink className="w-3.5 h-3.5 opacity-80" />
                  </a>

                  <button
                    type="button"
                    onClick={() => void handleCopyUpiId()}
                    className="w-full py-2 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {copiedUpi ? <Check className="w-3.5 h-3.5 text-[#0B4F28]" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedUpi ? 'UPI ID Copied!' : `Copy UPI ID (${settings.upiId})`}
                  </button>

                  <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                    Google Pay, PhonePe, Paytm &amp; BHIM supported.
                  </p>
                </div>

                {/* Right: Upload Payment Screenshot + Enter/Paste UTR */}
                <div className="md:col-span-6 space-y-4">
                  <div
                    className={`rounded-2xl border border-dashed p-4 transition-colors ${
                      validationAttempted && paymentMethod === 'UPI' && !paymentScreenshotUrl
                        ? 'border-red-400 bg-red-50/60 dark:bg-red-950/20'
                        : 'border-slate-300 dark:border-slate-700 bg-[#F7FAF8] dark:bg-slate-800/40'
                    }`}
                  >
                    <p className="text-xs font-bold text-slate-800 dark:text-slate-200 mb-1">
                      1. Upload UPI Payment Screenshot *
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mb-3">
                      After completing payment of ₹{feeAmount.toLocaleString('en-IN')}, attach the payment confirmation screenshot.
                    </p>

                    {paymentScreenshotUrl && (
                      <img
                        src={paymentScreenshotUrl}
                        alt="UPI Payment Screenshot Preview"
                        className="w-full max-h-48 object-contain rounded-xl border border-slate-200 dark:border-slate-700 mb-3 bg-white animate-modal-pop"
                      />
                    )}

                    <label className="w-full py-2.5 px-4 rounded-xl bg-[#0B4F28] hover:bg-[#135D33] text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer">
                      <Upload className="w-4 h-4" />
                      {uploadingScreenshot
                        ? 'Uploading Screenshot...'
                        : paymentScreenshotUrl
                        ? 'Change Payment Screenshot ✓'
                        : 'Select Payment Screenshot from Gallery'}
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => void handleFileUpload(e, 'upi')}
                        className="hidden"
                      />
                    </label>
                  </div>

                  <div className="rounded-2xl border border-slate-200 dark:border-slate-700 p-4 bg-[#F7FAF8] dark:bg-slate-800/40 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <label className="block text-xs font-bold text-slate-800 dark:text-slate-200">
                        2. UPI Transaction ID / UTR Number *
                      </label>
                      <button
                        type="button"
                        onClick={() => void handlePasteUtr()}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-[#0B4F28] dark:text-emerald-400 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <ClipboardPaste className="w-3 h-3 shrink-0" />
                        Paste UTR
                      </button>
                    </div>
                    <input
                      type="text"
                      required={paymentMethod === 'UPI'}
                      minLength={6}
                      value={utr}
                      onChange={(e) => setUtr(e.target.value)}
                      placeholder="Paste or type 12-digit UTR (e.g., 634218904512)"
                      className="w-full px-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm font-mono-num text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0B4F28]"
                    />
                  </div>
                </div>
                </motion.div>
              ) : (
                <motion.div
                  key="qr-reg-cash-panel"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.18 }}
                  className="rounded-2xl bg-[#F7FAF8] dark:bg-slate-800/60 border border-[#DCE8DF] dark:border-slate-700 p-4 flex items-start gap-3"
                >
                  <Banknote className="w-5 h-5 text-[#0B4F28] dark:text-emerald-400 shrink-0 mt-0.5" />
                  <div className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                    <p className="font-bold text-slate-900 dark:text-white">
                      Cash Payment Selected — ₹{feeAmount.toLocaleString('en-IN')}
                    </p>
                    <p className="mt-1">
                      No screenshot or UTR needed. Submit your admission form now and pay ₹{feeAmount.toLocaleString('en-IN')} cash directly to Library Admin at the reception desk for seat approval.
                    </p>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {settings.libraryTerms && settings.libraryTerms.trim() && (
            <div className="rounded-3xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-5 shadow-xs space-y-2">
              <h3 className="font-display text-sm font-extrabold text-[#0B4F28] dark:text-emerald-400">
                Library Terms &amp; Conditions
              </h3>
              <div className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                {settings.libraryTerms}
              </div>
            </div>
          )}

          {error && (
            <div
              ref={errorBannerRef}
              className="p-4 rounded-2xl bg-red-50 dark:bg-red-950/50 border-2 border-red-300 dark:border-red-800 flex items-start gap-2.5 text-sm font-semibold text-red-700 dark:text-red-300 animate-toast-pop"
            >
              <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={
              submitting ||
              uploadingAadhaarFront ||
              uploadingAadhaarBack ||
              uploadingPhoto ||
              uploadingScreenshot
            }
            className="w-full py-4 px-6 rounded-2xl bg-[#0B4F28] hover:bg-[#135D33] disabled:opacity-60 text-white font-bold text-base shadow-md transition-colors cursor-pointer"
          >
            {submitting
              ? 'Submitting Registration to Admin...'
              : `Submit Registration (${
                  selectedSeat ? `Seat ${formatSeatCode(selectedSeat)}` : 'Select Seat'
                } · ₹${feeAmount.toLocaleString('en-IN')} · ${paymentMethod === 'UPI' ? 'Online UPI' : 'Cash'})`}
          </button>
        </form>
      </div>
    </div>
  );
};
