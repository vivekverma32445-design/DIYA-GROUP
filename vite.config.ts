import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

function cleanEnv(raw: string | undefined): string {
  return String(raw || '')
    .trim()
    .replace(/^["']+|["']+$/g, '')
    .trim();
}

export default defineConfig(() => {
  const fbApiKey = cleanEnv(process.env.VITE_FIREBASE_API_KEY || process.env.apiKey);
  const fbAuthDomain = cleanEnv(process.env.VITE_FIREBASE_AUTH_DOMAIN || process.env.authDomain);
  const fbProjectId = cleanEnv(process.env.VITE_FIREBASE_PROJECT_ID || process.env.projectId);
  const fbStorageBucket = cleanEnv(
    process.env.VITE_FIREBASE_STORAGE_BUCKET || process.env.storageBucket
  );
  const fbMessagingSenderId = cleanEnv(
    process.env.VITE_FIREBASE_MESSAGING_SENDER_ID || process.env.messagingSenderId
  );
  const fbAppId = cleanEnv(process.env.VITE_FIREBASE_APP_ID || process.env.appId);
  const fbMeasurementId = cleanEnv(
    process.env.VITE_FIREBASE_MEASUREMENT_ID || process.env.measurementId
  );

  return {
    define: {
      __DIYA_FIREBASE_WEB_CONFIG__: JSON.stringify({
        apiKey: fbApiKey,
        authDomain: fbAuthDomain,
        projectId: fbProjectId,
        storageBucket: fbStorageBucket,
        messagingSenderId: fbMessagingSenderId,
        appId: fbAppId,
        measurementId: fbMeasurementId,
      }),
      'import.meta.env.VITE_FIREBASE_API_KEY': JSON.stringify(fbApiKey),
      'import.meta.env.VITE_FIREBASE_AUTH_DOMAIN': JSON.stringify(fbAuthDomain),
      'import.meta.env.VITE_FIREBASE_PROJECT_ID': JSON.stringify(fbProjectId),
      'import.meta.env.VITE_FIREBASE_STORAGE_BUCKET': JSON.stringify(fbStorageBucket),
      'import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID': JSON.stringify(fbMessagingSenderId),
      'import.meta.env.VITE_FIREBASE_APP_ID': JSON.stringify(fbAppId),
      'import.meta.env.VITE_FIREBASE_MEASUREMENT_ID': JSON.stringify(fbMeasurementId),
    },
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        useCredentials: true,
        includeAssets: [
          'favicon.png',
          'apple-touch-icon.png',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-512x512.png',
          'library-card-front.jpg',
          'library-card-facilities.jpg',
          'assets/aistudio/1797234635478_c00d2e6e.png',
          'assets/aistudio/IMG-20261209-WA0035_a07bbdab.jpg',
          'assets/aistudio/IMG-20261209-WA0036_1__cad6b840.jpg',
          'assets/aistudio/IMG-20261209-WA0036_2__cad6b840.jpg',
          'assets/aistudio/IMG-20261209-WA0037_ff3c77c2.jpg',
          'assets/aistudio/IMG-20261209-WA0042_1ea0b5c9.jpg',
          'assets/aistudio/IMG-20261213-WA0067_a3210b7d.jpg',
          'assets/aistudio/IMG-20261213-WA0069_c2a6b804.jpg',
          'assets/aistudio/IMG-20261213-WA0070_6f215fdf.jpg',
        ],
        manifest: {
          id: '/',
          name: "DIYA'S GROUP",
          short_name: "DIYA'S GROUP",
          description:
            "DIYA'S GROUP Official Portal — Diya's The Vision Digital Library & Diya's Cyber Cafe, Near Bhaduara Petrol Pump, Ghazipur (UP).",
          theme_color: '#0F2C5C',
          background_color: '#FFFFFF',
          display: 'standalone',
          orientation: 'portrait-primary',
          start_url: '/',
          scope: '/',
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          cleanupOutdatedCaches: true,
          skipWaiting: true,
          clientsClaim: true,
          globPatterns: ['**/*.{js,css,html,ico,png,jpg,svg,woff,woff2}'],
          globIgnores: ['assets/aistudio/**'],
          maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
          navigateFallbackDenylist: [/^\/api\//, /^\/uploads\//, /^\/robots\.txt$/, /^\/sitemap\.xml$/],
          runtimeCaching: [
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: false,
          type: 'module',
        },
      }),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
