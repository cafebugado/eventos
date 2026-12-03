import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { usePagination } from './usePagination'

const replaceMock = vi.fn()
let currentSearchParams = new URLSearchParams()

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: replaceMock }),
  usePathname: () => '/eventos',
  useSearchParams: () => currentSearchParams,
}))

describe('usePagination', () => {
  const items = Array.from({ length: 25 }, (_, i) => `item-${i + 1}`)

  beforeEach(() => {
    replaceMock.mockReset()
    currentSearchParams = new URLSearchParams()
  })

  it('inicia na página 1 por padrão e fatia os itens do pageSize', () => {
    const { result } = renderHook(() => usePagination(items, 10))

    expect(result.current.currentPage).toBe(1)
    expect(result.current.totalPages).toBe(3)
    expect(result.current.pagedItems).toHaveLength(10)
    expect(result.current.pagedItems[0]).toBe('item-1')
  })

  it('lê a página da URL e faz fallback para 1 quando inválida ou menor que 1', () => {
    currentSearchParams = new URLSearchParams('page=2')
    const { result, rerender } = renderHook(() => usePagination(items, 10))

    expect(result.current.currentPage).toBe(2)
    expect(result.current.pagedItems[0]).toBe('item-11')

    currentSearchParams = new URLSearchParams('page=abc')
    rerender()
    expect(result.current.currentPage).toBe(1)

    currentSearchParams = new URLSearchParams('page=-3')
    rerender()
    expect(result.current.currentPage).toBe(1)
  })

  it('limita goToPage entre 1 e totalPages e remove page da URL quando volta para 1', () => {
    currentSearchParams = new URLSearchParams('tag=react&page=2')
    const { result } = renderHook(() => usePagination(items, 10))

    act(() => {
      result.current.goToPage(99)
    })
    expect(replaceMock).toHaveBeenLastCalledWith('/eventos?tag=react&page=3', {
      scroll: false,
    })

    act(() => {
      result.current.goToPage(1)
    })
    expect(replaceMock).toHaveBeenLastCalledWith('/eventos?tag=react', {
      scroll: false,
    })
  })

  it('trata pageSize menor ou igual a zero retornando todos os itens e 1 página', () => {
    const { result } = renderHook(() => usePagination(items, 0))

    expect(result.current.totalPages).toBe(1)
    expect(result.current.pagedItems).toEqual(items)
  })
})
