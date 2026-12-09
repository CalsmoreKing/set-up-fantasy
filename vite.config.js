import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  define: {
    'import.meta.env.VITE_DEPLOYMENT_ENV': JSON.stringify(process.env.VERCEL_ENV || 'local'),
  },
  server: { host: '0.0.0.0', port: 3000, allowedHosts: ['.e2b.app'] },
  build: {
    rollupOptions: {
      input: {
        main: new URL('./index.html', import.meta.url).pathname,
        prototype2027: new URL('./prototype-2027.html', import.meta.url).pathname,
      },
    },
  },
})
