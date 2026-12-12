import { captureError } from './sentry.js'

const DEFAULT_TIMEOUT = 15000
const MAX_RETRIES = 2
const RETRY_DELAY = 1000

class TimeoutError extends Error {
  constructor(ms) {
    super(`Request timeout após ${ms}ms`)
    this.name = 'TimeoutError'
  }
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

// Códigos de erro do undici (fetch nativo do Node, usado nas funções
// serverless da Vercel onde as páginas force-dynamic rodam) pra falha de
// conexão/timeout — bem diferentes das mensagens de erro do fetch do
// browser ('Failed to fetch', 'NetworkError') que os checks abaixo já
// cobriam.  iSemsso, qualquer instabilidade de rede no servidor nunca era
// retentada: a primeira tentativa falhava e o erro subia na hora.
const NODE_NETWORK_ERROR_CODES = new Set([
  'ECONNRESET',
  'ECONNREFUSED',
  'ENOTFOUND',
  'ETIMEDOUT',
  'EAI_AGAIN',
  'UND_ERR_CONNECT_TIMEOUT',
  'UND_ERR_HEADERS_TIMEOUT',
  'UND_ERR_BODY_TIMEOUT',
  'UND_ERR_SOCKET',
])

/**
 * Executa uma função async com timeout e retry automático.
 * Retry só ocorre para erros de rede/timeout, não para erros de negócio.
 */
export async function withRetry(fn, options = {}) {
  const { timeout = DEFAULT_TIMEOUT, retries = MAX_RETRIES, context = '' } = options
  const controller = new AbortController()
  let timeoutId
  let lastError

  const timeoutPromise = new Promise((_, reject) => {
    timeoutId = setTimeout(() => {
      const timeoutError = new TimeoutError(timeout)
      controller.abort(timeoutError)
      reject(timeoutError)
    }, timeout)
  })

  try {
    for (let attempt = 0; attempt <= retries; attempt++) {
      if (controller.signal.aborted) {
        lastError = controller.signal.reason ?? new Error('Request aborted')
        break
      }

      try {
        return await Promise.race([
          Promise.resolve().then(() => fn(controller.signal)),
          timeoutPromise,
        ])
      } catch (error) {
        lastError = controller.signal.aborted ? (controller.signal.reason ?? error) : error

        const isRetryable =
          error instanceof TimeoutError ||
          error?.message?.includes('Failed to fetch') ||
          error?.message?.includes('NetworkError') ||
          error?.message?.includes('fetch failed') ||
          error?.code === 'NETWORK_ERROR' ||
          error?.status >= 500 ||
          NODE_NETWORK_ERROR_CODES.has(error?.code) ||
          NODE_NETWORK_ERROR_CODES.has(error?.cause?.code)

        if (!isRetryable || controller.signal.aborted || attempt >= retries) {
          break
        }

        const delay = RETRY_DELAY * Math.pow(2, attempt)

        try {
          await Promise.race([wait(delay), timeoutPromise])
        } catch (timeoutError) {
          lastError = controller.signal.reason ?? timeoutError
          break
        }
      }
    }
    const status = lastError?.status ?? lastError?.cause?.status

    if (status == null || (status >= 500 && status < 600)) {
      captureError(lastError, { context, retries })
    }
    throw lastError
  } finally {
    clearTimeout(timeoutId)
  }
}
