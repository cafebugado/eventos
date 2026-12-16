import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { ThemeProvider, createTheme } from '@mui/material/styles'
import CommunityChannels from './CommunityChannels'

function renderWithTheme(ui) {
  return render(<ThemeProvider theme={createTheme()}>{ui}</ThemeProvider>)
}

describe('CommunityChannels', () => {
  it('exibe o título de apresentação da comunidade', () => {
    renderWithTheme(<CommunityChannels />)

    expect(screen.getByText(/conecte-se com desenvolvedores e/i)).toBeInTheDocument()

    expect(screen.getByText(/faça parte da nossa comunidade!/i)).toBeInTheDocument()
  })

  it('exibe os três canais da comunidade', () => {
    renderWithTheme(<CommunityChannels />)

    expect(screen.getByText('Discord')).toBeInTheDocument()
    expect(screen.getByText('WhatsApp')).toBeInTheDocument()
    expect(screen.getByText('Telegram')).toBeInTheDocument()
  })

  it('apresenta os links corretos para cada canal', () => {
    renderWithTheme(<CommunityChannels />)

    const channels = [
      {
        name: 'Discord',
        href: 'https://discord.com/invite/vm4DgYpz2m',
      },
      {
        name: 'WhatsApp',
        href: 'https://chat.whatsapp.com/CSma4uQURpSFsTpQSS6m9V',
      },
      {
        name: 'Telegram',
        href: 'https://t.me/jornadati/58',
      },
    ]

    channels.forEach(({ name, href }) => {
      const button = screen.getByRole('link', { name: new RegExp(name) })

      expect(button).toHaveAttribute('href', href)
    })
  })

  it('abre os canais em nova aba com os atributos de segurança', () => {
    renderWithTheme(<CommunityChannels />)

    const links = screen.getAllByRole('link')

    links.forEach((link) => {
      expect(link).toHaveAttribute('target', '_blank')
      expect(link).toHaveAttribute('rel', 'noopener noreferrer')
    })
  })
})
