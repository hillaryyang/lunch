import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig(({ command }) => ({
  // the published site lives at hillaryyang.github.io/lunch/, so built links start with /lunch/.
  // the dev server stays at localhost:5173/ as before
  base: command === 'build' ? '/lunch/' : '/',
  devtools: {
    // Remove this `apply` property to enable devtools for build as well
    apply: 'serve',
  },
  plugins: [react()],
}))
