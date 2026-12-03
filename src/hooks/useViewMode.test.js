import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useViewMode } from './useViewMode'

describe('useViewMode', () => {
  beforeEach(() => {
    window.localStorage.clear()
    vi.restoreAllMocks()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('inicia com o modo padrão grid quando não há valor salvo', () => {
    const { result } = renderHook(() => useViewMode())

    expect(result.current.viewMode).toBe('grid')
  })

  it('lê modo válido persistido em localStorage e faz fallback para defaultMode quando inválido', () => {
    window.localStorage.setItem('eventos-view-mode', 'calendar')
    const { result } = renderHook(() => useViewMode())
    expect(result.current.viewMode).toBe('calendar')

    window.localStorage.setItem('eventos-view-mode', 'invalido')
    const { result: fallbackResult } = renderHook(() => useViewMode('compact'))
    expect(fallbackResult.current.viewMode).toBe('compact')
  })

  it('altera entre modos válidos, persiste no localStorage e ignora modo inválido', () => {
    const { result } = renderHook(() => useViewMode())

    act(() => {
      result.current.changeViewMode('compact')
    })
    expect(result.current.viewMode).toBe('compact')
    expect(window.localStorage.getItem('eventos-view-mode')).toBe('compact')

    act(() => {
      result.current.changeViewMode('desconhecido')
    })
    expect(result.current.viewMode).toBe('compact')
  })

  it('não quebra se localStorage lançar erro ao ler ou escrever', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('storage bloqueado')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota excedida')
    })
    vi.spyOn(console, 'warn').mockImplementation(() => {})

    const { result } = renderHook(() => useViewMode('grid'))
    expect(result.current.viewMode).toBe('grid')

    act(() => {
      result.current.changeViewMode('calendar')
    })
    expect(result.current.viewMode).toBe('calendar')
  })
})
