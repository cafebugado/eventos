import { describe, expect, it, vi, beforeEach } from 'vitest'
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ThemeProvider, createTheme } from '@mui/material/styles'
import { StrictMode } from 'react'
import FavoritosPageClient, {
  applyAvailabilityResult,
  reconcileAvailabilityStates,
} from './FavoritosPageClient'
import { useFavouritesStore } from '../../store/useFavouritesStore'
import { getEventDetail, getEventsTagsMap } from '../../services/eventService'
import { syncFavouriteEvents } from '../../services/favouriteEventSync'

const syncServiceHarness = vi.hoisted(() => ({ actualSyncFavouriteEvents: null }))

vi.mock('../../services/eventService', () => ({
  getEventDetail: vi.fn(),
  getEventsTagsMap: vi.fn(),
}))

vi.mock('../../services/favouriteEventSync', async (importOriginal) => {
  const actual = await importOriginal()
  syncServiceHarness.actualSyncFavouriteEvents = actual.syncFavouriteEvents

  return {
    ...actual,
    syncFavouriteEvents: vi.fn((eventIds, options) =>
      actual.syncFavouriteEvents(eventIds, options)
    ),
  }
})

const pushMock = vi.fn()
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: pushMock }),
}))

function renderWithTheme(ui) {
  return render(<ThemeProvider theme={createTheme()}>{ui}</ThemeProvider>)
}

const futureEvent = {
  id: '1',
  nome: 'Evento Futuro Favoritado',
  data_evento: '20/02/2999',
  horario: '19:00',
  dia_semana: 'Sexta-feira',
  periodo: 'Noturno',
}

const pastEvent = {
  id: '2',
  nome: 'Evento Passado Favoritado',
  data_evento: '20/02/2000',
  horario: '19:00',
  dia_semana: 'Sexta-feira',
  periodo: 'Diurno',
}

const firstUuid = '00000000-0000-0000-0000-000000000101'
const secondUuid = '00000000-0000-0000-0000-000000000102'

function createFavourite(id, nome) {
  return {
    id,
    slug: `evento-${id}`,
    link: `https://example.com/${id}`,
    nome,
    data_evento: '31/12/2030',
    horario: '19:00',
    dia_semana: 'Sábado',
    periodo: 'Noturno',
    imagem: null,
    created_at: '2026-01-01T10:00:00.000Z',
    modalidade: null,
    cidade: null,
    estado: null,
  }
}

function createAvailableResult(id, nome) {
  return {
    id,
    status: 'available',
    event: createFavourite(id, nome),
    tags: [],
  }
}

function createDeferred() {
  let resolve
  const promise = new Promise((resolvePromise) => {
    resolve = resolvePromise
  })
  return { promise, resolve }
}

function mockSyncResults(results) {
  return (_eventIds, { onResult } = {}) =>
    Promise.resolve().then(() => {
      for (const result of results) {
        onResult?.(result)
      }
      return results
    })
}

describe('FavoritosPageClient', () => {
  beforeEach(() => {
    pushMock.mockClear()
    getEventsTagsMap.mockReset().mockResolvedValue({})
    getEventDetail.mockReset()
    syncFavouriteEvents.mockReset().mockImplementation(mockSyncResults([]))
    useFavouritesStore.setState({ favourites: [], favouriteIds: new Set() })
  })

  it('renderiza o título da página', () => {
    renderWithTheme(<FavoritosPageClient />)
    expect(screen.getByRole('heading', { name: /meus favoritos/i })).toBeInTheDocument()
  })

  it('exibe estado vazio com link para /eventos quando não há favoritos', () => {
    renderWithTheme(<FavoritosPageClient />)

    expect(screen.getByText('Você ainda não favoritou nenhum evento')).toBeInTheDocument()
    const link = screen.getByRole('link', { name: /ver eventos/i })
    expect(link).toHaveAttribute('href', '/eventos')
  })

  it('renderiza os eventos favoritados, ordenados por data', async () => {
    useFavouritesStore.setState({
      favourites: [pastEvent, futureEvent],
      favouriteIds: new Set(['1', '2']),
    })

    renderWithTheme(<FavoritosPageClient />)

    expect(screen.queryByText('Você ainda não favoritou nenhum evento')).not.toBeInTheDocument()
    const names = screen.getAllByRole('heading', { level: 3 }).map((el) => el.textContent)
    expect(names).toEqual(['Evento Futuro Favoritado', 'Evento Passado Favoritado'])
  })

  it('remove o card da lista imediatamente ao desfavoritar', async () => {
    useFavouritesStore.setState({
      favourites: [futureEvent],
      favouriteIds: new Set(['1']),
    })

    renderWithTheme(<FavoritosPageClient />)
    expect(screen.getByText('Evento Futuro Favoritado')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: /remover dos favoritos/i }))

    expect(screen.queryByText('Evento Futuro Favoritado')).not.toBeInTheDocument()
    expect(screen.getByText('Você ainda não favoritou nenhum evento')).toBeInTheDocument()
  })

  it('não busca o mapa de tags no client quando não há favoritos', async () => {
    renderWithTheme(<FavoritosPageClient />)

    expect(getEventsTagsMap).not.toHaveBeenCalled()
    expect(syncFavouriteEvents).not.toHaveBeenCalled()
  })

  it('inicializa favoritos válidos em checking e IDs inválidos em unverifiable', () => {
    const states = reconcileAvailabilityStates(new Map(), [
      createFavourite(firstUuid, 'Evento válido'),
      createFavourite('id-invalido', 'Evento sem UUID'),
    ])

    expect(states.get(firstUuid)).toBe('checking')
    expect(states.get('id-invalido')).toBe('unverifiable')
  })

  it('registra os resultados de disponibilidade sem confundir falha temporária com 404', () => {
    const initialStates = reconcileAvailabilityStates(new Map(), [
      createFavourite(firstUuid, 'Evento disponível'),
      createFavourite(secondUuid, 'Evento indisponível'),
      createFavourite('00000000-0000-0000-0000-000000000103', 'Falha temporária'),
    ])

    const afterAvailable = applyAvailabilityResult(initialStates, firstUuid, 'available')
    const afterUnavailable = applyAvailabilityResult(afterAvailable, secondUuid, 'unavailable')
    const afterTemporaryError = applyAvailabilityResult(
      afterUnavailable,
      '00000000-0000-0000-0000-000000000103',
      'temporary-error'
    )

    expect(afterTemporaryError.get(firstUuid)).toBe('available')
    expect(afterTemporaryError.get(secondUuid)).toBe('unavailable')
    expect(afterTemporaryError.get('00000000-0000-0000-0000-000000000103')).toBe('temporary-error')
  })

  it('preserva estados existentes, inicializa novos favoritos e remove estados obsoletos', () => {
    const initialStates = reconcileAvailabilityStates(new Map(), [
      createFavourite(firstUuid, 'Favorito existente'),
    ])
    const availableStates = applyAvailabilityResult(initialStates, firstUuid, 'available')
    const statesWithNewFavourite = reconcileAvailabilityStates(availableStates, [
      createFavourite(firstUuid, 'Favorito existente'),
      createFavourite(secondUuid, 'Novo favorito'),
    ])

    expect(statesWithNewFavourite.get(firstUuid)).toBe('available')
    expect(statesWithNewFavourite.get(secondUuid)).toBe('checking')

    const statesAfterRemoval = reconcileAvailabilityStates(statesWithNewFavourite, [
      createFavourite(secondUuid, 'Novo favorito'),
    ])

    expect(statesAfterRemoval.has(firstUuid)).toBe(false)
    expect(statesAfterRemoval.get(secondUuid)).toBe('checking')
    expect(applyAvailabilityResult(statesAfterRemoval, firstUuid, 'available')).toBe(
      statesAfterRemoval
    )
  })

  it('não envia IDs inválidos ao serviço de sincronização', async () => {
    const invalidId = 'id-invalido'
    useFavouritesStore.setState({
      favourites: [
        createFavourite(firstUuid, 'Evento válido'),
        createFavourite(invalidId, 'Evento sem UUID'),
      ],
      favouriteIds: new Set([firstUuid, invalidId]),
    })

    renderWithTheme(<FavoritosPageClient />)

    await waitFor(() =>
      expect(syncFavouriteEvents).toHaveBeenCalledWith(
        [firstUuid],
        expect.objectContaining({ onResult: expect.any(Function) })
      )
    )
    expect(syncFavouriteEvents.mock.calls.map(([ids]) => ids)).not.toContainEqual([
      firstUuid,
      invalidId,
    ])
  })

  it('sincroniza novos favoritos sem repetir os que já estão disponíveis', async () => {
    const firstFavourite = createFavourite(firstUuid, 'Primeiro local')
    const secondFavourite = createFavourite(secondUuid, 'Segundo local')
    useFavouritesStore.setState({
      favourites: [firstFavourite],
      favouriteIds: new Set([firstUuid]),
    })
    syncFavouriteEvents
      .mockImplementationOnce(
        mockSyncResults([createAvailableResult(firstUuid, 'Primeiro atualizado')])
      )
      .mockImplementationOnce(
        mockSyncResults([createAvailableResult(secondUuid, 'Segundo atualizado')])
      )

    renderWithTheme(<FavoritosPageClient />)

    await waitFor(() => {
      expect(useFavouritesStore.getState().favourites[0].nome).toBe('Primeiro atualizado')
    })

    useFavouritesStore.setState({
      favourites: [useFavouritesStore.getState().favourites[0], secondFavourite],
      favouriteIds: new Set([firstUuid, secondUuid]),
    })

    await waitFor(() => {
      expect(useFavouritesStore.getState().favourites[1].nome).toBe('Segundo atualizado')
    })
    expect(syncFavouriteEvents.mock.calls.map(([ids]) => ids)).toEqual([[firstUuid], [secondUuid]])
  })

  it('busca o mapa de tags no client quando há favoritos e exibe os chips', async () => {
    useFavouritesStore.setState({
      favourites: [pastEvent, futureEvent],
      favouriteIds: new Set(['1', '2']),
    })
    getEventsTagsMap.mockResolvedValue({
      1: [{ id: 't1', nome: 'Frontend', cor: '#2563eb' }],
      2: [{ id: 't2', nome: 'Arquitetura', cor: '#16a34a' }],
      999: [{ id: 't3', nome: 'Outro Evento', cor: '#000000' }],
    })

    renderWithTheme(<FavoritosPageClient />)

    expect(getEventsTagsMap).toHaveBeenCalledTimes(1)
    expect(await screen.findByText('Frontend')).toBeInTheDocument()
    expect(await screen.findByText('Arquitetura')).toBeInTheDocument()
    expect(screen.queryByText('Outro Evento')).not.toBeInTheDocument()
  })

  it('continua exibindo os eventos favoritados se a busca de tags falhar', async () => {
    useFavouritesStore.setState({
      favourites: [futureEvent],
      favouriteIds: new Set(['1']),
    })
    getEventsTagsMap.mockRejectedValue(new Error('falha de rede'))

    renderWithTheme(<FavoritosPageClient />)

    await waitFor(() => {
      expect(getEventsTagsMap).toHaveBeenCalledTimes(1)
    })
    expect(screen.getByText('Evento Futuro Favoritado')).toBeInTheDocument()
  })

  it('atualiza os dados exibidos quando a API retorna um evento disponível', async () => {
    const favourite = createFavourite(firstUuid, 'Nome local')
    useFavouritesStore.setState({
      favourites: [favourite],
      favouriteIds: new Set([firstUuid]),
    })
    syncFavouriteEvents.mockImplementation(
      mockSyncResults([createAvailableResult(firstUuid, 'Nome atualizado')])
    )

    renderWithTheme(<FavoritosPageClient />)

    expect(await screen.findByRole('heading', { name: 'Nome atualizado' })).toBeInTheDocument()
    expect(useFavouritesStore.getState().favourites[0].nome).toBe('Nome atualizado')
    expect(syncFavouriteEvents).toHaveBeenCalledWith(
      [firstUuid],
      expect.objectContaining({ onResult: expect.any(Function) })
    )
  })

  it('propaga o estado de disponibilidade até o card', async () => {
    useFavouritesStore.setState({
      favourites: [createFavourite(firstUuid, 'Evento local')],
      favouriteIds: new Set([firstUuid]),
    })
    syncFavouriteEvents.mockImplementation(
      mockSyncResults([{ id: firstUuid, status: 'temporary-error', reason: 'network' }])
    )

    renderWithTheme(<FavoritosPageClient />)

    expect(await screen.findByRole('button', { name: 'Evento local' })).toHaveAttribute(
      'data-availability-status',
      'temporary-error'
    )
  })

  it('preserva os dados locais quando a sincronização falha temporariamente', async () => {
    const favourite = createFavourite(firstUuid, 'Nome local')
    useFavouritesStore.setState({
      favourites: [favourite],
      favouriteIds: new Set([firstUuid]),
    })
    syncFavouriteEvents.mockImplementation(
      mockSyncResults([{ id: firstUuid, status: 'temporary-error', reason: 'network' }])
    )

    renderWithTheme(<FavoritosPageClient />)

    await waitFor(() =>
      expect(syncFavouriteEvents).toHaveBeenCalledWith(
        [firstUuid],
        expect.objectContaining({ onResult: expect.any(Function) })
      )
    )
    expect(await screen.findByRole('heading', { name: 'Nome local' })).toBeInTheDocument()
    expect(useFavouritesStore.getState().favourites[0]).toBe(favourite)
  })

  it('mantém o favorito e os dados locais quando o evento está indisponível', async () => {
    const favourite = createFavourite(firstUuid, 'Nome local')
    useFavouritesStore.setState({
      favourites: [favourite],
      favouriteIds: new Set([firstUuid]),
    })
    syncFavouriteEvents.mockImplementation(
      mockSyncResults([{ id: firstUuid, status: 'unavailable' }])
    )

    renderWithTheme(<FavoritosPageClient />)

    await waitFor(() =>
      expect(syncFavouriteEvents).toHaveBeenCalledWith(
        [firstUuid],
        expect.objectContaining({ onResult: expect.any(Function) })
      )
    )
    expect(await screen.findByRole('heading', { name: 'Nome local' })).toBeInTheDocument()
    expect(useFavouritesStore.getState().favourites).toEqual([favourite])
    expect(useFavouritesStore.getState().favouriteIds.has(firstUuid)).toBe(true)
  })

  it('não recria um favorito removido enquanto a requisição estava pendente', async () => {
    const favourite = createFavourite(firstUuid, 'Nome local')
    const deferred = createDeferred()
    const favouriteIds = new Set([firstUuid])
    useFavouritesStore.setState({
      favourites: [favourite],
      favouriteIds,
    })
    syncFavouriteEvents.mockImplementation((_eventIds, { onResult }) =>
      deferred.promise.then((results) => {
        results.forEach(onResult)
        return results
      })
    )

    renderWithTheme(<FavoritosPageClient />)
    await waitFor(() =>
      expect(syncFavouriteEvents).toHaveBeenCalledWith(
        [firstUuid],
        expect.objectContaining({ onResult: expect.any(Function) })
      )
    )

    useFavouritesStore.setState({
      favourites: [],
      favouriteIds,
    })

    await act(async () => deferred.resolve([createAvailableResult(firstUuid, 'Nome atualizado')]))

    expect(useFavouritesStore.getState().favourites).toEqual([])
    expect(screen.getByText('Você ainda não favoritou nenhum evento')).toBeInTheDocument()
  })

  it('não atualiza a store com uma resposta recebida depois da desmontagem', async () => {
    const favourite = createFavourite(firstUuid, 'Nome local')
    const deferred = createDeferred()
    useFavouritesStore.setState({
      favourites: [favourite],
      favouriteIds: new Set([firstUuid]),
    })
    syncFavouriteEvents.mockImplementation((_eventIds, { onResult }) =>
      deferred.promise.then((results) => {
        results.forEach(onResult)
        return results
      })
    )

    const { unmount } = renderWithTheme(<FavoritosPageClient />)
    await waitFor(() =>
      expect(syncFavouriteEvents).toHaveBeenCalledWith(
        [firstUuid],
        expect.objectContaining({ onResult: expect.any(Function) })
      )
    )
    unmount()

    await act(async () => deferred.resolve([createAvailableResult(firstUuid, 'Nome atualizado')]))

    expect(useFavouritesStore.getState().favourites[0]).toBe(favourite)
  })

  it('aguarda a hidratação antes de iniciar a sincronização', async () => {
    const favourite = createFavourite(firstUuid, 'Nome local')
    useFavouritesStore.setState({
      favourites: [favourite],
      favouriteIds: new Set([firstUuid]),
    })
    let finishHydration
    const hasHydratedSpy = vi
      .spyOn(useFavouritesStore.persist, 'hasHydrated')
      .mockReturnValue(false)
    const onFinishHydrationSpy = vi
      .spyOn(useFavouritesStore.persist, 'onFinishHydration')
      .mockImplementation((listener) => {
        finishHydration = listener
        return vi.fn()
      })

    try {
      renderWithTheme(<FavoritosPageClient />)

      expect(onFinishHydrationSpy).toHaveBeenCalledOnce()
      expect(syncFavouriteEvents).not.toHaveBeenCalled()

      await act(async () => finishHydration())
      await waitFor(() =>
        expect(syncFavouriteEvents).toHaveBeenCalledWith(
          [firstUuid],
          expect.objectContaining({ onResult: expect.any(Function) })
        )
      )
    } finally {
      hasHydratedSpy.mockRestore()
      onFinishHydrationSpy.mockRestore()
    }
  })

  it('deduplica a requisição real durante o replay de efeitos do React Strict Mode', async () => {
    const favourite = createFavourite(firstUuid, 'Nome local')
    const updatedEvent = createFavourite(firstUuid, 'Nome atualizado')
    useFavouritesStore.setState({
      favourites: [favourite],
      favouriteIds: new Set([firstUuid]),
    })
    getEventDetail.mockResolvedValue({ evento: updatedEvent, tags: [] })
    syncFavouriteEvents.mockImplementation((eventIds, options) =>
      syncServiceHarness.actualSyncFavouriteEvents(eventIds, options)
    )

    renderWithTheme(
      <StrictMode>
        <FavoritosPageClient />
      </StrictMode>
    )

    expect(await screen.findByRole('heading', { name: 'Nome atualizado' })).toBeInTheDocument()
    expect(getEventDetail).toHaveBeenCalledTimes(1)
  })

  it('preserva a ordem original da store ao atualizar vários favoritos', async () => {
    const firstFavourite = createFavourite(firstUuid, 'Primeiro local')
    const secondFavourite = createFavourite(secondUuid, 'Segundo local')
    useFavouritesStore.setState({
      favourites: [firstFavourite, secondFavourite],
      favouriteIds: new Set([firstUuid, secondUuid]),
    })
    syncFavouriteEvents.mockImplementation(
      mockSyncResults([
        createAvailableResult(secondUuid, 'Segundo atualizado'),
        createAvailableResult(firstUuid, 'Primeiro atualizado'),
      ])
    )

    renderWithTheme(<FavoritosPageClient />)

    await waitFor(() => {
      expect(useFavouritesStore.getState().favourites.map((favourite) => favourite.id)).toEqual([
        firstUuid,
        secondUuid,
      ])
    })
    expect(useFavouritesStore.getState().favourites.map((favourite) => favourite.nome)).toEqual([
      'Primeiro atualizado',
      'Segundo atualizado',
    ])
  })

  it('atualiza cada favorito antes de as outras respostas terminarem', async () => {
    const firstFavourite = createFavourite(firstUuid, 'Primeiro local')
    const secondFavourite = createFavourite(secondUuid, 'Segundo local')
    const firstResult = createDeferred()
    const secondResult = createDeferred()
    const secondResultProcessed = createDeferred()
    const requests = new Map([
      [firstUuid, firstResult],
      [secondUuid, secondResult],
    ])
    let aggregateResolved = false
    useFavouritesStore.setState({
      favourites: [firstFavourite, secondFavourite],
      favouriteIds: new Set([firstUuid, secondUuid]),
    })
    syncFavouriteEvents.mockImplementation((eventIds, { onResult }) =>
      Promise.all(
        eventIds.map((id) =>
          requests.get(id).promise.then((result) => {
            onResult(result)
            if (id === secondUuid) {
              secondResultProcessed.resolve()
            }
            return result
          })
        )
      ).then((results) => {
        aggregateResolved = true
        return results
      })
    )

    renderWithTheme(<FavoritosPageClient />)
    await waitFor(() =>
      expect(syncFavouriteEvents).toHaveBeenCalledWith(
        [firstUuid, secondUuid],
        expect.objectContaining({ onResult: expect.any(Function) })
      )
    )

    expect(screen.getByRole('button', { name: 'Primeiro local' })).toHaveAttribute(
      'data-availability-status',
      'checking'
    )
    expect(screen.getByRole('button', { name: 'Segundo local' })).toHaveAttribute(
      'data-availability-status',
      'checking'
    )

    await act(async () => {
      secondResult.resolve(createAvailableResult(secondUuid, 'Segundo atualizado'))
      await secondResultProcessed.promise
    })

    expect(screen.getByRole('heading', { name: 'Segundo atualizado' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Primeiro local' })).toHaveAttribute(
      'data-availability-status',
      'checking'
    )
    expect(screen.getByRole('button', { name: 'Segundo atualizado' })).toHaveAttribute(
      'data-availability-status',
      'available'
    )
    expect(aggregateResolved).toBe(false)

    await act(async () => {
      firstResult.resolve(createAvailableResult(firstUuid, 'Primeiro atualizado'))
    })

    expect(aggregateResolved).toBe(true)
    expect(
      screen.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent)
    ).toEqual(['Primeiro atualizado', 'Segundo atualizado'])
    expect(useFavouritesStore.getState().favourites.map((favourite) => favourite.id)).toEqual([
      firstUuid,
      secondUuid,
    ])
  })
})
