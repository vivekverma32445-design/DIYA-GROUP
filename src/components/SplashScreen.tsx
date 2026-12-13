import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { DEFAULT_LIBRARY_LOGO_URL } from './BrandLogo';

interface SplashScreenProps {
  visible: boolean;
  customLogoUrl?: string | null;
  libraryName?: string;
}

export const SplashScreen: React.FC<SplashScreenProps> = ({
  visible,
  customLogoUrl,
  libraryName = "Diya's Digital Library",
}) => {
  const logoSrc = customLogoUrl || DEFAULT_LIBRARY_LOGO_URL;

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="launch-splash"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, scale: 1.03 }}
          transition={{ duration: 0.38, ease: [0.22, 1, 0.36, 1] }}
          className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-gradient-to-b from-[#E7F5EC] via-[#F7FAF8] to-[#FFFFFF] dark:from-[#08120C] dark:via-[#0B120E] dark:to-[#0F1A14] px-6 select-none overflow-hidden"
        >
          {/* Ambient radial glow */}
          <motion.div
            initial={{ opacity: 0.4, scale: 0.7 }}
            animate={{ opacity: 1, scale: 1.2 }}
            transition={{ duration: 1.1, ease: 'easeOut' }}
            className="absolute w-[380px] h-[380px] sm:w-[460px] sm:h-[460px] rounded-full bg-gradient-to-tr from-[#0B4F28]/18 via-emerald-400/15 to-amber-400/20 blur-3xl pointer-events-none"
          />

          {/* Center Logo Showcase */}
          <div className="relative flex flex-col items-center">
            {/* Expanding Pulse Rings */}
            <motion.div
              initial={{ scale: 0.8, opacity: 0.65 }}
              animate={{ scale: [0.85, 1.38], opacity: [0.6, 0] }}
              transition={{ duration: 1.35, repeat: Infinity, ease: 'easeOut' }}
              className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-44 h-44 sm:w-52 sm:h-52 rounded-[2.2rem] border-2 border-[#0B4F28]/35 dark:border-emerald-400/35 pointer-events-none"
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

            {/* Animated Logo Medallion */}
            <motion.div
              initial={{ opacity: 0.3, scale: 0.72, y: 16, rotate: -3 }}
              animate={{ opacity: 1, scale: 1, y: 0, rotate: 0 }}
              transition={{
                type: 'spring',
                stiffness: 260,
                damping: 18,
                mass: 0.85,
              }}
              className="relative w-36 h-36 sm:w-44 sm:h-44 rounded-[2rem] bg-white/95 dark:bg-white p-2.5 shadow-2xl shadow-[#0B4F28]/20 border-2 border-[#C7E0CF] dark:border-emerald-700/70 overflow-hidden flex items-center justify-center"
            >
              <motion.img
                src={logoSrc}
                alt={libraryName}
                initial={{ opacity: 0.7, scale: 0.92 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.35 }}
                className="w-full h-full object-contain rounded-2xl"
              />

              {/* Diagonal Shine Sweep */}
              <motion.div
                initial={{ x: '-140%' }}
                animate={{ x: '220%' }}
                transition={{ duration: 0.95, delay: 0.15, ease: 'easeInOut' }}
                className="absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-white/75 to-transparent -skew-x-12 pointer-events-none"
              />
            </motion.div>
          </div>

          {/* Immediate Brand Typography */}
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.38, ease: 'easeOut' }}
            className="mt-6 text-center max-w-xs"
          >
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0B4F28] dark:text-emerald-400">
              {libraryName}
            </h1>
            <p className="mt-1 text-xs font-bold uppercase tracking-widest text-[#B47B19] dark:text-amber-400">
              Diya&apos;s Library · Bhaduara, Ghazipur
            </p>
          </motion.div>

          {/* Animated Progress Bar */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.25 }}
            className="mt-6 w-48 h-1.5 rounded-full bg-[#D5E7DC] dark:bg-slate-800 overflow-hidden"
          >
            <motion.div
              initial={{ width: '0%' }}
              animate={{ width: '100%' }}
              transition={{ duration: 1.25, ease: [0.22, 1, 0.36, 1] }}
              className="h-full rounded-full bg-gradient-to-r from-[#0B4F28] via-[#16A34A] to-amber-500"
            />
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
