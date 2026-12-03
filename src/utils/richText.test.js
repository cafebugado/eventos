import { describe, expect, it } from 'vitest'
import { formatRichText, stripRichText } from './richText'

describe('formatRichText (#388)', () => {
  it('retorna string vazia para entradas vazias, nulas ou indefinidas', () => {
    expect(formatRichText('')).toBe('')
    expect(formatRichText(null)).toBe('')
    expect(formatRichText(undefined)).toBe('')
  })

  it('escapa HTML bruto antes de formatar para impedir injeção de tags e eventos', () => {
    const input =
      '<script>alert(1)</script><p onclick="alert(2)">Texto</p><img src="x" onerror="alert(3)" />'
    const html = formatRichText(input)

    expect(html).not.toContain('<script>')
    expect(html).not.toContain('<img ')
    expect(html).not.toMatch(/<p\s+onclick=/i)
    expect(html).toContain('&lt;script&gt;')
    expect(html).toContain('Texto')
  })

  it('bloqueia protocolos perigosos em links Markdown e URLs soltas', () => {
    const javascriptLink = formatRichText('[Clique aqui](javascript:alert(1))')
    expect(javascriptLink).not.toContain('javascript:')
    expect(javascriptLink).not.toContain('<a ')
    expect(javascriptLink).toContain('Clique aqui')

    const dataLink = formatRichText('[Payload](data:text/html,<script>alert(1)</script>)')
    expect(dataLink).not.toContain('data:text/html')
    expect(dataLink).not.toContain('<a ')
  })

  it('gera links seguros com target="_blank" e rel="noopener noreferrer" para http, https e mailto', () => {
    const httpsLink = formatRichText('[Site](https://cafebugado.com.br)')
    expect(httpsLink).toContain(
      '<a href="https://cafebugado.com.br" target="_blank" rel="noopener noreferrer">Site</a>'
    )

    const wwwLink = formatRichText('Acesse www.cafebugado.com.br hoje')
    expect(wwwLink).toContain(
      '<a href="https://www.cafebugado.com.br" target="_blank" rel="noopener noreferrer">www.cafebugado.com.br</a>'
    )

    const mailtoLink = formatRichText('[Contato](mailto:contato@cafebugado.com.br)')
    expect(mailtoLink).toContain(
      '<a href="mailto:contato@cafebugado.com.br" target="_blank" rel="noopener noreferrer">Contato</a>'
    )
  })

  it('formata negrito, itálico, quebras de linha, listas não ordenadas e ordenadas', () => {
    const markdown = [
      '**Negrito** e *itálico*',
      'Linha 1',
      'Linha 2',
      '',
      '- Item A',
      '* Item B',
      '1. Primeiro',
      '2. Segundo',
    ].join('\n')

    const html = formatRichText(markdown)

    expect(html).toContain(
      '<p><strong>Negrito</strong> e <em>itálico</em><br />Linha 1<br />Linha 2</p>'
    )
    expect(html).toContain('<ul><li>Item A</li><li>Item B</li></ul>')
    expect(html).toContain('<ol><li>Primeiro</li><li>Segundo</li></ol>')
  })
})

describe('stripRichText (#388)', () => {
  it('retorna string vazia para entradas vazias, nulas ou indefinidas', () => {
    expect(stripRichText('')).toBe('')
    expect(stripRichText(null)).toBe('')
    expect(stripRichText(undefined)).toBe('')
  })

  it('remove marcações de link, ênfase e listas mantendo o texto puro', () => {
    const input = '**Título** com [link](https://exemplo.com) e *destaque*\n- Item 1\n1. Item 2'
    const plain = stripRichText(input)

    expect(plain).toContain('Título com link e destaque')
    expect(plain).toContain('- Item 1')
    expect(plain).toContain('Item 2')
    expect(plain).not.toContain('https://exemplo.com')
    expect(plain).not.toContain('**')
  })
})
