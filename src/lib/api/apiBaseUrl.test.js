import { afterEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_API_BASE_URL, resolveApiBaseUrl, resolveApiOrigin } from './apiBaseUrl'

describe('apiBaseUrl', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('usa a API de produção quando NEXT_PUBLIC_API_BASE_URL não está definida', () => {
    vi.stubEnv('NEXT_PUBLIC_API_BASE_URL', '')

    expect(resolveApiBaseUrl()).toBe(DEFAULT_API_BASE_URL)
    expect(resolveApiOrigin()).toBe(DEFAULT_API_BASE_URL)
  })

  it('usa a URL de NEXT_PUBLIC_API_BASE_URL quando definida', () => {
    vi.stubEnv('NEXT_PUBLIC_API_BASE_URL', 'http://localhost:4000/v1/')

    expect(resolveApiBaseUrl()).toBe('http://localhost:4000/v1/')
  })

  it('reduz a URL da API à origem, sem caminho', () => {
    vi.stubEnv('NEXT_PUBLIC_API_BASE_URL', 'https://staging.api.example.com/v1/')

    expect(resolveApiOrigin()).toBe('https://staging.api.example.com')
  })

  it.each([
    ['sem esquema', 'localhost:4000'],
    ['que não é URL', 'foo'],
    ['só com espaço', ' '],
    ['com protocolo que não é http(s)', 'ftp://api.example.com'],
  ])('falha citando a variável quando a URL vem %s', (_caso, value) => {
    vi.stubEnv('NEXT_PUBLIC_API_BASE_URL', value)

    expect(() => resolveApiBaseUrl()).toThrow(`NEXT_PUBLIC_API_BASE_URL inválida: "${value}"`)
    expect(() => resolveApiOrigin()).toThrow('NEXT_PUBLIC_API_BASE_URL inválida')
  })
})
