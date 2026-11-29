import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react-swc'
import { env } from 'node:process'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: env.CMS_DEV_TARGET ? {
    proxy: {
      '/api/cms/': { target: env.CMS_DEV_TARGET, secure: false },
    },
  } : undefined,
})
