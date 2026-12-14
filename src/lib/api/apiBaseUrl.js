export const DEFAULT_API_BASE_URL = 'https://v3.api.eventoscafebugado.cafebugado.com.br'

const ALLOWED_PROTOCOLS = ['http:', 'https:']

function isHttpUrl(value) {
  try {
    return ALLOWED_PROTOCOLS.includes(new URL(value).protocol)
  } catch {
    return false
  }
}

export function resolveApiBaseUrl() {
  const baseUrl = process.env.NEXT_PUBLIC_API_BASE_URL || DEFAULT_API_BASE_URL
  if (!isHttpUrl(baseUrl)) {
    throw new Error(
      `NEXT_PUBLIC_API_BASE_URL inválida: "${baseUrl}". Use uma URL http(s) completa, como http://localhost:4000`
    )
  }
  return baseUrl
}

export function resolveApiOrigin() {
  return new URL(resolveApiBaseUrl()).origin
}
