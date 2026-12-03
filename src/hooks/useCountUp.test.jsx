import { act, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useCountUp } from './useCountUp'

function TestCounter({ end, duration }) {
  const { ref, displayValue } = useCountUp(end, duration)
  return (
    <div ref={ref} data-testid="counter">
      {displayValue}
    </div>
  )
}

describe('useCountUp', () => {
  let observerCallback
  let disconnectSpy
  let rafCallbacks

  beforeEach(() => {
    observerCallback = null
    disconnectSpy = vi.fn()
    rafCallbacks = []

    class MockIntersectionObserver {
      constructor(cb) {
        observerCallback = cb
      }
      observe = vi.fn()
      disconnect = disconnectSpy
    }

    vi.stubGlobal('IntersectionObserver', MockIntersectionObserver)
    vi.spyOn(performance, 'now').mockReturnValue(1000)
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      rafCallbacks.push(cb)
      return rafCallbacks.length
    })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('inicia em 0 e anima até o valor final ao entrar na viewport', () => {
    const { getByTestId } = render(<TestCounter end={250} duration={500} />)
    const el = getByTestId('counter')

    expect(el.textContent).toBe('0')

    act(() => {
      observerCallback?.([{ isIntersecting: true }])
    })
    expect(disconnectSpy).toHaveBeenCalled()

    vi.spyOn(performance, 'now').mockReturnValue(1500)
    act(() => {
      const frame = rafCallbacks.shift()
      frame?.(1500)
    })

    expect(el.textContent).toBe('250')
  })
})
