import { getPublishedEvents } from '../services/eventService'

// Convenção nativa do Next (substitui api/sitemap.ts): qualquer objeto
// exportado aqui vira uma entrada do sitemap.xml servido automaticamente em
// /sitemap.xml — sem Edge Function nem reescrita no vercel.json.
const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://eventos.cafebugado.com.br'
const EVENTS_PAGE_SIZE = 100
const MAX_EVENTS_PAGES = 15
//exige um numero literal e deve ser igual a PAGE_REVALIDATE.SITEMAP
export const revalidate = 3600

const STATIC_ROUTES = [
  { path: '/', priority: 1.0, changeFrequency: 'daily' },
  { path: '/eventos', priority: 0.9, changeFrequency: 'daily' },
  { path: '/sobre', priority: 0.5, changeFrequency: 'monthly' },
  { path: '/galeria', priority: 0.6, changeFrequency: 'weekly' },
  { path: '/contato', priority: 0.4, changeFrequency: 'monthly' },
]

async function fetchAllPublishedEvents() {
  const events = []
  let offset = 0

  for (let page = 0; page < MAX_EVENTS_PAGES; page += 1) {
    const batch = await getPublishedEvents({ limit: EVENTS_PAGE_SIZE, offset })
    events.push(...batch)

    if (batch.length < EVENTS_PAGE_SIZE) {
      break
    }
    offset += EVENTS_PAGE_SIZE
  }

  return events
}

export default async function sitemap() {
  const staticEntries = STATIC_ROUTES.map((route) => ({
    url: `${SITE_URL}${route.path}`,
    changeFrequency: route.changeFrequency,
    priority: route.priority,
  }))
  try {
    const events = await fetchAllPublishedEvents()
    const eventRoutes = events.map((event) => ({
      url: `${SITE_URL}/eventos/${event.slug}`,
      lastModified: event.updated_at,
    }))
    return [...staticEntries, ...eventRoutes]
  } catch {
    return staticEntries
  }
}
