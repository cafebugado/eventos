import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import { withRetry } from './apiClient'

vi.mock('./sentry.js', () => ({
  captureError: vi.fn(),
}))

describe('withRetry', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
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

  it('não envia erros de negócio para o Sentry)', async () => {
    const businessError = Object.assign(new Error('GET /events respondeu 404'), { status: 404 })
    const fn = vi.fn().mockRejectedValue(businessError)
    const { captureError } = await import('./sentry.js')

    const promise = withRetry(fn, { context: 'test' })
    const expectation = expect(promise).rejects.toBe(businessError)
    await vi.runAllTimersAsync()

    await expectation
    expect(captureError).not.toHaveBeenCalled()
  })

  it('avaliar retentativas code 502', async () => {
    const apiError = Object.assign(new Error('GET /events respondeu 502'), { status: 502 })
    const fn = vi.fn().mockRejectedValue(apiError)
    const promise = withRetry(fn, { context: 'test', retries: 1 })
    const expectation = expect(promise).rejects.toBe(apiError)

    await vi.runAllTimersAsync()
    await expectation
    expect(fn).toHaveBeenCalledTimes(2)
  })

  it('avaliar retentativas code 503', async () => {
    const apiError = Object.assign(new Error('GET /events respondeu 503'), { status: 503 })
    const fn = vi.fn().mockRejectedValue(apiError)
    const promise = withRetry(fn, { context: 'test', retries: 1 })
    const expectation = expect(promise).rejects.toBe(apiError)

    await vi.runAllTimersAsync()
    await expectation
    expect(fn).toHaveBeenCalledTimes(2)
  })

  it('retenta quando o status 503 está em error.cause', async () => {
    const apiError = Object.assign(new Error('Erro envolvido pela API'), {
      cause: { status: 503 },
    })
    const fn = vi.fn().mockRejectedValue(apiError)
    const promise = withRetry(fn, { context: 'test', retries: 1 })
    const expectation = expect(promise).rejects.toBe(apiError)

    await vi.runAllTimersAsync()
    await expectation
    expect(fn).toHaveBeenCalledTimes(2)
  })

  it('avaliar retentativas code 504', async () => {
    const apiError = Object.assign(new Error('GET /events respondeu 504'), { status: 504 })
    const fn = vi.fn().mockRejectedValue(apiError)
    const promise = withRetry(fn, { context: 'test', retries: 1 })
    const expectation = expect(promise).rejects.toBe(apiError)

    await vi.runAllTimersAsync()
    await expectation
    expect(fn).toHaveBeenCalledTimes(2)
  })

  it('reporta uma única vez ao Sentry após esgotar as retentativas', async () => {
    const apiError = Object.assign(new Error('GET /events respondeu 502'), { status: 502 })
    const fn = vi.fn().mockRejectedValue(apiError)
    const { captureError } = await import('./sentry.js')
    captureError.mockClear()

    const promise = withRetry(fn, { context: 'test', retries: 1 })
    const expectation = expect(promise).rejects.toBe(apiError)

    await vi.runAllTimersAsync()
    await expectation

    expect(fn).toHaveBeenCalledTimes(2)
    expect(captureError).toHaveBeenCalledTimes(1)
    expect(captureError).toHaveBeenCalledWith(apiError, { context: 'test', retries: 1 })
  })

  it('reporta erros de rede com status 0 ao Sentry', async () => {
    const networkError = Object.assign(new Error('Network failure'), { status: 0 })
    const fn = vi.fn().mockRejectedValue(networkError)
    const { captureError } = await import('./sentry.js')
    captureError.mockClear()

    const promise = withRetry(fn, { context: 'test', retries: 0 })
    const expectation = expect(promise).rejects.toBe(networkError)

    await vi.runAllTimersAsync()
    await expectation

    expect(captureError).toHaveBeenCalledTimes(1)
  })

  it('aborta o signal quando o prazo da tentativa expira', async () => {
    const fn = vi.fn(
      (signal) =>
        new Promise((_, reject) => {
          signal.addEventListener('abort', () => reject(signal.reason), { once: true })
        })
    )

    const promise = withRetry(fn, { timeout: 100, retries: 0, context: 'test' })
    const expectation = expect(promise).rejects.toMatchObject({ name: 'TimeoutError' })

    await vi.advanceTimersByTimeAsync(100)
    await expectation

    const signal = fn.mock.calls[0][0]
    expect(signal).toBeInstanceOf(AbortSignal)
    expect(signal.aborted).toBe(true)
    expect(fn).toHaveBeenCalledTimes(1)
  })

  it('passa o AbortSignal do withRetry para o fetch', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: vi.fn().mockResolvedValue({ resultado: 'ok' }),
    })
    const { apiGet } = await import('./api/eventosApi.js')

    await expect(apiGet('/teste')).resolves.toEqual({ resultado: 'ok' })

    expect(fetchSpy).toHaveBeenCalledOnce()
    const [, options] = fetchSpy.mock.calls[0]
    expect(options.signal).toBeInstanceOf(AbortSignal)
    expect(options.signal.aborted).toBe(false)
  })

  it('combina o AbortSignal do chamador com o signal do withRetry', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: vi.fn().mockResolvedValue({ resultado: 'ok' }),
    })
    const { apiGet } = await import('./api/eventosApi.js')
    const controller = new AbortController()

    await expect(apiGet('/teste', { signal: controller.signal })).resolves.toEqual({
      resultado: 'ok',
    })

    const [, options] = fetchSpy.mock.calls[0]
    expect(options.signal).not.toBe(controller.signal)
    expect(options.signal.aborted).toBe(false)

    controller.abort()

    expect(options.signal.aborted).toBe(true)
  })

  it('reinicia o timeout a cada tentativa', async () => {
    const fn = vi
      .fn()
      .mockImplementationOnce(
        () =>
          new Promise((_, reject) => {
            setTimeout(() => reject(new TypeError('fetch failed')), 75)
          })
      )
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            setTimeout(resolve, 75)
          })
      )

    const promise = withRetry(fn, { timeout: 100, retries: 1, context: 'test' })

    await vi.runAllTimersAsync()
    await expect(promise).resolves.toBeUndefined()
    expect(fn).toHaveBeenCalledTimes(2)
  })

  it('rejeita no timeout mesmo quando o callback não observa o AbortSignal', async () => {
    const fn = vi.fn(() => new Promise(() => {}))

    const promise = withRetry(fn, { timeout: 100, retries: 0, context: 'test' })
    const expectation = expect(promise).rejects.toMatchObject({ name: 'TimeoutError' })

    await vi.advanceTimersByTimeAsync(100)
    await expectation
    expect(fn).toHaveBeenCalledOnce()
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
