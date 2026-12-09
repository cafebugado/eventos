export function eventId(number) {
  return `00000000-0000-0000-0000-${String(number).padStart(12, '0')}`
}

export function createEvent(id) {
  return {
    id,
    slug: `event-${id}`,
    nome: `Event ${id}`,
    data_evento: '31/12/2030',
    horario: '19:00',
    dia_semana: 'Tuesday',
    periodo: null,
    modalidade: null,
    cidade: null,
    estado: null,
    link: `https://example.com/${id}`,
    imagem: null,
    created_at: '2030-01-01T00:00:00.000Z',
  }
}

export function createDetail(id) {
  return {
    evento: createEvent(id),
    tags: [{ id: eventId(100), nome: 'Technology', cor: null }],
  }
}

export function createHttpError(status, retryAfter) {
  const error = new Error(`HTTP ${status}`)
  error.status = status
  if (retryAfter !== undefined) {
    error.retryAfter = retryAfter
  }
  return error
}

export async function loadSyncTestContext(vi) {
  vi.useRealTimers()
  vi.resetModules()
  const eventService = await import('./eventService')
  const getEventDetail = eventService.getEventDetail
  getEventDetail.mockReset()
  const { syncFavouriteEvents } = await import('./favouriteEventSync')

  return { getEventDetail, syncFavouriteEvents }
}
