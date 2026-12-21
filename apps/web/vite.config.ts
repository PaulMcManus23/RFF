/// <reference types="vitest/config" />
import path from 'path'
import { defineConfig, loadEnv, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { tanstackRouter } from '@tanstack/router-plugin/vite'
import { playwright } from '@vitest/browser-playwright'
import { rm } from 'fs/promises'

/**
 * public/data holds exported league seasons on a dev machine (gitignored). A build that talks to
 * the API must never ship them, so drop the folder from the output.
 */
function leaveOutLeagueData(enabled: boolean): Plugin {
  let outDir = 'dist'
  return {
    name: 'rff-leave-out-league-data',
    apply: 'build',
    configResolved: (config) => {
      outDir = path.resolve(config.root, config.build.outDir)
    },
    closeBundle: async () => {
      if (enabled)
        await rm(path.join(outDir, 'data'), { recursive: true, force: true })
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  // './' lets a preview build run from any folder; Static Web Apps serves from '/'.
  base: process.env.VITE_BASE ?? '/',
  plugins: [
    tanstackRouter({
      target: 'react',
      autoCodeSplitting: true,
    }),
    react(),
    tailwindcss(),
    leaveOutLeagueData(
      loadEnv(mode, process.cwd(), 'VITE_').VITE_LEAGUE_GATEWAY === 'http'
    ),
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  // Pre-bundle what browser tests import so Vite doesn't reload mid-run on a cold cache (CI).
  optimizeDeps: {
    include: [
      '@tanstack/react-query',
      'sonner',
      'zustand',
      'cmdk',
      'vitest-browser-react',
      'react-dom/client',
    ],
  },
  test: {
    silent: 'passed-only',
    unstubEnvs: true,
    browser: {
      enabled: true,
      // CHROMIUM_PATH points at an already-installed Chromium (CI images, cloud dev boxes).
      provider: playwright(
        process.env.CHROMIUM_PATH
          ? { launchOptions: { executablePath: process.env.CHROMIUM_PATH } }
          : {}
      ),
      instances: [{ browser: 'chromium' }],
    },
    coverage: {
      // include: ['src/**/*.{js,jsx,ts,tsx}'], // Uncomment to expand the report to all src/**/* so untested modules appear as 0% coverage.
      exclude: [
        'src/components/ui/**',
        'src/assets/**',
        'src/tanstack-table.d.ts',
        'src/routeTree.gen.ts',
        'src/test-utils/**',
        'src/routes/**',
      ],
    },
  },
}))
