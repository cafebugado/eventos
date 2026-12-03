import { act, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useInViewport } from './useInViewport'

function TestViewportBox() {
  const { ref, isInView } = useInViewport()
  return (
    <section ref={ref} data-testid="box">
      {String(isInView)}
    </section>
  )
}

describe('useInViewport', () => {
  let observerCallback
  let observeSpy
  let disconnectSpy

  beforeEach(() => {
    observerCallback = null
    observeSpy = vi.fn()
    disconnectSpy = vi.fn()

    class MockIntersectionObserver {
      constructor(cb) {
        observerCallback = cb
      }
      observe = observeSpy
      disconnect = disconnectSpy
    }

    vi.stubGlobal('IntersectionObserver', MockIntersectionObserver)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('começa com isInView false e muda para true quando o elemento entra na viewport', () => {
    const { getByTestId } = render(<TestViewportBox />)
    const box = getByTestId('box')

    expect(box.textContent).toBe('false')
    expect(observeSpy).toHaveBeenCalledWith(box)

    act(() => {
      observerCallback?.([{ isIntersecting: true }])
    })

    expect(box.textContent).toBe('true')
  })
})
