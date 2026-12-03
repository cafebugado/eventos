import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useMediaQuery } from './useMediaQuery'

describe('useMediaQuery', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('retorna o estado inicial de matches e atualiza quando o evento change dispara', () => {
    let changeCallback
    let currentMatches = true
    const addEventListener = vi.fn((event, cb) => {
      if (event === 'change') changeCallback = cb
    })
    const removeEventListener = vi.fn()

    vi.spyOn(window, 'matchMedia').mockImplementation((query) => ({
      get matches() {
        return query.includes('768px') ? currentMatches : false
      },
      media: query,
      addEventListener,
      removeEventListener,
    }))

    const { result, unmount } = renderHook(() => useMediaQuery('(min-width: 768px)'))
    expect(result.current).toBe(true)

    act(() => {
      currentMatches = false
      changeCallback?.({ matches: false })
    })
    expect(result.current).toBe(false)

    unmount()
    expect(removeEventListener).toHaveBeenCalledWith('change', changeCallback)
  })
})
