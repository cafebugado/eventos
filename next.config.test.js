import { afterEach, describe, expect, it, vi } from 'vitest'
import nextConfig from './next.config.mjs'
import { DEFAULT_API_BASE_URL } from './src/lib/api/apiBaseUrl.js'

async function loadSecurityHeaders() {
  vi.resetModules()
  const { default: config } = await import('./next.config.mjs')
  const [rule] = await config.headers()
  return rule.headers
}

function connectSrc(headers) {
  const csp = headers.find((header) => header.key === 'Content-Security-Policy').value
  return csp.split('; ').find((directive) => directive.startsWith('connect-src'))
}

describe('next.config', () => {
  // As metas sentry-trace/baggage mudam a cada renderização; numa rota ISR
  // isso faz a Vercel cobrar uma escrita a cada regeneração, mesmo sem dado
  // novo. O withSentryConfig liga a opção sozinho, então a config precisa
  // removê-la depois de aplicar o wrapper.
  it('não emite metas de trace do Sentry no HTML das páginas', () => {
    expect(nextConfig.experimental?.clientTraceMetadata).toBeUndefined()
  })

  it('mantém os security headers em todas as rotas', async () => {
    const [rule] = await nextConfig.headers()

    expect(rule.source).toBe('/:path*')
    expect(rule.headers.map((header) => header.key)).toContain('Content-Security-Policy')
  })

  describe('security headers', () => {
    afterEach(() => {
      vi.unstubAllEnvs()
    })

    it('libera a API de produção no connect-src quando NEXT_PUBLIC_API_BASE_URL não está definida', async () => {
      vi.stubEnv('NEXT_PUBLIC_API_BASE_URL', '')

      const headers = await loadSecurityHeaders()

      expect(connectSrc(headers)).toContain(` ${DEFAULT_API_BASE_URL} `)
    })

    it('libera no connect-src a origem de NEXT_PUBLIC_API_BASE_URL em vez da API de produção', async () => {
      vi.stubEnv('NEXT_PUBLIC_API_BASE_URL', 'http://localhost:4000/v1/')

      const headers = await loadSecurityHeaders()

      expect(connectSrc(headers)).toContain(" 'self' http://localhost:4000 ")
      expect(connectSrc(headers)).not.toContain(DEFAULT_API_BASE_URL)
    })

    it('não envia o header obsoleto X-XSS-Protection', async () => {
      const headers = await loadSecurityHeaders()

      expect(headers.map((header) => header.key)).not.toContain('X-XSS-Protection')
    })
  })
})
