import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import { withRetry } from './apiClient'
import { captureError } from './sentry.js'

vi.mock('./sentry.js', () => ({
  captureError: vi.fn(),
}))

describe('withRetry', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.clearAllMocks()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('retenta e resolve quando o Node lança TypeError("fetch failed") com cause.code de rede (undici)', async () => {
    const networkError = Object.assign(new TypeError('fetch failed'), {
      cause: { code: 'ECONNREFUSED' },
    })
    const fn = vi.fn().mockRejectedValueOnce(networkError).mockResolvedValueOnce('ok')

    const promise = withRetry(fn, { context: 'test' })
    await vi.runAllTimersAsync()

    await expect(promise).resolves.toBe('ok')
    expect(fn).toHaveBeenCalledTimes(2)
  })

  it('retenta quando error.code é um código de rede do undici (ex.: timeout de conexão)', async () => {
    const timeoutError = Object.assign(new Error('connect timeout'), {
      code: 'UND_ERR_CONNECT_TIMEOUT',
    })
    const fn = vi.fn().mockRejectedValueOnce(timeoutError).mockResolvedValueOnce('ok')

    const promise = withRetry(fn, { context: 'test' })
    await vi.runAllTimersAsync()

    await expect(promise).resolves.toBe('ok')
    expect(fn).toHaveBeenCalledTimes(2)
  })

  it('continua retentando mensagens de erro de rede do browser (Failed to fetch / NetworkError)', async () => {
    const browserError = new TypeError('Failed to fetch')
    const fn = vi.fn().mockRejectedValueOnce(browserError).mockResolvedValueOnce('ok')

    const promise = withRetry(fn, { context: 'test' })
    await vi.runAllTimersAsync()

    await expect(promise).resolves.toBe('ok')
    expect(fn).toHaveBeenCalledTimes(2)
  })

  it('não retenta erros de negócio (ex.: 404 respondido pela API)', async () => {
    const businessError = Object.assign(new Error('GET /events respondeu 404'), { status: 404 })
    const fn = vi.fn().mockRejectedValue(businessError)

    const promise = withRetry(fn, { context: 'test' })
    const expectation = expect(promise).rejects.toBe(businessError)
    await vi.runAllTimersAsync()

    await expectation
    expect(fn).toHaveBeenCalledTimes(1)
  })

  it('permite suprimir a captura de um erro esperado sem alterar o retry', async () => {
    const notFoundError = Object.assign(new Error('Evento não publicado'), { status: 404 })
    const fn = vi.fn().mockRejectedValue(notFoundError)
    const promise = withRetry(fn, {
      retries: 0,
      shouldCaptureError: (error) => error.status !== 404,
    })
    const expectation = expect(promise).rejects.toBe(notFoundError)
    await vi.runAllTimersAsync()

    await expectation
    expect(fn).toHaveBeenCalledTimes(1)
    expect(captureError).not.toHaveBeenCalled()
  })

  it('pode abortar a requisição quando o timeout específico está habilitado', async () => {
    const externalController = new AbortController()
    let requestSignal
    const fn = vi.fn(
      (signal) =>
        new Promise((resolve, reject) => {
          requestSignal = signal
          signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')))
        })
    )
    const promise = withRetry(fn, {
      timeout: 10,
      retries: 0,
      abortOnTimeout: true,
      signal: externalController.signal,
    })
    const expectation = expect(promise).rejects.toMatchObject({ name: 'TimeoutError' })
    await vi.advanceTimersByTimeAsync(10)

    await expectation
    expect(fn).toHaveBeenCalledTimes(1)
    expect(requestSignal).not.toBe(externalController.signal)
    expect(requestSignal.aborted).toBe(true)
    expect(externalController.signal.aborted).toBe(false)
  })

  it('cancela a requisição com o signal externo quando timeout também está habilitado', async () => {
    const externalController = new AbortController()
    const fn = vi.fn(
      (signal) =>
        new Promise((resolve, reject) => {
          signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')))
        })
    )
    const promise = withRetry(fn, {
      timeout: 1000,
      retries: 2,
      abortOnTimeout: true,
      signal: externalController.signal,
    })
    const expectation = expect(promise).rejects.toMatchObject({ name: 'AbortError' })

    externalController.abort()
    await expectation

    expect(fn).toHaveBeenCalledTimes(1)
    expect(captureError).not.toHaveBeenCalled()
  })

  it('desiste depois do número máximo de tentativas mesmo com erro retentável', async () => {
    const networkError = Object.assign(new TypeError('fetch failed'), {
      cause: { code: 'ETIMEDOUT' },
    })
    const fn = vi.fn().mockRejectedValue(networkError)

    const promise = withRetry(fn, { context: 'test', retries: 2 })
    const expectation = expect(promise).rejects.toBe(networkError)
    await vi.runAllTimersAsync()

    await expectation
    expect(fn).toHaveBeenCalledTimes(3)
  })
})
