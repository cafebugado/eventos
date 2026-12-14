import { http, HttpResponse } from 'msw'
import { DEFAULT_API_BASE_URL as API_BASE_URL } from '../../lib/api/apiBaseUrl'

// Handlers MSW para a API dedicada de eventos. Cobrem só o caminho feliz com
// um payload vazio — cada teste sobrescreve o handler relevante via
// server.use(...) quando precisa de um payload ou erro específico.
export const handlers = [
  http.get(`${API_BASE_URL}/events/featured`, () => HttpResponse.json([])),
  http.get(`${API_BASE_URL}/events/upcoming`, () => HttpResponse.json([])),
  http.get(`${API_BASE_URL}/events/slug/:slugOrId/detail`, () =>
    HttpResponse.json({ message: 'Evento não encontrado' }, { status: 404 })
  ),
  http.get(`${API_BASE_URL}/tags`, () => HttpResponse.json([])),
  http.get(`${API_BASE_URL}/events/tags-map`, () => HttpResponse.json({})),
  http.get(`${API_BASE_URL}/events/:eventId/recommended`, () => HttpResponse.json([])),
  http.get(`${API_BASE_URL}/contributors`, () => HttpResponse.json([])),
]
