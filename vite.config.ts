/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import { configDefaults } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// 네이티브(Capacitor) 빌드에선 서비스워커를 끈다(iOS WKWebView 미지원·캐시 충돌).
const isNative = process.env.CAPACITOR_BUILD === 'true'

export default defineConfig({
  base: './',
  define: {
    __BUILD__: JSON.stringify(new Date().toISOString().slice(0, 16).replace('T', ' ')),
  },
  plugins: [
    react(),
    ...(isNative
      ? []
      : [VitePWA({
          registerType: 'autoUpdate',
          workbox: {
            importScripts: ['sw-notify.js'], // 알림 탭 → 앱 복귀 핸들러
          },
          manifest: {
            name: 'GritSet',
            short_name: 'GritSet',
            start_url: './',
            display: 'standalone',
            background_color: '#f4f5f7',
            theme_color: '#2563eb',
            icons: [
              { src: 'icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any maskable' },
              { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
            ],
          },
        })]),
  ],
  test: {
    exclude: [...configDefaults.exclude, 'docs/**'],
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test-setup.ts'],
  },
})
