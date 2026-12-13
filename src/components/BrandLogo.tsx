import React, { useState } from 'react';

export const DEFAULT_LIBRARY_LOGO_URL = '/assets/aistudio/IMG-20261209-WA0036_1__cad6b840.jpg';

interface BrandLogoProps {
  customLogoUrl?: string | null;
  size?: 'sm' | 'md' | 'lg' | 'xl';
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
  className = '',
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const logoSrc = customLogoUrl || DEFAULT_LIBRARY_LOGO_URL;

  if (!imgFailed) {
    return (
      <div
        className={`${SIZE_MAP[size]} overflow-hidden bg-white border border-[#C7E0CF] dark:border-emerald-900/60 flex items-center justify-center shrink-0 shadow-xs ${className}`}
      >
        <img
          src={logoSrc}
          alt="Diya's Digital Library Logo"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-contain rounded-lg"
        />
      </div>
    );
  }

  return (
    <div
      className={`${SIZE_MAP[size]} bg-gradient-to-br from-[#0B4F28] to-[#135D33] border border-[#1B7340] flex items-center justify-center shrink-0 shadow-sm ${className}`}
      aria-label="Diya's Digital Library Emblem"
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
