'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import Container from '@mui/material/Container'
import Stack from '@mui/material/Stack'
import Typography from '@mui/material/Typography'
import Button from '@mui/material/Button'
import FavoriteBorderOutlinedIcon from '@mui/icons-material/FavoriteBorderOutlined'
import CalendarMonthOutlinedIcon from '@mui/icons-material/CalendarMonthOutlined'
import { sortEventsByDate } from '../../utils/eventDate'
import { filterTagsMapByEvents } from '../../utils/tagsMap'
import { useFavouritesStore } from '../../store/useFavouritesStore'
import EventsGrid from '../../components/EventsGrid'
import { getEventsTagsMap } from '../../services/eventService'
import { syncFavouriteEvents } from '../../services/favouriteEventSync'
import { captureError } from '../../lib/sentry'

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function reconcileAvailabilityStates(currentStates, favourites) {
  const nextStates = new Map()

  for (const favourite of favourites) {
    const id = favourite?.id
    if (typeof id !== 'string') {
      continue
    }

    nextStates.set(
      id,
      UUID_PATTERN.test(id) ? (currentStates.get(id) ?? 'checking') : 'unverifiable'
    )
  }

  if (
    nextStates.size === currentStates.size &&
    [...nextStates].every(([id, status]) => currentStates.get(id) === status)
  ) {
    return currentStates
  }

  return nextStates
}

export function applyAvailabilityResult(currentStates, eventId, resultStatus) {
  const availabilityStatus =
    resultStatus === 'available' ||
    resultStatus === 'unavailable' ||
    resultStatus === 'temporary-error'
      ? resultStatus
      : null

  if (
    !availabilityStatus ||
    !currentStates.has(eventId) ||
    currentStates.get(eventId) === availabilityStatus
  ) {
    return currentStates
  }

  return new Map(currentStates).set(eventId, availabilityStatus)
}

// Client Component: os favoritos vivem só no localStorage (useFavouritesStore),
// As tags são buscadas no client apenas quando há favoritos, evitando embutir
// o mapa completo de todos os eventos publicados no HTML estático (ver issue #409).
export default function FavoritosPageClient() {
  const favourites = useFavouritesStore((state) => state.favourites)
  const favouriteIds = useFavouritesStore((state) => state.favouriteIds)
  const toggleFavouriteInStore = useFavouritesStore((state) => state.toggleFavourite)
  const [fetchedTagsMap, setFetchedTagsMap] = useState({})
  const [availabilityById, setAvailabilityById] = useState(() => new Map())
  const availabilityRef = useRef(availabilityById)
  const hasFetchedRef = useRef(false)

  useEffect(() => {
    let isActive = true
    let unsubscribeFromHydration = () => {}

    const syncHydratedFavourites = () => {
      if (!isActive) {
        return
      }

      const currentFavourites = useFavouritesStore.getState().favourites
      const nextAvailability = reconcileAvailabilityStates(
        availabilityRef.current,
        currentFavourites
      )
      if (nextAvailability !== availabilityRef.current) {
        availabilityRef.current = nextAvailability
        setAvailabilityById(nextAvailability)
      }

      const eventIds = currentFavourites
        .map((favourite) => favourite?.id)
        .filter(
          (id) =>
            typeof id === 'string' &&
            UUID_PATTERN.test(id) &&
            availabilityRef.current.get(id) === 'checking'
        )

      if (eventIds.length === 0) {
        return
      }

      syncFavouriteEvents(eventIds)
        .then((results) => {
          for (const result of results) {
            if (!isActive) {
              continue
            }

            const currentFavourite = useFavouritesStore
              .getState()
              .favourites.find(
                (favourite) =>
                  typeof favourite?.id === 'string' &&
                  favourite.id.toLowerCase() === result.id.toLowerCase()
              )

            if (!currentFavourite) {
              continue
            }

            if (result.status === 'available') {
              useFavouritesStore
                .getState()
                .updateFavouriteSummary(currentFavourite.id, result.event)
            }

            const nextAvailability = applyAvailabilityResult(
              availabilityRef.current,
              currentFavourite.id,
              result.status
            )
            if (nextAvailability !== availabilityRef.current) {
              availabilityRef.current = nextAvailability
              setAvailabilityById(nextAvailability)
            }
          }
        })
        .catch((error) => {
          captureError(error, { context: 'FavoritosPageClient.syncFavouriteEvents' })
        })
    }

    if (useFavouritesStore.persist.hasHydrated()) {
      syncHydratedFavourites()
    } else {
      unsubscribeFromHydration =
        useFavouritesStore.persist.onFinishHydration(syncHydratedFavourites)
    }

    return () => {
      isActive = false
      unsubscribeFromHydration()
    }
  }, [favouriteIds])

  useEffect(() => {
    if (favourites.length === 0 || hasFetchedRef.current) {
      return
    }

    hasFetchedRef.current = true
    getEventsTagsMap()
      .then(setFetchedTagsMap)
      .catch((error) => {
        captureError(error, { context: 'FavoritosPageClient.loadEventsTagsMap' })
      })
  }, [favourites.length])

  const agenda = useMemo(() => sortEventsByDate(favourites), [favourites])
  const visibleTagsMap = useMemo(
    () => filterTagsMapByEvents(fetchedTagsMap, agenda),
    [fetchedTagsMap, agenda]
  )
  const toggleFavourite = (eventId) => toggleFavouriteInStore(eventId, agenda)

  return (
    <Container maxWidth="lg" sx={{ py: { xs: 4, md: 6 } }}>
      <Stack spacing={4} sx={{ mb: 4, alignItems: 'center' }}>
        <Typography
          variant="h3"
          component="h1"
          sx={{ fontSize: { xs: '1.85rem', md: '2.25rem' }, textAlign: 'center' }}
        >
          Meus favoritos
        </Typography>
        <Typography
          variant="body1"
          color="text.secondary"
          sx={{ fontSize: '1.05rem', maxWidth: 760, width: '100%', textAlign: 'justify' }}
        >
          Os eventos que você favoritou, reunidos num só lugar.
        </Typography>
      </Stack>

      {agenda.length === 0 ? (
        <Stack spacing={1.5} sx={{ alignItems: 'center', textAlign: 'center', py: 8 }}>
          <FavoriteBorderOutlinedIcon sx={{ fontSize: 48, color: 'text.disabled' }} />
          <Typography variant="h6" component="h2">
            Você ainda não favoritou nenhum evento
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Favorite eventos na listagem para encontrá-los rapidamente por aqui.
          </Typography>
          <Button
            variant="contained"
            component={Link}
            href="/eventos"
            startIcon={<CalendarMonthOutlinedIcon />}
            sx={{ mt: 1 }}
          >
            Ver eventos
          </Button>
        </Stack>
      ) : (
        <EventsGrid
          loading={false}
          error={null}
          filteredEvents={agenda}
          totalEvents={agenda.length}
          viewMode="grid"
          pageSize={agenda.length}
          eventTagsMap={visibleTagsMap}
          availabilityById={availabilityById}
          favouriteIds={favouriteIds}
          toggleFavourite={toggleFavourite}
        />
      )}
    </Container>
  )
}
