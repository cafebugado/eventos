import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'

const PERSIST_VERSION = 1
const EVENT_SUMMARY_FIELDS = [
  'slug',
  'link',
  'nome',
  'data_evento',
  'horario',
  'dia_semana',
  'periodo',
  'imagem',
  'created_at',
  'modalidade',
  'cidade',
  'estado',
]

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function hasValidId(id) {
  return typeof id === 'string' && id.trim().length > 0
}

function toPersistedFavourite(favourite) {
  if (!isRecord(favourite)) {
    return null
  }

  const summary = isRecord(favourite.summary) ? favourite.summary : favourite
  const id = hasValidId(favourite.id) ? favourite.id : summary.id
  if (!hasValidId(id)) {
    return null
  }

  const persistedSummary = {}
  for (const field of EVENT_SUMMARY_FIELDS) {
    if (summary[field] !== undefined) {
      persistedSummary[field] = summary[field]
    }
  }

  return { id, summary: persistedSummary }
}

function toPersistedFavourites(favourites) {
  if (!Array.isArray(favourites)) {
    return []
  }

  const seenIds = new Set()
  const result = []

  for (const favourite of favourites) {
    const persistedFavourite = toPersistedFavourite(favourite)
    if (!persistedFavourite || seenIds.has(persistedFavourite.id)) {
      continue
    }

    seenIds.add(persistedFavourite.id)
    result.push(persistedFavourite)
  }

  return result
}

function restoreFavourites(favourites) {
  return toPersistedFavourites(favourites).map(({ id, summary }) => ({ ...summary, id }))
}

function computeFavouriteIds(favourites) {
  return new Set(favourites.map((fav) => fav?.id).filter(hasValidId))
}

// Storage compatível com o formato legado do app antigo (localStorage
// 'favourites' guardando um array de eventos direto, sem envelope) — migra
// silenciosamente para o formato do zustand/persist na primeira leitura, para
// que os favoritos dos usuários sobrevivam ao cutover da Fase 5.
const legacyAwareStorage = {
  getItem: (name) => {
    if (typeof window === 'undefined') {
      return null
    }
    const raw = window.localStorage.getItem(name)
    if (!raw) {
      return null
    }
    try {
      const parsed = JSON.parse(raw)
      if (parsed && typeof parsed === 'object' && 'state' in parsed) {
        return raw
      }
      if (Array.isArray(parsed)) {
        return JSON.stringify({ state: { favourites: parsed }, version: 0 })
      }
      return null
    } catch {
      return null
    }
  },
  setItem: (name, value) => {
    if (typeof window === 'undefined') {
      return
    }
    window.localStorage.setItem(name, value)
  },
  removeItem: (name) => {
    if (typeof window === 'undefined') {
      return
    }
    window.localStorage.removeItem(name)
  },
}

export const useFavouritesStore = create(
  persist(
    (set, get) => ({
      favourites: [],
      favouriteIds: new Set(),

      // allEvents: lista completa de eventos, necessária para resolver o
      // objeto completo do evento ao favoritar (mesma limitação do
      // useFavourites.js original).
      toggleFavourite: (eventId, allEvents) => {
        const { favourites } = get()
        const index = favourites.findIndex((fav) => fav?.id === eventId)
        let next

        if (index === -1) {
          const event = (allEvents || []).find((e) => e.id === eventId)
          if (!event) {
            return
          }
          next = [...favourites, event]
        } else {
          next = favourites.filter((fav) => fav?.id !== eventId)
        }

        set({ favourites: next, favouriteIds: computeFavouriteIds(next) })
      },

      updateFavouriteSummary: (eventId, summary) => {
        if (!isRecord(summary)) {
          return
        }

        const { favourites } = get()
        const index = favourites.findIndex((fav) => fav?.id === eventId)
        if (index === -1) {
          return
        }

        const favourite = favourites[index]
        const updatedFavourite = { ...favourite }
        let changed = false

        for (const field of EVENT_SUMMARY_FIELDS) {
          if (summary[field] !== undefined && !Object.is(favourite[field], summary[field])) {
            updatedFavourite[field] = summary[field]
            changed = true
          }
        }

        if (!changed) {
          return
        }

        const next = [...favourites]
        next[index] = updatedFavourite
        set({ favourites: next })
      },
    }),
    {
      name: 'favourites',
      storage: createJSONStorage(() => legacyAwareStorage),
      version: PERSIST_VERSION,
      partialize: (state) => ({ favourites: toPersistedFavourites(state.favourites) }),
      migrate: (persistedState, version) => {
        if (version !== 0) {
          throw new Error(`Versão de favoritos não suportada para migração: ${version}`)
        }
        if (!isRecord(persistedState) || !Array.isArray(persistedState.favourites)) {
          throw new Error('Formato persistido de favoritos inválido para migração')
        }

        return { favourites: toPersistedFavourites(persistedState.favourites) }
      },
      merge: (persistedState, currentState) => {
        const favourites = restoreFavourites(persistedState?.favourites)
        return {
          ...currentState,
          favourites,
          favouriteIds: computeFavouriteIds(favourites),
        }
      },
    }
  )
)
