import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createDetail, eventId, loadSyncTestContext } from './favouriteEventSync.fixtures'

vi.mock('./eventService', () => ({
  getEventDetail: vi.fn(),
}))

describe('syncFavouriteEvents response validation', () => {
  let getEventDetail
  let syncFavouriteEvents

  beforeEach(async () => {
    ;({ getEventDetail, syncFavouriteEvents } = await loadSyncTestContext(vi))
  })

  it('classifies a structurally invalid response as a temporary error', async () => {
    const id = eventId(1)
    getEventDetail.mockResolvedValue({ evento: createDetail(id).evento })

    await expect(syncFavouriteEvents([id])).resolves.toMatchObject([
      { id, status: 'temporary-error', reason: 'invalid-response' },
    ])
  })

  it('rejects an event with an invalid UUID', async () => {
    const id = eventId(1)
    const detail = createDetail(id)
    detail.evento.id = 'not-a-uuid'
    getEventDetail.mockResolvedValue(detail)

    await expect(syncFavouriteEvents([id])).resolves.toMatchObject([
      { id, status: 'temporary-error', reason: 'invalid-response' },
    ])
  })

  it('rejects a tag with an invalid UUID', async () => {
    const id = eventId(1)
    const detail = createDetail(id)
    detail.tags[0].id = 'not-a-uuid'
    getEventDetail.mockResolvedValue(detail)

    await expect(syncFavouriteEvents([id])).resolves.toMatchObject([
      { id, status: 'temporary-error', reason: 'invalid-response' },
    ])
  })

  it('rejects an event date with an invalid format', async () => {
    const id = eventId(1)
    const detail = createDetail(id)
    detail.evento.data_evento = '2030-12-31'
    getEventDetail.mockResolvedValue(detail)

    await expect(syncFavouriteEvents([id])).resolves.toMatchObject([
      { id, status: 'temporary-error', reason: 'invalid-response' },
    ])
  })

  it('rejects a date that does not exist in the calendar', async () => {
    const id = eventId(1)
    const detail = createDetail(id)
    detail.evento.data_evento = '31/02/2030'
    getEventDetail.mockResolvedValue(detail)

    await expect(syncFavouriteEvents([id])).resolves.toMatchObject([
      { id, status: 'temporary-error', reason: 'invalid-response' },
    ])
  })

  it('rejects an invalid created_at date-time', async () => {
    const id = eventId(1)
    const detail = createDetail(id)
    detail.evento.created_at = 'not-a-date-time'
    getEventDetail.mockResolvedValue(detail)

    await expect(syncFavouriteEvents([id])).resolves.toMatchObject([
      { id, status: 'temporary-error', reason: 'invalid-response' },
    ])
  })

  it('accepts null values for nullable event summary fields and tag color', async () => {
    const id = eventId(1)
    const detail = createDetail(id)
    detail.evento.periodo = null
    detail.evento.imagem = null
    detail.evento.modalidade = null
    detail.evento.cidade = null
    detail.evento.estado = null
    detail.tags[0].cor = null
    getEventDetail.mockResolvedValue(detail)

    await expect(syncFavouriteEvents([id])).resolves.toEqual([
      { id, status: 'available', event: detail.evento, tags: detail.tags },
    ])
  })
})
