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

describe('syncFavouriteEvents request queue', () => {
  let getEventDetail
  let syncFavouriteEvents

  beforeEach(async () => {
    ;({ getEventDetail, syncFavouriteEvents } = await loadSyncTestContext(vi))
  })

  it('limits the number of simultaneous requests', async () => {
    vi.useFakeTimers()
    const ids = Array.from({ length: 5 }, (_, index) => eventId(index + 1))
    let activeRequests = 0
    let maximumActiveRequests = 0
    getEventDetail.mockImplementation(async (id) => {
      activeRequests += 1
      maximumActiveRequests = Math.max(maximumActiveRequests, activeRequests)
      await new Promise((resolve) => setTimeout(resolve, 5000))
      activeRequests -= 1
      return createDetail(id)
    })

    const resultPromise = syncFavouriteEvents(ids)
    await vi.runAllTimersAsync()
    const results = await resultPromise

    expect(results).toHaveLength(ids.length)
    expect(maximumActiveRequests).toBe(3)
    expect(maximumActiveRequests).toBeGreaterThan(1)
  })

  it('waits at least 1500 ms between request starts', async () => {
    vi.useFakeTimers()
    const ids = [eventId(1), eventId(2), eventId(3)]
    const requestStartTimes = []
    getEventDetail.mockImplementation(async (id) => {
      requestStartTimes.push(Date.now())
      return createDetail(id)
    })

    const resultPromise = syncFavouriteEvents(ids)
    await vi.runAllTimersAsync()
    await resultPromise

    expect(requestStartTimes).toHaveLength(3)
    expect(requestStartTimes[1] - requestStartTimes[0]).toBeGreaterThanOrEqual(1500)
    expect(requestStartTimes[2] - requestStartTimes[1]).toBeGreaterThanOrEqual(1500)
  })

  it('shares an in-flight request for duplicate IDs', async () => {
    vi.useFakeTimers()
    const id = eventId(1)
    let resolveDetail
    getEventDetail.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveDetail = resolve
        })
    )

    const firstPromise = syncFavouriteEvents([id])
    const secondPromise = syncFavouriteEvents([id])
    await Promise.resolve()
    resolveDetail(createDetail(id))

    const [firstResult, secondResult] = await Promise.all([firstPromise, secondPromise])

    expect(firstResult).toEqual(secondResult)
    expect(getEventDetail).toHaveBeenCalledTimes(1)
  })

  it('blocks queued requests for the Retry-After duration after HTTP 429', async () => {
    vi.useFakeTimers()
    const ids = [eventId(1), eventId(2)]
    getEventDetail.mockRejectedValueOnce(createHttpError(429, '10'))

    const resultPromise = syncFavouriteEvents(ids)
    await Promise.resolve()
    await vi.advanceTimersByTimeAsync(1500)
    const results = await resultPromise

    expect(results[0]).toMatchObject({
      id: ids[0],
      status: 'temporary-error',
      reason: 'rate-limited',
      retryAfterMs: 10000,
    })
    expect(results[1]).toMatchObject({
      id: ids[1],
      status: 'temporary-error',
      reason: 'rate-limited',
    })
    expect(results[1].retryAfterMs).toBeGreaterThan(0)
    expect(getEventDetail).toHaveBeenCalledTimes(1)
  })

  it('uses the 60-second default cooldown when Retry-After is absent', async () => {
    vi.useFakeTimers()
    const ids = [eventId(1), eventId(2)]
    getEventDetail.mockRejectedValueOnce(createHttpError(429))

    const resultPromise = syncFavouriteEvents(ids)
    await Promise.resolve()
    await vi.advanceTimersByTimeAsync(1500)
    const results = await resultPromise

    expect(results[0]).toMatchObject({
      status: 'temporary-error',
      reason: 'rate-limited',
      retryAfterMs: 60000,
    })
    expect(results[1]).toMatchObject({
      id: ids[1],
      status: 'temporary-error',
      reason: 'rate-limited',
    })
    expect(results[1].retryAfterMs).toBeGreaterThan(0)
    expect(getEventDetail).toHaveBeenCalledTimes(1)
  })
})
