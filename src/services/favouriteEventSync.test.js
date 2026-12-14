import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createDetail, eventId, loadSyncTestContext } from './favouriteEventSync.fixtures'

function createDeferred() {
  let resolve
  const promise = new Promise((resolvePromise) => {
    resolve = resolvePromise
  })
  return { promise, resolve }
}

vi.mock('./eventService', () => ({
  getEventDetail: vi.fn(),
}))

describe('syncFavouriteEvents main flow', () => {
  let getEventDetail
  let syncFavouriteEvents

  beforeEach(async () => {
    ;({ getEventDetail, syncFavouriteEvents } = await loadSyncTestContext(vi))
  })

  it('returns the updated event details for a successful lookup', async () => {
    const id = eventId(1)
    const detail = createDetail(id)
    getEventDetail.mockResolvedValue(detail)

    await expect(syncFavouriteEvents([id])).resolves.toEqual([
      { id, status: 'available', event: detail.evento, tags: detail.tags },
    ])
    expect(getEventDetail).toHaveBeenCalledWith(
      id,
      expect.objectContaining({ cache: 'no-store', retries: 0 })
    )
  })

  it('preserves the original order of the requested IDs', async () => {
    const ids = [eventId(1), eventId(2), eventId(3)]
    getEventDetail.mockImplementation(async (id) => createDetail(id))

    const results = await syncFavouriteEvents(ids)

    expect(results.map((result) => result.id)).toEqual(ids)
  })

  it('notifies each result immediately and resolves the ordered aggregate after all requests', async () => {
    vi.useFakeTimers()
    const ids = [eventId(1), eventId(2)]
    const requests = new Map(ids.map((id) => [id, createDeferred()]))
    const secondResultNotified = createDeferred()
    const notifiedIds = []
    let aggregateResolved = false
    getEventDetail.mockImplementation((id) => requests.get(id).promise)

    const resultsPromise = syncFavouriteEvents(ids, {
      onResult: (result) => {
        notifiedIds.push(result.id)
        if (result.id === ids[1]) {
          secondResultNotified.resolve()
        }
      },
    }).then((results) => {
      aggregateResolved = true
      return results
    })

    await vi.advanceTimersByTimeAsync(1500)
    expect(getEventDetail).toHaveBeenCalledTimes(2)

    requests.get(ids[1]).resolve(createDetail(ids[1]))
    await secondResultNotified.promise

    expect(notifiedIds).toEqual([ids[1]])
    expect(aggregateResolved).toBe(false)

    requests.get(ids[0]).resolve(createDetail(ids[0]))
    const results = await resultsPromise

    expect(notifiedIds).toEqual([ids[1], ids[0]])
    expect(aggregateResolved).toBe(true)
    expect(results.map((result) => result.id)).toEqual(ids)
  })

  it('removes duplicate IDs while preserving their first occurrence', async () => {
    const firstId = eventId(1)
    const secondId = eventId(2)
    getEventDetail.mockImplementation(async (id) => createDetail(id))

    const results = await syncFavouriteEvents([firstId, secondId, firstId])

    expect(results.map((result) => result.id)).toEqual([firstId, secondId])
    expect(getEventDetail).toHaveBeenCalledTimes(2)
  })

  it('rejects IDs that are not UUIDs', async () => {
    const results = await syncFavouriteEvents(['not-a-uuid'])

    expect(results).toEqual([])
    expect(getEventDetail).not.toHaveBeenCalled()
  })

  it('deduplicates equivalent UUIDs regardless of capitalization', async () => {
    const id = 'a0000000-0000-0000-0000-000000000001'
    getEventDetail.mockResolvedValue(createDetail(id))

    const results = await syncFavouriteEvents([id, id.toUpperCase()])

    expect(getEventDetail).toHaveBeenCalledTimes(1)
    expect(getEventDetail).toHaveBeenCalledWith(
      id,
      expect.objectContaining({ cache: 'no-store', retries: 0 })
    )
    expect(results).toHaveLength(1)
  })

  it('accepts a response event ID with different capitalization', async () => {
    const id = 'a0000000-0000-0000-0000-000000000001'
    const detail = createDetail(id)
    detail.evento.id = id.toUpperCase()
    getEventDetail.mockResolvedValue(detail)

    await expect(syncFavouriteEvents([id])).resolves.toEqual([
      { id, status: 'available', event: detail.evento, tags: detail.tags },
    ])
  })

  it('does not cache successful results between sync calls', async () => {
    const id = eventId(1)
    getEventDetail.mockImplementation(async () => createDetail(id))

    await syncFavouriteEvents([id])
    await syncFavouriteEvents([id])

    expect(getEventDetail).toHaveBeenCalledTimes(2)
  })
})
