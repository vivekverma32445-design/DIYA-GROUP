import React, { useState } from 'react';

export const GROUP_LOGO_URL = '/assets/aistudio/1797234635478_c00d2e6e.png';
export const DEFAULT_LIBRARY_LOGO_URL = '/assets/aistudio/IMG-20261209-WA0036_1__cad6b840.jpg';
export const CYBER_CAFE_LOGO_URL = '/assets/aistudio/IMG-20261213-WA0069_c2a6b804.jpg';
export const SAMRAT_CLUB_LOGO_URL = '/assets/aistudio/IMG-20261213-WA0067_a3210b7d.jpg';
export const SAMRAT_CLUB_BANNER_URL = '/assets/aistudio/IMG-20261213-WA0070_6f215fdf.jpg';
export const EXAM_CONTROLLER_SIGN_URL = '/assets/exam-controller-sign.png';

interface BrandLogoProps {
  customLogoUrl?: string | null;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  variant?: 'library' | 'group' | 'cyber' | 'samrat';
  className?: string;
}

const SIZE_MAP = {
  sm: 'w-9 h-9 p-0.5 rounded-xl',
  md: 'w-11 h-11 p-0.5 rounded-xl',
  lg: 'w-16 h-16 p-1 rounded-2xl',
  xl: 'w-24 h-24 p-1.5 rounded-3xl',
};

export const BrandLogo: React.FC<BrandLogoProps> = ({
  customLogoUrl,
  size = 'md',
  variant = 'library',
  className = '',
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  const defaultSrc =
    variant === 'group'
      ? GROUP_LOGO_URL
      : variant === 'cyber'
      ? CYBER_CAFE_LOGO_URL
      : variant === 'samrat'
      ? SAMRAT_CLUB_LOGO_URL
      : DEFAULT_LIBRARY_LOGO_URL;

  const logoSrc = customLogoUrl || defaultSrc;

  const borderClass =
    variant === 'group'
      ? 'border-blue-200/80 dark:border-blue-800/60'
      : variant === 'cyber'
      ? 'border-indigo-200/80 dark:border-indigo-800/60'
      : variant === 'samrat'
      ? 'border-amber-300/80 dark:border-amber-800/60'
      : 'border-[#C7E0CF] dark:border-emerald-900/60';

  const altText =
    variant === 'group'
      ? "DIYA'S GROUP Logo"
      : variant === 'cyber'
      ? "Diya's Cyber Cafe Logo"
      : variant === 'samrat'
      ? 'Samrat Ashok Club Logo'
      : "Diya's The Vision Digital Library Logo";

  if (!imgFailed) {
    return (
      <div
        className={`${SIZE_MAP[size]} overflow-hidden bg-white border ${borderClass} flex items-center justify-center shrink-0 shadow-xs ${className}`}
      >
        <img
          src={logoSrc}
          alt={altText}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-contain rounded-lg"
        />
      </div>
    );
  }

  return (
    <div
      className={`${SIZE_MAP[size]} bg-gradient-to-br from-[#0F2C5C] to-[#1D4ED8] border border-blue-700 flex items-center justify-center shrink-0 shadow-sm ${className}`}
      aria-label={altText}
    >
      <svg
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-[70%] h-[70%]"
      >
        <path
          d="M32 7L53 18.5V35.5C53 46.2 43.8 53.6 32 57.5C20.2 53.6 11 46.2 11 35.5V18.5L32 7Z"
          stroke="#E6C36A"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        <path
          d="M19.5 33.5C23.5 30.8 27.8 31.6 32 34.5C36.2 31.6 40.5 30.8 44.5 33.5V44.8C40.5 42.1 36.2 42.9 32 45.8C27.8 42.9 23.5 42.1 19.5 44.8V33.5Z"
          fill="#FFFFFF"
        />
        <circle cx="32" cy="23.5" r="4" fill="#E6C36A" />
      </svg>
    </div>
  );
};
