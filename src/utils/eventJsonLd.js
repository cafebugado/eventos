import { formatDateToDisplay, formatDateToInput } from './eventDate'
import { stripRichText } from './richText'

const SCHEMA_URL = 'https://schema.org'
const TIME_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/

// Converte DD/MM/YYYY + HH:MM para ISO 8601 no fuso de Brasília
function toStartDate(dateBR, time) {
  // a comparação barra datas inexistentes (31/02 viraria 03/03)
  if (!dateBR || formatDateToDisplay(dateBR) !== dateBR) {
    return null
  }

  const isoDate = formatDateToInput(dateBR)

  // sem horário válido, usa só a data
  // assume horário de Brasília; estados como AM/MT/AC têm outro fuso
  return TIME_REGEX.test(time) ? `${isoDate}T${time}:00-03:00` : isoDate
}

function toPlace(event) {
  const endereco = event.endereco?.trim()
  const cidade = event.cidade?.trim()
  if (!endereco && !cidade) {
    return null
  }

  return {
    '@type': 'Place',
    name: endereco || cidade,
    address: {
      '@type': 'PostalAddress',
      streetAddress: endereco || undefined,
      addressLocality: cidade || undefined,
      addressRegion: event.estado || undefined,
      addressCountry: 'BR',
    },
  }
}

function toVirtualLocation({ link }) {
  return link ? { '@type': 'VirtualLocation', url: link } : null
}

function toAttendance(event) {
  if (event.modalidade === 'Online') {
    return { mode: 'OnlineEventAttendanceMode', location: toVirtualLocation(event) }
  }

  if (event.modalidade === 'Híbrido') {
    const locations = [toPlace(event), toVirtualLocation(event)].filter(Boolean)
    return {
      mode: 'MixedEventAttendanceMode',
      location: locations.length > 1 ? locations : locations[0],
    }
  }

  return { mode: 'OfflineEventAttendanceMode', location: toPlace(event) }
}

export function buildEventJsonLd(event, url) {
  const startDate = toStartDate(event.data_evento, event.horario)
  const { mode, location } = toAttendance(event)

  // sem os campos obrigatórios, melhor não gerar a marcação
  if (!event.nome?.trim() || !startDate || !location) {
    return null
  }

  return {
    '@context': SCHEMA_URL,
    '@type': 'Event',
    name: event.nome,
    description: stripRichText(event.descricao) || undefined,
    startDate,
    eventAttendanceMode: `${SCHEMA_URL}/${mode}`,
    eventStatus: `${SCHEMA_URL}/EventScheduled`,
    location,
    image: event.imagem || undefined,
    url,
  }
}

export function serializeJsonLd(data) {
  return JSON.stringify(data).replace(/</g, '\\u003c')
}
