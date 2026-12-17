import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { GROUP_LOGO_URL } from './BrandLogo';

interface SplashScreenProps {
  visible: boolean;
  customLogoUrl?: string | null;
  libraryName?: string;
}

export const SplashScreen: React.FC<SplashScreenProps> = ({
  visible,
}) => {
  const logoSrc = GROUP_LOGO_URL;

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="launch-splash"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, scale: 1.03 }}
          transition={{ duration: 0.38, ease: [0.22, 1, 0.36, 1] }}
          className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-gradient-to-b from-[#EEF4FF] via-[#F7FAF8] to-[#FFFFFF] dark:from-[#08101E] dark:via-[#0B120E] dark:to-[#0F172A] px-6 select-none overflow-hidden"
        >
          {/* Ambient radial glow */}
          <motion.div
            initial={{ opacity: 0.4, scale: 0.7 }}
            animate={{ opacity: 1, scale: 1.2 }}
            transition={{ duration: 1.1, ease: 'easeOut' }}
            className="absolute w-[380px] h-[380px] sm:w-[460px] sm:h-[460px] rounded-full bg-gradient-to-tr from-[#0F2C5C]/18 via-blue-400/15 to-amber-400/20 blur-3xl pointer-events-none"
          />

          {/* Center Logo Showcase */}
          <div className="relative flex flex-col items-center">
            <motion.div
              initial={{ scale: 0.8, opacity: 0.65 }}
              animate={{ scale: [0.85, 1.38], opacity: [0.6, 0] }}
              transition={{ duration: 1.35, repeat: Infinity, ease: 'easeOut' }}
              className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-44 h-44 sm:w-52 sm:h-52 rounded-[2.2rem] border-2 border-[#0F2C5C]/30 dark:border-blue-400/35 pointer-events-none"
            />
            <motion.div
              initial={{ scale: 0.9, opacity: 0.45 }}
              animate={{ scale: [0.95, 1.54], opacity: [0.45, 0] }}
              transition={{
                duration: 1.35,
                delay: 0.25,
                repeat: Infinity,
                ease: 'easeOut',
              }}
              className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-44 h-44 sm:w-52 sm:h-52 rounded-[2.4rem] border-2 border-amber-500/35 pointer-events-none"
            />

            <motion.div
              initial={{ opacity: 0.3, scale: 0.72, y: 16, rotate: -3 }}
              animate={{ opacity: 1, scale: 1, y: 0, rotate: 0 }}
              transition={{
                type: 'spring',
                stiffness: 260,
                damping: 18,
                mass: 0.85,
              }}
              className="relative w-36 h-36 sm:w-44 sm:h-44 rounded-[2rem] bg-white p-2 shadow-2xl shadow-[#0F2C5C]/20 border-2 border-blue-100 overflow-hidden flex items-center justify-center"
            >
              <motion.img
                src={logoSrc}
                alt="DIYA'S GROUP"
                initial={{ opacity: 0.7, scale: 0.92 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.35 }}
                className="w-full h-full object-contain rounded-2xl"
              />

              <motion.div
                initial={{ x: '-140%' }}
                animate={{ x: '220%' }}
                transition={{ duration: 0.95, delay: 0.15, ease: 'easeInOut' }}
                className="absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-white/75 to-transparent -skew-x-12 pointer-events-none"
              />
            </motion.div>
          </div>

          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.38, ease: 'easeOut' }}
            className="mt-6 text-center max-w-xs"
          >
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0F2C5C] dark:text-white">
              DIYA&apos;S GROUP
            </h1>
            <p className="mt-1 text-xs font-bold tracking-wide text-[#B47B19] dark:text-amber-400">
              आपका विश्वास, हमारी सेवा
            </p>
            <p className="mt-1 text-[11px] font-semibold uppercase tracking-widest text-slate-500 dark:text-slate-400">
              Digital Library &amp; Cyber Cafe · Bhaduara
            </p>
          </motion.div>

          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.25 }}
            className="mt-6 w-48 h-1.5 rounded-full bg-blue-100 dark:bg-slate-800 overflow-hidden"
          >
            <motion.div
              initial={{ width: '0%' }}
              animate={{ width: '100%' }}
              transition={{ duration: 1.25, ease: [0.22, 1, 0.36, 1] }}
              className="h-full rounded-full bg-gradient-to-r from-[#0F2C5C] via-[#1D4ED8] to-amber-500"
            />
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
