import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  canInstall,
  captureInstallPrompt,
  getSwStatus,
  isInstalledPwa,
  promptInstall,
  registerServiceWorker,
  skipWaiting,
} from './pwa'

describe('lib/pwa', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    Object.defineProperty(navigator, 'serviceWorker', {
      value: {
        register: vi.fn(),
        getRegistrations: vi.fn().mockResolvedValue([]),
      },
      configurable: true,
    })
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
  })

  it('retorna os estados esperados em getSwStatus', () => {
    expect(getSwStatus(null)).toBe('idle')
    expect(getSwStatus({})).toBe('idle')
    expect(getSwStatus({ installing: {} })).toBe('installing')
    expect(getSwStatus({ waiting: {} })).toBe('waiting')
    expect(getSwStatus({ active: {} })).toBe('active')
  })

  it('envia SKIP_WAITING quando há service worker em waiting', () => {
    const postMessage = vi.fn()
    skipWaiting({ waiting: { postMessage } })
    expect(postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' })

    expect(() => skipWaiting(null)).not.toThrow()
    expect(() => skipWaiting({})).not.toThrow()
  })

  it('verifica isInstalledPwa via display-mode standalone ou navigator.standalone', () => {
    vi.spyOn(window, 'matchMedia').mockImplementation(() => ({ matches: true }))
    expect(isInstalledPwa()).toBe(true)

    vi.spyOn(window, 'matchMedia').mockImplementation(() => ({ matches: false }))
    expect(isInstalledPwa()).toBe(false)
  })

  it('captura beforeinstallprompt e executa promptInstall retornando outcome', async () => {
    expect(canInstall()).toBe(false)
    expect(await promptInstall()).toBeNull()

    captureInstallPrompt()
    const promptFn = vi.fn()
    const event = new Event('beforeinstallprompt')
    Object.assign(event, {
      preventDefault: vi.fn(),
      prompt: promptFn,
      userChoice: Promise.resolve({ outcome: 'accepted' }),
    })

    window.dispatchEvent(event)
    expect(event.preventDefault).toHaveBeenCalled()
    expect(canInstall()).toBe(true)

    const outcome = await promptInstall()
    expect(promptFn).toHaveBeenCalled()
    expect(outcome).toBe('accepted')
  })

  it('registra /sw.js em produção via navigator.serviceWorker.register', async () => {
    vi.stubEnv('NODE_ENV', 'production')
    const fakeReg = { active: {} }
    const registerSpy = vi.fn().mockResolvedValue(fakeReg)

    Object.defineProperty(navigator, 'serviceWorker', {
      value: { register: registerSpy },
      configurable: true,
    })

    const reg = await registerServiceWorker()
    expect(registerSpy).toHaveBeenCalledWith('/sw.js', { scope: '/' })
    expect(reg).toBe(fakeReg)
  })
})
