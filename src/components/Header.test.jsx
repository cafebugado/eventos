import { describe, expect, it, vi, beforeEach } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ThemeProvider } from '@mui/material/styles'
import theme from '../theme/theme'
import { vivoVioleta } from '../theme/tokens/vivoVioleta'
import { useFavouritesStore } from '../store/useFavouritesStore'
import Header from './Header'

const { usePathnameMock } = vi.hoisted(() => ({ usePathnameMock: vi.fn(() => '/') }))

vi.mock('next/navigation', () => ({
  usePathname: usePathnameMock,
}))

vi.mock('next/link', () => ({
  default: ({ href, children, ...props }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}))

function renderWithTheme(ui) {
  return render(<ThemeProvider theme={theme}>{ui}</ThemeProvider>)
}

describe('Header', () => {
  beforeEach(() => {
    usePathnameMock.mockReturnValue('/')
    useFavouritesStore.setState({ favourites: [], favouriteIds: new Set() })
    window.localStorage.clear()
  })

  it('renderiza os itens de navegação sem Favoritos quando não há favoritos', () => {
    renderWithTheme(<Header />)
    const nav = screen.getByRole('navigation')
    expect(within(nav).getByRole('link', { name: 'Inicio' })).toBeInTheDocument()
    expect(within(nav).getByRole('link', { name: 'Sobre' })).toBeInTheDocument()
    expect(within(nav).getByRole('link', { name: 'Eventos' })).toBeInTheDocument()
    expect(within(nav).getByRole('link', { name: 'Galeria' })).toBeInTheDocument()
    expect(within(nav).getByRole('link', { name: 'Contato' })).toBeInTheDocument()
    expect(within(nav).queryByRole('link', { name: 'Favoritos' })).not.toBeInTheDocument()
  })

  it('mostra Favoritos quando existe evento favoritado', () => {
    useFavouritesStore.setState({
      favourites: [{ id: '1', nome: 'Evento favorito' }],
      favouriteIds: new Set(['1']),
    })

    renderWithTheme(<Header />)
    const nav = screen.getByRole('navigation')
    expect(within(nav).getByRole('link', { name: 'Favoritos' })).toBeInTheDocument()
  })

  it('exibe o logo otimizado com dimensões definidas para reservar o espaço', () => {
    renderWithTheme(<Header />)
    const logo = screen.getByRole('img', { name: 'Eventos Cafe Bugado' })
    expect(logo).toHaveAttribute('src', '/logo.webp')
    expect(logo).toHaveAttribute('width', '208')
    expect(logo).toHaveAttribute('height', '104')
  })

  it('marca a rota atual como ativa', () => {
    usePathnameMock.mockReturnValue('/eventos')
    renderWithTheme(<Header />)
    const nav = screen.getByRole('navigation')
    expect(within(nav).getByRole('link', { name: 'Eventos' })).toHaveStyle({
      color: vivoVioleta['500'],
    })
  })

  it('alterna o ícone de tema ao clicar no switch', async () => {
    renderWithTheme(<Header />)
    const toggle = screen.getByRole('switch', { name: 'Alternar tema' })

    expect(screen.getByTestId('LightModeOutlinedIcon')).toBeInTheDocument()
    expect(toggle).toHaveAttribute('aria-checked', 'false')

    await userEvent.click(toggle)

    expect(await screen.findByTestId('DarkModeOutlinedIcon')).toBeInTheDocument()
    expect(toggle).toHaveAttribute('aria-checked', 'true')
  })
})
