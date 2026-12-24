import React, { useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Briefcase,
  Camera,
  CheckCircle2,
  Clock,
  CreditCard,
  FileCheck2,
  Globe,
  Loader2,
  MessageCircle,
  Moon,
  Phone,
  Printer,
  Search,
  Send,
  Sun,
  Wrench,
} from 'lucide-react';
import { apiRequest, buildWhatsAppUrl } from '../lib/api';
import type {
  CyberCafeInquiry,
  CyberCafeSettings,
  LibrarySettings,
} from '../types';
import { CYBER_CAFE_LOGO_URL } from './BrandLogo';
import { CustomSelect } from './CustomSelect';
import {
  PublicGallerySection,
  SectionSocialLinks,
  WhatsappGroupJoinCard,
} from './GalleryAndSocial';

interface CyberCafePortalProps {
  settings: LibrarySettings;
  cafeSettings: CyberCafeSettings;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onBack: () => void;
}

const DEFAULT_CAFE_WHATSAPP_GROUP_URL =
  'https://chat.whatsapp.com/Jv1nv6YxgjuE5IiKPt02oS?s=cl&p=a&iam=2';

const SERVICE_GROUPS = [
  {
    id: 'biodata-resume',
    title: 'Biodata, Resume & Typing',
    subtitle: 'शादी बायोडाटा, जॉब रिज्यूमे व टाइपिंग',
    icon: Briefcase,
    accent: 'bg-violet-50 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300',
    items: [
      'Marriage / Personal Biodata (Hindi & English Design)',
      'Professional Job Resume & CV Making (PDF + Print)',
      'Hindi / English Typing, Applications & Affidavits',
      'Visiting Card, Poster, Pamphlet & Letterhead Design',
      'School / College Project Front Page & Formatting',
    ],
  },
  {
    id: 'passport-photo',
    title: 'Passport Photos (A4 & A5)',
    subtitle: 'पासपोर्ट साइज फोटो (A4 व A5 शीट)',
    icon: Camera,
    accent: 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300',
    items: [
      'Instant Passport Size Photo Print (Glossy / Matte)',
      'Multiple Passport Photos on A4 Page (16 / 32 / 36+ Copy)',
      'Multiple Passport Photos on A5 Page (8 / 12+ Copy)',
      'Photo Editing, Background Change & Dress / Name-Date Add',
      'Online Form Photo & Signature Resize (KB Compress)',
      '4×6 Photo Print & Postcard / Stamp Size Photo',
    ],
  },
  {
    id: 'exam-forms',
    title: 'Govt Exam & Form Filling',
    subtitle: 'सरकारी नौकरी व परीक्षा फॉर्म',
    icon: Globe,
    accent: 'bg-blue-50 text-[#1D4ED8] dark:bg-blue-950/60 dark:text-blue-400',
    items: [
      'Govt Job Forms (SSC, Railway, UP Police, Agniveer, Bank, TET)',
      'Entrance Exams (NEET, JEE, CUET, Polytechnic, B.Ed, CCC)',
      'School / College Admission, Counselling & Exam Forms',
      'UP Scholarship, Fee Receipt & Renewal Forms',
      'Instant Admit Card, Answer Key & Result Printouts',
    ],
  },
  {
    id: 'citizen-edistrict',
    title: 'Citizen & E-District Services',
    subtitle: 'आय, जाति, निवास, पैन व आधार सेवाएं',
    icon: FileCheck2,
    accent: 'bg-emerald-50 text-[#0B4F28] dark:bg-emerald-950/60 dark:text-emerald-400',
    items: [
      'New / Correction PAN Card & Passport Applications',
      'Income (आय), Caste (जाति) & Domicile (निवास) Certificates',
      'Aadhaar PVC Card / Print, Update Slot & Voter ID Services',
      'Birth / Death Certificate, Parivar Register & Khatauni (खतौनी)',
      'PM Kisan, Ayushman Card, Ration Card & Driving Licence',
    ],
  },
  {
    id: 'printing-docs',
    title: 'Printing, Xerox & Binding',
    subtitle: 'प्रिंटिंग, स्कैनिंग, लेमिनेशन व बाइंडिंग',
    icon: Printer,
    accent: 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-400',
    items: [
      'High-Speed Color & B/W Laser Printing (A4, A5, Legal)',
      'Photocopy (Xerox), Bulk Notes & PDF Printouts',
      'Document Scanning, PDF Convert, Merge & Email Send',
      'ID Card, Marksheet & Certificate Lamination',
      'Project Report, Thesis & Notes Spiral Binding',
      'Document Upload & Online Service Request Support',
    ],
  },
  {
    id: 'student-corner',
    title: 'Student Corner',
    subtitle: 'स्टडी मटेरियल, मॉक टेस्ट व क्विज़',
    icon: BookOpen,
    accent: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300',
    items: [
      'Study Material & Exam Notes',
      'Previous Years Question Papers',
      'Online Quiz & Practice Sets',
      'Daily / Monthly Current Affairs',
      'Mock Test Support & Exam Preparation',
    ],
  },
  {
    id: 'digital-tools',
    title: 'Digital Tools',
    subtitle: 'PDF, फोटो, टाइपिंग व कैलकुलेटर टूल्स',
    icon: Wrench,
    accent: 'bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300',
    items: [
      'PDF Tools (Merge, Split, Compress & Convert)',
      'Photo Tools (Resize, Crop, Background & KB Adjust)',
      'Resume Maker & CV Formatting',
      'Hindi / English Typing Test Practice',
      'Useful Online Calculators (Age, Marks, Percentage, EMI)',
    ],
  },
  {
    id: 'banking-tickets',
    title: 'Banking, Bills & Tickets',
    subtitle: 'मनी ट्रांसफर, टिकट व ऑनलाइन भुगतान',
    icon: CreditCard,
    accent: 'bg-cyan-50 text-cyan-700 dark:bg-cyan-950/60 dark:text-cyan-300',
    items: [
      'Money Transfer, Cash Deposit / Withdrawal (AEPS)',
      'Electricity Bill, Gas Bill, Mobile / DTH & Fastag Recharge',
      'Train Ticket (IRCTC), Flight Ticket & Bus Ticket Booking',
      'Online Exam Fee, Challan & Insurance Premium Payment',
      'New Email ID, Digilocker, ABHA Health Card & E-Shram',
    ],
  },
];

export const CyberCafePortal: React.FC<CyberCafePortalProps> = ({
  settings,
  cafeSettings,
  theme,
  onToggleTheme,
  onBack,
}) => {
  const [serviceSearch, setServiceSearch] = useState('');
  const [activeGroup, setActiveGroup] = useState<string>('all');
  const [inqName, setInqName] = useState('');
  const [inqMobile, setInqMobile] = useState('');
  const [inqCategory, setInqCategory] = useState('Online Govt / Exam Form');
  const [inqDetails, setInqDetails] = useState('');
  const [inqLoading, setInqLoading] = useState(false);
  const [inqError, setInqError] = useState('');
  const [inqSuccess, setInqSuccess] = useState<CyberCafeInquiry | null>(null);

  const cafePhone = cafeSettings.cafeContactMobile?.trim() || '8090483563';
  const whatsappGroupUrl =
    cafeSettings.cyberCafeWhatsappGroupLink === undefined ||
    cafeSettings.cyberCafeWhatsappGroupLink.trim() === ''
      ? DEFAULT_CAFE_WHATSAPP_GROUP_URL
      : cafeSettings.cyberCafeWhatsappGroupLink.trim();

  const normalizedQuery = serviceSearch.trim().toLowerCase();
  const visibleServiceGroups = SERVICE_GROUPS.filter((g) => {
    if (activeGroup !== 'all' && g.id !== activeGroup) return false;
    if (!normalizedQuery) return true;
    if (g.title.toLowerCase().includes(normalizedQuery)) return true;
    if (g.subtitle.toLowerCase().includes(normalizedQuery)) return true;
    return g.items.some((item) => item.toLowerCase().includes(normalizedQuery));
  }).map((g) => {
    if (!normalizedQuery) return g;
    const matched = g.items.filter((item) => item.toLowerCase().includes(normalizedQuery));
    return matched.length > 0 ? { ...g, items: matched } : g;
  });

  const handleInquirySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setInqError('');
    setInqSuccess(null);
    setInqLoading(true);
    try {
      const res = await apiRequest<{ inquiry: CyberCafeInquiry }>('/api/cyber-cafe/inquiries', {
        method: 'POST',
        body: JSON.stringify({
          customerName: inqName,
          mobile: inqMobile,
          serviceCategory: inqCategory,
          details: inqDetails,
        }),
      });
      setInqSuccess(res.inquiry);
      setInqName('');
      setInqMobile('');
      setInqDetails('');
    } catch (err) {
      setInqError(err instanceof Error ? err.message : 'Unable to send inquiry.');
    } finally {
      setInqLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F7FAF8] dark:bg-[#0B120E] text-slate-900 dark:text-slate-100">
      {/* Header */}
      <header className="w-full border-b border-[#DCE8DF] dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer shrink-0"
              aria-label="Back"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <img
              src={CYBER_CAFE_LOGO_URL}
              alt={cafeSettings.cafeName}
              className="w-9 h-9 rounded-xl object-contain bg-white border border-blue-200 p-0.5 shrink-0"
            />
            <div className="min-w-0">
              <span className="font-display text-sm sm:text-base font-extrabold tracking-tight text-[#0F2C5C] dark:text-white block truncate">
                {cafeSettings.cafeName}
              </span>
              <span className="text-[11px] font-semibold text-[#1D4ED8] dark:text-blue-400 block truncate">
                {cafeSettings.cafeTagline} · DIYA&apos;S GROUP
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <a
              href={
                cafeSettings.cafeSocialWhatsapp ||
                cafeSettings.whatsappLink ||
                buildWhatsAppUrl(
                  cafePhone,
                  `Hello ${cafeSettings.cafeName}, I need assistance with an online form or citizen service.`
                )
              }
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-semibold transition-colors"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">WhatsApp Desk</span>
            </a>
            <button
              type="button"
              onClick={onToggleTheme}
              className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
              aria-label="Toggle theme"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-8">
        {/* Hero Intro Card */}
        <div className="rounded-3xl bg-white dark:bg-slate-900 border border-blue-200/80 dark:border-slate-800 p-6 sm:p-8 shadow-xs space-y-5">
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div className="flex items-start gap-4">
              <img
                src={CYBER_CAFE_LOGO_URL}
                alt={cafeSettings.cafeName}
                className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl object-contain bg-white border border-blue-200 p-1 shrink-0"
              />
              <div>
                <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
                  {cafeSettings.cafeName}
                </h1>
                <p className="text-xs sm:text-sm font-bold text-[#1D4ED8] dark:text-blue-400 mt-0.5">
                  {cafeSettings.cafeTagline} · सभी डिजिटल एवं ऑनलाइन सेवाएं एक स्थान पर
                </p>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-2 max-w-2xl">
                  Fast, reliable, and error-free online form filling, government certificates, printing, and citizen services near Bhaduara Petrol Pump, Ghazipur.
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-3 text-xs font-mono-num text-slate-600 dark:text-slate-400">
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-[#0F2C5C] dark:text-blue-400" />
                    {cafeSettings.cafeHours}
                  </span>
                  <a
                    href={`tel:${cafePhone.replace(/\s+/g, '')}`}
                    className="inline-flex items-center gap-1 font-bold text-[#0F2C5C] dark:text-blue-300 hover:underline"
                  >
                    <Phone className="w-3.5 h-3.5" />
                    Contact Us: {cafePhone}
                  </a>
                </div>
              </div>
            </div>
          </div>

          <SectionSocialLinks
            title="Connect With Cyber Cafe"
            links={{
              youtube: cafeSettings.cafeSocialYoutube,
              twitter: cafeSettings.cafeSocialTwitter,
              facebook: cafeSettings.cafeSocialFacebook || cafeSettings.facebookLink,
              instagram: cafeSettings.cafeSocialInstagram || cafeSettings.instagramLink,
              telegram: cafeSettings.cafeSocialTelegram || cafeSettings.telegramLink,
              whatsapp: cafeSettings.cafeSocialWhatsapp,
            }}
          />

          <WhatsappGroupJoinCard
            title="Join Cyber Cafe WhatsApp Group"
            subtitle="Get instant job alerts, admit card updates, scholarship dates & online form notifications."
            url={whatsappGroupUrl}
            accent="blue"
          />
        </div>

        {/* Complete Cyber Cafe Services & Facilities Directory */}
        <section className="space-y-4">
          <div className="rounded-3xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-5 sm:p-6 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white">
                  Cyber Cafe Facilities &amp; All Services
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  बायोडाटा, रिज्यूमे, पासपोर्ट साइज फोटो (A4 / A5 शीट), सरकारी फॉर्म एवं सभी ऑनलाइन सेवाएं
                </p>
              </div>
              <div className="relative w-full sm:w-72">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={serviceSearch}
                  onChange={(e) => setServiceSearch(e.target.value)}
                  placeholder="Search biodata, passport photo, PAN..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-[#0F2C5C]"
                />
              </div>
            </div>

            {/* Category Filter Chips */}
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setActiveGroup('all')}
                className={`px-3 py-1.5 rounded-xl text-[11px] font-bold cursor-pointer transition-colors ${
                  activeGroup === 'all'
                    ? 'bg-[#0F2C5C] text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                All Services ({SERVICE_GROUPS.reduce((acc, g) => acc + g.items.length, 0)})
              </button>
              {SERVICE_GROUPS.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setActiveGroup(g.id)}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-bold cursor-pointer transition-colors ${
                    activeGroup === g.id
                      ? 'bg-[#0F2C5C] text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  {g.title}
                </button>
              ))}
            </div>
          </div>

          {visibleServiceGroups.length === 0 ? (
            <div className="rounded-3xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-8 text-center text-xs font-semibold text-slate-500">
              No matching service found for &quot;{serviceSearch}&quot;. Try contacting us on WhatsApp — we likely do it!
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {visibleServiceGroups.map((grp) => {
                const Icon = grp.icon;
                return (
                  <div
                    key={grp.id}
                    className="rounded-3xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-5 sm:p-6 shadow-xs flex flex-col"
                  >
                    <div className="flex items-center gap-3 mb-4">
                      <div className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${grp.accent}`}>
                        <Icon className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="font-display text-sm sm:text-base font-extrabold text-slate-900 dark:text-white leading-tight">
                          {grp.title}
                        </h3>
                        <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          {grp.subtitle}
                        </p>
                      </div>
                    </div>
                    <ul className="space-y-2.5 text-xs sm:text-[13px] text-slate-600 dark:text-slate-300">
                      {grp.items.map((it) => (
                        <li key={it} className="flex items-start gap-2">
                          <CheckCircle2 className="w-4 h-4 text-[#0B4F28] dark:text-emerald-400 shrink-0 mt-0.5" />
                          <span>{it}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Online Service Request / Inquiry Form */}
        <div className="rounded-3xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-6 sm:p-8 shadow-xs">
          <h2 className="font-display text-xl font-extrabold text-slate-900 dark:text-white">
            Request an Online Service
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Book a service request online before visiting — our Cyber Cafe desk will contact you promptly.
          </p>

          <form onSubmit={handleInquirySubmit} className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Your Full Name *
              </label>
              <input
                type="text"
                required
                value={inqName}
                onChange={(e) => setInqName(e.target.value)}
                placeholder="Enter full name"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-[#0F2C5C]"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Mobile / WhatsApp Number (10 digits) *
              </label>
              <input
                type="tel"
                required
                maxLength={10}
                value={inqMobile}
                onChange={(e) => setInqMobile(e.target.value.replace(/\D/g, '').slice(0, 10))}
                placeholder="Enter 10-digit mobile number"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-mono-num focus:outline-none focus:ring-2 focus:ring-[#0F2C5C]"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Service Category *
              </label>
              <CustomSelect
                title="Select Service Category"
                accent="blue"
                value={inqCategory}
                onChange={(val) => setInqCategory(val)}
                options={[
                  { value: 'Biodata / Resume / Typing', label: 'Biodata / Resume / Typing' },
                  { value: 'Passport Photo (A4 / A5 Print)', label: 'Passport Photo (A4 / A5 Print)' },
                  { value: 'Online Govt / Exam Form', label: 'Online Govt / Exam Form' },
                  {
                    value: 'PAN / Passport / E-District Certificate',
                    label: 'PAN / Passport / E-District Certificate',
                  },
                  {
                    value: 'Color / B&W Printing, Xerox & Binding',
                    label: 'Color / B&W Printing, Xerox & Binding',
                  },
                  {
                    value: 'Money Transfer / Ticket / Bill Payment',
                    label: 'Money Transfer / Ticket / Bill Payment',
                  },
                  { value: 'Scholarship / College Admission', label: 'Scholarship / College Admission' },
                  {
                    value: 'Student Corner (Study Material / Previous Papers / Mock Test)',
                    label: 'Student Corner (Study Material / Previous Papers / Mock Test)',
                  },
                  {
                    value: 'Digital Tools (PDF / Photo / Typing Test / Calculators)',
                    label: 'Digital Tools (PDF / Photo / Typing Test / Calculators)',
                  },
                  { value: 'Other Digital Service', label: 'Other Digital Service' },
                ]}
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Work / Form Details *
              </label>
              <input
                type="text"
                required
                value={inqDetails}
                onChange={(e) => setInqDetails(e.target.value)}
                placeholder="e.g., SSC Form fill-up or Income Certificate renewal"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-[#0F2C5C]"
              />
            </div>

            {inqError && (
              <div className="md:col-span-2 p-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-xs font-semibold text-red-700 dark:text-red-300">
                {inqError}
              </div>
            )}

            {inqSuccess && (
              <div className="md:col-span-2 p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-extrabold text-emerald-800 dark:text-emerald-300">
                    Inquiry Submitted ({inqSuccess.id})
                  </p>
                  <p className="text-xs text-emerald-700 dark:text-emerald-400">
                    We received your request for {inqSuccess.serviceCategory}.
                  </p>
                </div>
                <a
                  href={buildWhatsAppUrl(
                    cafePhone,
                    `Hello ${cafeSettings.cafeName}, I submitted an online inquiry (${inqSuccess.id}):\nName: ${inqSuccess.customerName}\nService: ${inqSuccess.serviceCategory}\nDetails: ${inqSuccess.details}`
                  )}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#16A34A] text-white text-xs font-semibold"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  Send on WhatsApp
                </a>
              </div>
            )}

            <div className="md:col-span-2 flex justify-end">
              <button
                type="submit"
                disabled={inqLoading}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0F2C5C] hover:bg-[#1E3A8A] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                {inqLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                Submit Service Request
              </button>
            </div>
          </form>
        </div>

        {/* Contact Us Banner */}
        <div className="rounded-3xl bg-white dark:bg-slate-900 border border-[#DCE8DF] dark:border-slate-800 p-5 sm:p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#1D4ED8] dark:text-blue-400">
              Contact Us — {cafeSettings.cafeName}
            </p>
            <p className="font-mono-num text-lg font-extrabold text-slate-900 dark:text-white mt-0.5">
              {cafePhone}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {settings.address} · {cafeSettings.cafeEmail}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <a
              href={`tel:${cafePhone.replace(/\s+/g, '')}`}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#0F2C5C] text-white text-xs font-bold"
            >
              <Phone className="w-3.5 h-3.5" />
              Call {cafePhone}
            </a>
            <a
              href={buildWhatsAppUrl(cafePhone, `Hello ${cafeSettings.cafeName}, I need help.`)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#16A34A] text-white text-xs font-bold"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              WhatsApp
            </a>
          </div>
        </div>

        {/* Pre-Login Gallery */}
        <PublicGallerySection
          settings={settings}
          cafeSettings={cafeSettings}
          defaultCategory="cyber-cafe"
          title="Cyber Cafe & DIYA'S GROUP Gallery"
          subtitle="Browse Cyber Cafe, Library & Samrat Ashok Club photos."
        />
      </main>
    </div>
  );
};
