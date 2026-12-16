import { getEventDetail } from './eventService'

const MAX_CONCURRENT_REQUESTS = 3
const MIN_REQUEST_INTERVAL_MS = 1500
const TEMPORARY_FAILURE_COOLDOWN_MS = 15000
const DEFAULT_RATE_LIMIT_COOLDOWN_MS = 60000
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const EVENT_DATE_PATTERN = /^(\d{2})\/(\d{2})\/(\d{4})$/

const pendingRequests = []
const inFlightRequests = new Map()
const temporaryFailureCooldowns = new Map()

let activeRequests = 0
let nextRequestAt = 0
let rateLimitUntil = 0
let queueTimer = null

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function hasValidId(id) {
  return isUuid(id)
}

function isNullableString(value) {
  return value === null || typeof value === 'string'
}

function isUuid(value) {
  return typeof value === 'string' && UUID_PATTERN.test(value)
}

function isValidCalendarDate(year, month, day) {
  if (year < 1 || month < 1 || month > 12) {
    return false
  }

  const isLeapYear = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)
  const daysPerMonth = [31, isLeapYear ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
  return day >= 1 && day <= daysPerMonth[month - 1]
}

function isValidEventDate(value) {
  if (typeof value !== 'string') {
    return false
  }

  const match = EVENT_DATE_PATTERN.exec(value)
  return match !== null && isValidCalendarDate(Number(match[3]), Number(match[2]), Number(match[1]))
}

function isValidDateTime(value) {
  if (typeof value !== 'string') {
    return false
  }

  const date = new Date(value)
  return Number.isFinite(date.getTime()) && date.toISOString() === value
}

function isValidTag(tag) {
  return (
    isRecord(tag) && isUuid(tag.id) && typeof tag.nome === 'string' && isNullableString(tag.cor)
  )
}

function isValidEvent(event, requestedId) {
  const nullableSummaryFields = ['periodo', 'imagem', 'modalidade', 'cidade', 'estado']

  return (
    isRecord(event) &&
    isUuid(event.id) &&
    isUuid(requestedId) &&
    event.id.toLowerCase() === requestedId.toLowerCase() &&
    typeof event.slug === 'string' &&
    typeof event.link === 'string' &&
    typeof event.nome === 'string' &&
    isValidEventDate(event.data_evento) &&
    typeof event.horario === 'string' &&
    typeof event.dia_semana === 'string' &&
    isValidDateTime(event.created_at) &&
    nullableSummaryFields.every(
      (field) => Object.hasOwn(event, field) && isNullableString(event[field])
    )
  )
}

function isValidEventDetail(detail, requestedId) {
  return (
    isRecord(detail) &&
    isValidEvent(detail.evento, requestedId) &&
    Array.isArray(detail.tags) &&
    detail.tags.every(isValidTag)
  )
}

function getRetryAfterMs(value, now) {
  if (typeof value === 'string' && value.trim()) {
    const seconds = Number(value)
    if (Number.isFinite(seconds)) {
      return Math.max(0, seconds * 1000)
    }

    const retryAt = Date.parse(value)
    if (Number.isFinite(retryAt)) {
      return Math.max(0, retryAt - now)
    }
  }

  return DEFAULT_RATE_LIMIT_COOLDOWN_MS
}

function getTemporaryFailureReason(error) {
  if (error?.name === 'TimeoutError' || error?.name === 'AbortError') {
    return 'timeout'
  }
  if (error instanceof SyntaxError) {
    return 'invalid-json'
  }
  if (
    error instanceof TypeError ||
    error?.message?.includes('Failed to fetch') ||
    error?.message?.includes('NetworkError') ||
    error?.message?.includes('fetch failed')
  ) {
    return 'network'
  }
  if (error?.status >= 500) {
    return 'server'
  }
  if (typeof error?.status === 'number') {
    return 'http-error'
  }
  return 'request-error'
}

function createRateLimitedResult(id, now) {
  return {
    id,
    status: 'temporary-error',
    reason: 'rate-limited',
    retryAfterMs: Math.max(0, rateLimitUntil - now),
  }
}

function getCooldownResult(id, now) {
  const cooldown = temporaryFailureCooldowns.get(id)
  if (!cooldown) {
    return null
  }
  if (cooldown.until <= now) {
    temporaryFailureCooldowns.delete(id)
    return null
  }

  return {
    id,
    status: 'temporary-error',
    reason: cooldown.reason,
    retryAfterMs: cooldown.until - now,
  }
}

function markTemporaryFailure(id, reason, now) {
  temporaryFailureCooldowns.set(id, {
    until: now + TEMPORARY_FAILURE_COOLDOWN_MS,
    reason,
  })
  return {
    id,
    status: 'temporary-error',
    reason,
    retryAfterMs: TEMPORARY_FAILURE_COOLDOWN_MS,
  }
}

async function fetchFavouriteEvent(id) {
  try {
    const detail = await getEventDetail(id, {
      cache: 'no-store',
      retries: 0,
      abortOnTimeout: true,
      shouldCaptureError: (error) => error?.status !== 404,
    })

    if (!isValidEventDetail(detail, id)) {
      return markTemporaryFailure(id, 'invalid-response', Date.now())
    }

    temporaryFailureCooldowns.delete(id)
    return {
      id,
      status: 'available',
      event: detail.evento,
      tags: detail.tags,
    }
  } catch (error) {
    if (error?.status === 404) {
      temporaryFailureCooldowns.delete(id)
      return { id, status: 'unavailable' }
    }

    const now = Date.now()
    if (error?.status === 429) {
      const retryAfterMs = getRetryAfterMs(error.retryAfter, now)
      rateLimitUntil = Math.max(rateLimitUntil, now + retryAfterMs)
      return {
        id,
        status: 'temporary-error',
        reason: 'rate-limited',
        retryAfterMs,
      }
    }

    const reason = getTemporaryFailureReason(error)
    return markTemporaryFailure(id, reason, now)
  }
}

function pumpQueue() {
  if (queueTimer !== null) {
    return
  }

  while (pendingRequests.length > 0 && activeRequests < MAX_CONCURRENT_REQUESTS) {
    const waitMs = Math.max(0, nextRequestAt - Date.now())
    if (waitMs > 0) {
      queueTimer = setTimeout(() => {
        queueTimer = null
        pumpQueue()
      }, waitMs)
      return
    }

    const request = pendingRequests.shift()
    const now = Date.now()
    if (rateLimitUntil > now) {
      request.resolve(createRateLimitedResult(request.id, now))
      continue
    }

    const cooldownResult = getCooldownResult(request.id, now)
    if (cooldownResult) {
      request.resolve(cooldownResult)
      continue
    }

    activeRequests += 1
    nextRequestAt = now + MIN_REQUEST_INTERVAL_MS

    Promise.resolve()
      .then(() => fetchFavouriteEvent(request.id))
      .then(request.resolve, () =>
        request.resolve({ id: request.id, status: 'temporary-error', reason: 'request-error' })
      )
      .finally(() => {
        activeRequests -= 1
        pumpQueue()
      })
  }
}

function requestFavouriteEvent(id) {
  const existingRequest = inFlightRequests.get(id)
  if (existingRequest) {
    return existingRequest
  }

  const now = Date.now()
  if (rateLimitUntil > now) {
    return Promise.resolve(createRateLimitedResult(id, now))
  }

  const cooldownResult = getCooldownResult(id, now)
  if (cooldownResult) {
    return Promise.resolve(cooldownResult)
  }

  const promise = new Promise((resolve) => {
    pendingRequests.push({ id, resolve })
    pumpQueue()
  })

  inFlightRequests.set(id, promise)
  void promise.then(() => {
    if (inFlightRequests.get(id) === promise) {
      inFlightRequests.delete(id)
    }
  })

  return promise
}

export async function syncFavouriteEvents(eventIds, { onResult } = {}) {
  if (!Array.isArray(eventIds)) {
    return []
  }

  const uniqueIds = []
  const seenIds = new Set()
  for (const id of eventIds) {
    if (hasValidId(id)) {
      const normalizedId = id.toLowerCase()
      if (!seenIds.has(normalizedId)) {
        seenIds.add(normalizedId)
        uniqueIds.push(normalizedId)
      }
    }
  }

  return Promise.all(
    uniqueIds.map((id) =>
      requestFavouriteEvent(id).then((result) => {
        if (typeof onResult === 'function') {
          onResult(result)
        }

        return result
      })
    )
  )
}
