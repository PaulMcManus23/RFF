// Storybook's Vite config: the app's, without public/. Stories use made-up seasons, and public/data
// holds the real league on a dev machine, so it must never be copied into a Storybook build.
// The images stories need come in through staticDirs (main.ts).
import { defineConfig, type UserConfig } from 'vite'
import app from '../vite.config'

export default defineConfig((env): UserConfig => ({
  ...(typeof app === 'function' ? app(env) : app),
  publicDir: false,
}))
