import { describe, expect, it } from 'vitest'
import { http, HttpResponse } from 'msw'
import { server } from '../test/mocks/server'
import sitemap, { revalidate } from './sitemap'
import { PAGE_REVALIDATE } from '../constants/revalidate'

const API_BASE_URL = 'https://v3.api.eventoscafebugado.cafebugado.com.br'
const SITE_URL = 'https://eventos.cafebugado.com.br'

const STATIC_URLS = [
  `${SITE_URL}/`,
  `${SITE_URL}/eventos`,
  `${SITE_URL}/sobre`,
  `${SITE_URL}/galeria`,
  `${SITE_URL}/contato`,
]

function makeEvents(count, startAt) {
  return Array.from({ length: count }, (_, i) => ({
    slug: `evento-${startAt + i}`,
    updated_at: new Date(Date.UTC(2026, 10, 20, 14, 0, startAt + i)).toISOString(),
  }))
}

describe('sitemap', () => {
  it('lista as rotas estáticas e todos os eventos publicados, paginando a API', async () => {
    const firstPage = makeEvents(100, 0)
    const secondPage = makeEvents(2, 100)
    server.use(
      http.get(`${API_BASE_URL}/events/published`, ({ request }) => {
        const offset = new URL(request.url).searchParams.get('offset')
        return HttpResponse.json(offset === '100' ? secondPage : firstPage)
      })
    )

    const entries = await sitemap()
    const staticEntries = entries.slice(0, 5)

    expect(entries).toHaveLength(5 + 102)
    expect(staticEntries.map((entry) => entry.url)).toEqual(STATIC_URLS)
    staticEntries.forEach((entry) => expect(entry).not.toHaveProperty('lastModified'))
    expect(entries[5]).toEqual({
      url: `${SITE_URL}/eventos/evento-0`,
      lastModified: firstPage[0].updated_at,
    })
    expect(entries[106]).toEqual({
      url: `${SITE_URL}/eventos/evento-101`,
      lastModified: secondPage[1].updated_at,
    })
  })

  it('se a API falhar, devolve só as rotas estáticas', async () => {
    server.use(
      http.get(`${API_BASE_URL}/events/published`, () =>
        HttpResponse.json({ message: 'erro' }, { status: 500 })
      )
    )

    const entries = await sitemap()

    expect(entries.map((entry) => entry.url)).toEqual(STATIC_URLS)
  })

  it('se a API falhar na segunda página, descarta os eventos da primeira', async () => {
    server.use(
      http.get(`${API_BASE_URL}/events/published`, ({ request }) => {
        const offset = new URL(request.url).searchParams.get('offset')
        if (offset === '100') {
          return HttpResponse.json({ message: 'erro' }, { status: 500 })
        }
        return HttpResponse.json(makeEvents(100, 0))
      })
    )

    const entries = await sitemap()

    expect(entries.map((entry) => entry.url)).toEqual(STATIC_URLS)
  })

  it('é ISR (revalidate) com a mesma janela definida em PAGE_REVALIDATE.SITEMAP', () => {
    expect(revalidate).toBe(PAGE_REVALIDATE.SITEMAP)
  })
})
