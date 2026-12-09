import react from '@vitejs/plugin-react'
import { loadEnv, type Plugin } from 'vite'
import { defineConfig } from 'vitest/config'

/** Serves Neon Auth from this site's /api/auth so its session cookie is first-party (Safari blocks third-party ones). */
function neonAuthProxy(authUrl: string): Plugin {
  return {
    name: 'neon-auth-proxy',
    config: () => ({
      server: {
        proxy: {
          '/api/auth': {
            target: authUrl,
            changeOrigin: true,
            rewrite: (path) => path.replace(/^\/api\/auth/, ''),
          },
        },
      },
    }),
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: '_redirects', source: `/api/auth/* ${authUrl}/:splat 200!\n` })
    },
  }
}

export default defineConfig(({ mode }) => {
  const authUrl = loadEnv(mode, process.cwd(), 'VITE_').VITE_NEON_AUTH_URL?.trim()
  return {
    plugins: [react(), authUrl ? neonAuthProxy(authUrl) : null],
    test: {
      environment: 'node',
      include: ['src/**/*.test.ts', 'db/**/*.test.ts'],
    },
  }
})
