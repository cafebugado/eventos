import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as pwaLib from '../lib/pwa.js'
import { usePwa } from './usePwa'

describe('usePwa', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('atualiza isInstallable e isInstalled com eventos da janela', async () => {
    const waitingSw = { postMessage: vi.fn(), addEventListener: vi.fn() }
    const listeners = {}
    const registration = {
      installing: null,
      waiting: waitingSw,
      active: null,
      addEventListener: vi.fn((ev, cb) => {
        listeners[ev] = cb
      }),
    }

    vi.spyOn(pwaLib, 'registerServiceWorker').mockResolvedValue(registration)
    vi.spyOn(pwaLib, 'getSwStatus').mockImplementation((reg) => (reg?.waiting ? 'waiting' : 'idle'))

    const { result } = renderHook(() => usePwa())

    await waitFor(() => {
      expect(result.current.swStatus).toBe('waiting')
      expect(result.current.updateAvailable).toBe(true)
    })

    act(() => {
      window.dispatchEvent(new Event('beforeinstallprompt'))
    })
    expect(result.current.isInstallable).toBe(true)

    act(() => {
      window.dispatchEvent(new Event('appinstalled'))
    })
    expect(result.current.isInstalled).toBe(true)
    expect(result.current.isInstallable).toBe(false)
    expect(listeners.updatefound).toBeDefined()
  })

  it('chama skipWaiting e recarrega a janela em applyUpdate', async () => {
    const waitingSw = { postMessage: vi.fn(), addEventListener: vi.fn() }
    const registration = {
      installing: null,
      waiting: waitingSw,
      active: null,
      addEventListener: vi.fn(),
    }

    vi.spyOn(pwaLib, 'registerServiceWorker').mockResolvedValue(registration)
    vi.spyOn(pwaLib, 'getSwStatus').mockReturnValue('waiting')
    const skipSpy = vi.spyOn(pwaLib, 'skipWaiting').mockImplementation(() => {})

    const reloadMock = vi.fn()
    Object.defineProperty(window, 'location', {
      value: { ...window.location, reload: reloadMock },
      writable: true,
    })

    const { result } = renderHook(() => usePwa())
    await waitFor(() => expect(result.current.swStatus).toBe('waiting'))

    act(() => {
      result.current.applyUpdate()
    })

    expect(skipSpy).toHaveBeenCalledWith(registration)
    expect(reloadMock).toHaveBeenCalled()
  })
})
