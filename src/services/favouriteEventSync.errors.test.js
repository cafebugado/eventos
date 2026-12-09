import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  createDetail,
  createHttpError,
  eventId,
  loadSyncTestContext,
} from './favouriteEventSync.fixtures'

vi.mock('./eventService', () => ({
  getEventDetail: vi.fn(),
}))

describe('syncFavouriteEvents error handling', () => {
  let getEventDetail
  let syncFavouriteEvents

  beforeEach(async () => {
    ;({ getEventDetail, syncFavouriteEvents } = await loadSyncTestContext(vi))
  })

  it('classifies HTTP 404 as unavailable', async () => {
    const id = eventId(1)
    getEventDetail.mockRejectedValue(createHttpError(404))

    await expect(syncFavouriteEvents([id])).resolves.toEqual([{ id, status: 'unavailable' }])
    expect(getEventDetail).toHaveBeenCalledWith(
      id,
      expect.objectContaining({ shouldCaptureError: expect.any(Function) })
    )
  })

  it('classifies HTTP 429 as temporary and interprets an HTTP-date Retry-After', async () => {
    const id = eventId(1)
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2030-01-01T00:00:00.000Z'))
    getEventDetail.mockRejectedValue(
      createHttpError(429, new Date(Date.now() + 5000).toUTCString())
    )

    const [result] = await syncFavouriteEvents([id])

    expect(result).toMatchObject({ id, status: 'temporary-error', reason: 'rate-limited' })
    expect(result.retryAfterMs).toBeGreaterThan(0)
    expect(result.retryAfterMs).toBeLessThanOrEqual(5000)
  })

  it('classifies HTTP 5xx as a temporary server error', async () => {
    const id = eventId(1)
    getEventDetail.mockRejectedValue(createHttpError(503))

    await expect(syncFavouriteEvents([id])).resolves.toMatchObject([
      { id, status: 'temporary-error', reason: 'server' },
    ])
  })

  it('classifies network errors as temporary errors', async () => {
    const id = eventId(1)
    getEventDetail.mockRejectedValue(new TypeError('Failed to fetch'))

    await expect(syncFavouriteEvents([id])).resolves.toMatchObject([
      { id, status: 'temporary-error', reason: 'network' },
    ])
  })

  it('classifies timeout errors as temporary errors', async () => {
    const id = eventId(1)
    const error = new Error('Request timed out')
    error.name = 'TimeoutError'
    getEventDetail.mockRejectedValue(error)

    await expect(syncFavouriteEvents([id])).resolves.toMatchObject([
      { id, status: 'temporary-error', reason: 'timeout' },
    ])
  })

  it('classifies invalid JSON as a temporary error', async () => {
    const id = eventId(1)
    getEventDetail.mockRejectedValue(new SyntaxError('Unexpected token'))

    await expect(syncFavouriteEvents([id])).resolves.toMatchObject([
      { id, status: 'temporary-error', reason: 'invalid-json' },
    ])
  })

  it('does not invalidate the requested favourite after a temporary error', async () => {
    const id = eventId(1)
    const favouriteIds = [id]
    getEventDetail.mockRejectedValue(createHttpError(503))

    const [result] = await syncFavouriteEvents(favouriteIds)

    expect(favouriteIds).toEqual([id])
    expect(result).toMatchObject({ id, status: 'temporary-error' })
    expect(result.status).not.toBe('unavailable')
  })

  it('returns the temporary-failure cooldown without making an immediate retry', async () => {
    const id = eventId(1)
    getEventDetail.mockRejectedValue(createHttpError(503))

    const firstResult = await syncFavouriteEvents([id])
    const secondResult = await syncFavouriteEvents([id])

    expect(firstResult[0]).toMatchObject({ status: 'temporary-error', reason: 'server' })
    expect(secondResult[0]).toMatchObject({ status: 'temporary-error', reason: 'server' })
    expect(getEventDetail).toHaveBeenCalledTimes(1)
  })

  it('does not cache a 404 between sync calls', async () => {
    const id = eventId(1)
    getEventDetail
      .mockRejectedValueOnce(createHttpError(404))
      .mockResolvedValueOnce(createDetail(id))

    await syncFavouriteEvents([id])
    const [secondResult] = await syncFavouriteEvents([id])

    expect(secondResult.status).toBe('available')
    expect(getEventDetail).toHaveBeenCalledTimes(2)
  })
})
