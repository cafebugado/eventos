import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { ThemeProvider, createTheme } from '@mui/material/styles'
import ContactPage, { metadata } from './page'

function renderWithTheme(ui) {
  return render(<ThemeProvider theme={createTheme()}>{ui}</ThemeProvider>)
}

describe('ContactPage', () => {
  it('define metadata de título e descrição', () => {
    expect(metadata.title).toMatch(/contato/i)
    expect(metadata.description).toBeTruthy()
  })

  it('renderiza os canais oficiais e não renderiza o formulário de contato', () => {
    renderWithTheme(<ContactPage />)

    const emailLink = screen.getByRole('link', { name: /comunidade\.cafebugado@gmail\.com/i })
    const whatsappLink = screen.getByRole('link', { name: /\+55 11 96188-9886/i })

    expect(emailLink).toHaveAttribute('href', 'mailto:comunidade.cafebugado@gmail.com')
    expect(whatsappLink).toHaveAttribute('href', 'https://wa.me/5511961889886')
    expect(whatsappLink).toHaveAttribute('target', '_blank')
    expect(whatsappLink).toHaveAttribute('rel', 'noopener noreferrer')
    expect(screen.getByText('Brasil')).toBeInTheDocument()
    expect(screen.getByText(/atendimento remoto para todo o brasil\./i)).toBeInTheDocument()

    expect(
      screen.queryByRole('heading', { name: /fale com a comunidade/i })
    ).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /enviar/i })).not.toBeInTheDocument()
  })
})
