import { describe, expect, it } from 'vitest'
import { buildEventJsonLd, serializeJsonLd } from './eventJsonLd'

const url = 'https://eventos.cafebugado.com.br/eventos/evento'

const event = {
  nome: 'Evento',
  descricao: 'Descrição',
  data_evento: '03/12/2026',
  horario: '08:40',
  modalidade: 'Presencial',
  endereco: null,
  cidade: 'São Paulo',
  estado: 'SP',
}

describe('buildEventJsonLd', () => {
  it('monta o startDate em ISO 8601 com -03:00', () => {
    expect(buildEventJsonLd(event, url).startDate).toBe('2026-12-03T08:40:00-03:00')
  })

  it('usa só a data quando o horário é inválido', () => {
    expect(buildEventJsonLd({ ...event, horario: 'a definir' }, url).startDate).toBe('2026-12-03')
  })

  it('não gera JSON-LD sem local', () => {
    expect(buildEventJsonLd({ ...event, cidade: null }, url)).toBeNull()
  })

  it('não gera JSON-LD com data inválida', () => {
    expect(buildEventJsonLd({ ...event, data_evento: '31/02/2026' }, url)).toBeNull()
  })

  it('não deixa </script> no nome quebrar a marcação', () => {
    const nome = 'Evento </script><script>alert(1)</script>'
    const output = serializeJsonLd(buildEventJsonLd({ ...event, nome }, url))

    expect(output).not.toContain('</script>')
    expect(JSON.parse(output).name).toBe(nome)
  })

  it('não gera JSON-LD quando o nome só tem espaços', () => {
    expect(buildEventJsonLd({ ...event, nome: '   ' }, url)).toBeNull()
  })

  it('usa VirtualLocation e modo online em eventos Online', () => {
    const result = buildEventJsonLd(
      { ...event, modalidade: 'Online', link: 'https://exemplo.com/live' },
      url
    )

    expect(result.eventAttendanceMode).toBe('https://schema.org/OnlineEventAttendanceMode')
    expect(result.location).toEqual({ '@type': 'VirtualLocation', url: 'https://exemplo.com/live' })
  })

  it('não gera JSON-LD em evento Online sem link', () => {
    expect(buildEventJsonLd({ ...event, modalidade: 'Online', link: null }, url)).toBeNull()
  })

  it('usa Place e VirtualLocation em eventos Híbridos', () => {
    const result = buildEventJsonLd(
      { ...event, modalidade: 'Híbrido', link: 'https://exemplo.com/live' },
      url
    )

    expect(result.eventAttendanceMode).toBe('https://schema.org/MixedEventAttendanceMode')
    expect(result.location).toHaveLength(2)
    expect(result.location[0]['@type']).toBe('Place')
    expect(result.location[1]['@type']).toBe('VirtualLocation')
  })

  it('usa só o VirtualLocation em Híbrido sem endereço nem cidade', () => {
    const result = buildEventJsonLd(
      { ...event, modalidade: 'Híbrido', cidade: null, link: 'https://exemplo.com/live' },
      url
    )

    expect(result.location).toEqual({ '@type': 'VirtualLocation', url: 'https://exemplo.com/live' })
  })
})
