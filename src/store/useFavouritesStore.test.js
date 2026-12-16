import { beforeEach, describe, expect, it } from 'vitest'
import { useFavouritesStore } from './useFavouritesStore'

const events = [
  {
    id: '1',
    slug: 'evento-1',
    link: 'https://example.com/evento-1',
    nome: 'Evento 1',
    data_evento: '20/02/2999',
    horario: '19:00',
    dia_semana: 'Sexta-feira',
    periodo: 'Noturno',
    imagem: 'https://example.com/evento-1.png',
    created_at: '2026-01-01T10:00:00.000Z',
    modalidade: 'Presencial',
    cidade: 'São Paulo',
    estado: 'SP',
    descricao: 'Descrição não necessária no card de favoritos',
    endereco: 'Rua de exemplo',
  },
  {
    id: '2',
    slug: 'evento-2',
    nome: 'Evento 2',
    data_evento: '21/02/2999',
    horario: '20:00',
    dia_semana: 'Sábado',
    periodo: 'Noturno',
    imagem: null,
    created_at: '2026-01-02T10:00:00.000Z',
    modalidade: 'Online',
    cidade: null,
    estado: null,
  },
]

const expectedEvents = events.map((event) => {
  const {
    id,
    slug,
    link,
    nome,
    data_evento,
    horario,
    dia_semana,
    periodo,
    imagem,
    created_at,
    modalidade,
    cidade,
    estado,
  } = event

  return {
    id,
    slug,
    ...(link === undefined ? {} : { link }),
    nome,
    data_evento,
    horario,
    dia_semana,
    periodo,
    imagem,
    created_at,
    modalidade,
    cidade,
    estado,
  }
})

const getPersistedValue = () => JSON.parse(window.localStorage.getItem('favourites'))

async function rehydrateStoredValue(value) {
  window.localStorage.setItem('favourites', JSON.stringify(value))
  await useFavouritesStore.persist.rehydrate()
}

describe('useFavouritesStore', () => {
  beforeEach(() => {
    useFavouritesStore.setState({ favourites: [], favouriteIds: new Set() })
    window.localStorage.clear()
  })

  it('migra o envelope Zustand da versão 0 para o resumo mínimo da versão atual', async () => {
    await rehydrateStoredValue({
      state: { favourites: [events[1], events[0]] },
      version: 0,
    })

    expect(useFavouritesStore.getState().favourites).toEqual([expectedEvents[1], expectedEvents[0]])
    expect(getPersistedValue()).toEqual({
      state: {
        favourites: [
          {
            id: '2',
            summary: {
              slug: 'evento-2',
              nome: 'Evento 2',
              data_evento: '21/02/2999',
              horario: '20:00',
              dia_semana: 'Sábado',
              periodo: 'Noturno',
              imagem: null,
              created_at: '2026-01-02T10:00:00.000Z',
              modalidade: 'Online',
              cidade: null,
              estado: null,
            },
          },
          {
            id: '1',
            summary: {
              slug: 'evento-1',
              link: 'https://example.com/evento-1',
              nome: 'Evento 1',
              data_evento: '20/02/2999',
              horario: '19:00',
              dia_semana: 'Sexta-feira',
              periodo: 'Noturno',
              imagem: 'https://example.com/evento-1.png',
              created_at: '2026-01-01T10:00:00.000Z',
              modalidade: 'Presencial',
              cidade: 'São Paulo',
              estado: 'SP',
            },
          },
        ],
      },
      version: 1,
    })
  })

  it('migra o array legado e preserva os eventos na store para os consumidores atuais', async () => {
    await rehydrateStoredValue([events[0]])

    expect(useFavouritesStore.getState().favourites).toEqual([expectedEvents[0]])
    expect(useFavouritesStore.getState().favourites[0]).toMatchObject({
      id: '1',
      slug: 'evento-1',
      link: 'https://example.com/evento-1',
      nome: 'Evento 1',
      data_evento: '20/02/2999',
      horario: '19:00',
      imagem: 'https://example.com/evento-1.png',
      cidade: 'São Paulo',
      estado: 'SP',
    })
    expect(getPersistedValue().version).toBe(1)
    expect(getPersistedValue().state.favourites[0]).toMatchObject({
      id: '1',
      summary: { link: 'https://example.com/evento-1' },
    })
  })

  it('persiste somente ID e campos do resumo necessários ao card', () => {
    useFavouritesStore.getState().toggleFavourite('1', events)

    const persisted = getPersistedValue()
    expect(persisted).toEqual({
      state: {
        favourites: [
          {
            id: '1',
            summary: {
              slug: 'evento-1',
              link: 'https://example.com/evento-1',
              nome: 'Evento 1',
              data_evento: '20/02/2999',
              horario: '19:00',
              dia_semana: 'Sexta-feira',
              periodo: 'Noturno',
              imagem: 'https://example.com/evento-1.png',
              created_at: '2026-01-01T10:00:00.000Z',
              modalidade: 'Presencial',
              cidade: 'São Paulo',
              estado: 'SP',
            },
          },
        ],
      },
      version: 1,
    })
    expect(JSON.stringify(persisted)).not.toContain('descricao')
    expect(JSON.stringify(persisted)).not.toContain('endereco')
    expect(persisted.state.favourites[0].summary.link).toBe('https://example.com/evento-1')
  })

  it('preserva ordem, descarta registros sem ID e evita IDs duplicados na migração', async () => {
    await rehydrateStoredValue({
      state: {
        favourites: [
          events[1],
          { nome: 'Sem ID' },
          { ...events[1], nome: 'Duplicado com dados antigos' },
          events[0],
          { ...events[0], id: '' },
        ],
      },
      version: 0,
    })

    expect(useFavouritesStore.getState().favourites).toEqual([expectedEvents[1], expectedEvents[0]])
    expect(useFavouritesStore.getState().favourites.map((event) => event.id)).toEqual(['2', '1'])
    expect(useFavouritesStore.getState().favouriteIds).toEqual(new Set(['2', '1']))
  })

  it('reconstrói favouriteIds a partir do novo formato durante a hidratação', async () => {
    await rehydrateStoredValue({
      state: {
        favourites: [
          { id: '2', summary: { nome: 'Evento 2' } },
          { id: '1', summary: { nome: 'Evento 1' } },
        ],
      },
      version: 1,
    })

    const { favouriteIds } = useFavouritesStore.getState()
    expect(favouriteIds).toEqual(new Set(['2', '1']))
    expect(useFavouritesStore.getState().favourites).toEqual([
      { nome: 'Evento 2', id: '2' },
      { nome: 'Evento 1', id: '1' },
    ])
  })

  it('mantém o payload malformado sem sobrescrevê-lo durante a hidratação', async () => {
    const malformedValue = '{json inválido'
    window.localStorage.setItem('favourites', malformedValue)

    await useFavouritesStore.persist.rehydrate()

    expect(window.localStorage.getItem('favourites')).toBe(malformedValue)
    expect(useFavouritesStore.getState().favourites).toEqual([])
  })

  it('adiciona um evento aos favoritos sem alterar o objeto em memória', () => {
    useFavouritesStore.getState().toggleFavourite('1', events)

    const { favourites, favouriteIds } = useFavouritesStore.getState()
    expect(favourites).toEqual([events[0]])
    expect(favouriteIds.has('1')).toBe(true)
  })

  it('remove um evento já favoritado', () => {
    useFavouritesStore.getState().toggleFavourite('1', events)
    useFavouritesStore.getState().toggleFavourite('1', events)

    const { favourites, favouriteIds } = useFavouritesStore.getState()
    expect(favourites).toEqual([])
    expect(favouriteIds.has('1')).toBe(false)
  })

  it('ignora toggle para um evento inexistente na lista', () => {
    useFavouritesStore.getState().toggleFavourite('999', events)

    expect(useFavouritesStore.getState().favourites).toEqual([])
  })

  it('atualiza somente os campos do resumo de um favorito existente', () => {
    const favourite = { ...events[0], descricao: 'Descrição local', endereco: 'Endereço local' }
    useFavouritesStore.setState({
      favourites: [favourite],
      favouriteIds: new Set(['1']),
    })
    const favouriteIdsBeforeUpdate = useFavouritesStore.getState().favouriteIds
    const updatedSummary = {
      ...expectedEvents[0],
      nome: 'Evento atualizado',
      data_evento: '22/02/2999',
      id: 'outro-id',
      descricao: 'Descrição da API',
    }

    useFavouritesStore.getState().updateFavouriteSummary('1', updatedSummary)

    expect(useFavouritesStore.getState().favourites).toEqual([
      {
        ...favourite,
        nome: 'Evento atualizado',
        data_evento: '22/02/2999',
      },
    ])
    expect(useFavouritesStore.getState().favourites[0].id).toBe('1')
    expect(useFavouritesStore.getState().favouriteIds).toBe(favouriteIdsBeforeUpdate)
  })

  it('preserva a posição do favorito atualizado no array', () => {
    useFavouritesStore.setState({
      favourites: [...events],
      favouriteIds: new Set(['1', '2']),
    })

    useFavouritesStore.getState().updateFavouriteSummary('2', {
      ...expectedEvents[1],
      nome: 'Evento 2 atualizado',
    })

    expect(useFavouritesStore.getState().favourites.map((favourite) => favourite.id)).toEqual([
      '1',
      '2',
    ])
    expect(useFavouritesStore.getState().favourites[1].nome).toBe('Evento 2 atualizado')
  })

  it('preserva propriedades locais que não pertencem ao resumo persistido', () => {
    const favourite = {
      ...events[0],
      descricao: 'Descrição local',
      endereco: 'Endereço local',
      propriedadeLocal: { origem: 'usuário' },
    }
    useFavouritesStore.setState({ favourites: [favourite] })

    useFavouritesStore.getState().updateFavouriteSummary('1', {
      ...expectedEvents[0],
      nome: 'Evento atualizado',
      descricao: 'Descrição recebida',
      propriedadeLocal: { origem: 'API' },
    })

    expect(useFavouritesStore.getState().favourites[0]).toMatchObject({
      nome: 'Evento atualizado',
      descricao: 'Descrição local',
      endereco: 'Endereço local',
      propriedadeLocal: { origem: 'usuário' },
    })
  })

  it('não cria favorito quando o ID não existe', () => {
    useFavouritesStore.setState({
      favourites: [events[0]],
      favouriteIds: new Set(['1']),
    })
    const stateBeforeUpdate = useFavouritesStore.getState()

    useFavouritesStore.getState().updateFavouriteSummary('999', {
      ...expectedEvents[1],
      id: '999',
    })

    expect(useFavouritesStore.getState()).toBe(stateBeforeUpdate)
    expect(useFavouritesStore.getState().favourites).toEqual([events[0]])
  })

  it('não atualiza o estado quando o resumo recebido é igual ao atual', () => {
    useFavouritesStore.setState({
      favourites: [events[0]],
      favouriteIds: new Set(['1']),
    })
    const stateBeforeUpdate = useFavouritesStore.getState()

    useFavouritesStore.getState().updateFavouriteSummary('1', expectedEvents[0])

    expect(useFavouritesStore.getState()).toBe(stateBeforeUpdate)
  })

  it('atualiza um favorito sem substituir os demais', () => {
    useFavouritesStore.setState({
      favourites: [...events],
      favouriteIds: new Set(['1', '2']),
    })
    const otherFavourite = useFavouritesStore.getState().favourites[0]

    useFavouritesStore.getState().updateFavouriteSummary('2', {
      ...expectedEvents[1],
      nome: 'Evento 2 atualizado',
    })

    const { favourites, favouriteIds } = useFavouritesStore.getState()
    expect(favourites[0]).toBe(otherFavourite)
    expect(favourites[1]).toMatchObject({ id: '2', nome: 'Evento 2 atualizado' })
    expect(favouriteIds).toBeInstanceOf(Set)
    expect(favouriteIds).toEqual(new Set(['1', '2']))
  })
})
