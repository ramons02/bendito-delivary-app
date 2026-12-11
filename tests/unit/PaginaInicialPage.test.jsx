import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import PaginaInicialPage from '../../src/pages/PaginaInicialPage.jsx'
import { conferirRedacao } from './apoioRedacao.js'

const TITULO = 'Seu caixa de delivery, simples como pedir uma marmita.'

function abrir(propriedades = {}) {
  const aoEntrar = vi.fn()
  const resultado = render(<PaginaInicialPage aoEntrar={aoEntrar} {...propriedades} />)
  return { aoEntrar, ...resultado }
}

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn())
  window.scrollTo = vi.fn()
  Element.prototype.scrollIntoView = vi.fn()
  window.history.replaceState(null, '', '/')
})

afterEach(() => {
  vi.unstubAllGlobals()
  window.history.replaceState(null, '', '/')
})

describe('PaginaInicialPage', () => {
  it('tem topo, conteúdo e rodapé, com um único título principal', () => {
    abrir()

    expect(screen.getByRole('banner')).toBeInTheDocument()
    expect(screen.getByRole('main')).toHaveAttribute('id', 'inicio')
    expect(screen.getByRole('contentinfo')).toBeInTheDocument()
    const titulos = screen.getAllByRole('heading', { level: 1 })
    expect(titulos).toHaveLength(1)
    expect(titulos[0]).toHaveTextContent(TITULO)
    expect(within(titulos[0]).getByText('simples')).toBeInTheDocument()
  })

  it('mostra as seções na ordem do contrato', () => {
    const { container } = abrir()

    const regioes = [...container.querySelector('.ini').children].map((filho) => filho.tagName)
    expect(regioes).toEqual(['HEADER', 'MAIN', 'FOOTER'])

    const ordem = [
      'Feito no dia, feito com amor!',
      TITULO,
      'Acesse o caixa do Bendito Fogão',
      'O que você controla',
      'Venda registrada em segundos',
      'A gaveta sempre conta a verdade',
      'Fechamento sem susto',
      'Todos os seus canais, um só caixa',
      'Pronto para o movimento?',
    ]
    const texto = screen.getByRole('main').textContent
    const posicoes = ordem.map((trecho) => texto.indexOf(trecho))
    posicoes.forEach((posicao) => expect(posicao).toBeGreaterThanOrEqual(0))
    expect([...posicoes].sort((a, b) => a - b)).toEqual(posicoes)
  })

  it('tem a navegação de seções e a marca que leva ao início', () => {
    abrir()

    const navegacao = screen.getByRole('navigation', { name: 'Seções da página' })
    expect(within(navegacao).getByRole('link', { name: 'O que você controla' })).toHaveAttribute(
      'href',
      '#recursos'
    )
    expect(within(navegacao).getByRole('link', { name: 'Canais' })).toHaveAttribute(
      'href',
      '#canais'
    )
    expect(screen.getByRole('link', { name: 'Bendito Fogão, início' })).toHaveAttribute(
      'href',
      '#inicio'
    )
  })

  it('traz as seis categorias, os três cartões e os cinco canais na ordem', () => {
    const { container } = abrir()

    const recursos = container.querySelector('#recursos')
    expect(within(recursos).getByRole('heading', { level: 2 })).toHaveTextContent(
      'O que você controla'
    )
    expect(
      within(recursos)
        .getAllByRole('listitem')
        .map((item) => item.textContent)
    ).toEqual(['Vendas', 'Saídas', 'Troco', 'Fechamento', 'Histórico', 'Relatórios'])
    recursos.querySelectorAll('svg').forEach((icone) => {
      expect(icone).toHaveAttribute('aria-hidden', 'true')
    })

    const cartoes = [...container.querySelectorAll('article')]
    expect(cartoes.map((cartao) => cartao.className)).toEqual([
      'ini-banner laranja',
      'ini-banner dourado',
      'ini-banner vermelho',
    ])
    expect(
      cartoes.map((cartao) => within(cartao).getByRole('heading', { level: 3 }).textContent)
    ).toEqual([
      'Venda registrada em segundos',
      'A gaveta sempre conta a verdade',
      'Fechamento sem susto',
    ])
    expect(cartoes.map((cartao) => cartao.querySelector('p').textContent)).toEqual([
      'Valor, canal e forma de pagamento. Pagou em dinheiro? O troco aparece na hora.',
      'Motoboy, compra de última hora e sangria, tudo com a origem do dinheiro.',
      'Conte a gaveta no fim do dia e veja se deu sobra, falta ou se bateu certinho.',
    ])

    const canais = container.querySelector('#canais')
    expect(within(canais).getByRole('heading', { level: 2 })).toHaveTextContent(
      'Todos os seus canais, um só caixa'
    )
    expect(
      within(canais).getByText(
        'Acompanhe de onde vem cada pedido e como foi pago, sem planilha e sem caderno.'
      )
    ).toBeInTheDocument()
    expect(
      within(canais)
        .getAllByRole('listitem')
        .map((item) => item.textContent)
    ).toEqual(['WhatsApp/Balcão', 'Telefone', 'iFood', 'App Próprio', 'Rappi/Outros'])
  })

  it('traz a chamada final e os três contatos', () => {
    abrir()

    expect(screen.getByRole('heading', { name: 'Pronto para o movimento?' })).toBeInTheDocument()
    expect(screen.getByText('Entre e comece a lançar as vendas do dia.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Entrar no sistema' })).toBeInTheDocument()
    const rodape = screen.getByRole('contentinfo')
    expect(within(rodape).getByText('Bendito Fogão')).toBeInTheDocument()
    expect(within(rodape).getByText('Feito no dia, feito com amor!')).toBeInTheDocument()
    for (const contato of [
      'WhatsApp 62 99400-7655',
      'WhatsApp 62 99323-9352',
      '@benditofogaocaseiro2026',
    ]) {
      expect(within(rodape).getByText(contato)).toBeInTheDocument()
    }
    expect(within(rodape).queryByRole('link')).not.toBeInTheDocument()
  })

  it('dá texto alternativo só à logo da apresentação', () => {
    const { container } = abrir()

    expect(screen.getByAltText('Bendito Fogão Marmitaria Delivery')).toBeInTheDocument()
    const doTopo = screen.getByRole('banner').querySelector('img')
    const doRodape = screen.getByRole('contentinfo').querySelector('img')
    expect(doTopo).toHaveAttribute('alt', '')
    expect(doRodape).toHaveAttribute('alt', '')
    expect(container.querySelectorAll('img')).toHaveLength(3)
  })

  it('liga os três acessos a aoEntrar, sem pedir nada ao servidor', async () => {
    const usuario = userEvent.setup()
    const { aoEntrar } = abrir()

    await usuario.click(within(screen.getByRole('banner')).getByRole('button', { name: 'Entrar' }))
    await usuario.click(within(screen.getByRole('main')).getByRole('button', { name: 'Entrar' }))
    await usuario.click(screen.getByRole('button', { name: 'Entrar no sistema' }))

    expect(aoEntrar).toHaveBeenCalledTimes(3)
    expect(fetch).not.toHaveBeenCalled()
  })

  it('não mostra valor em reais e segue a redação', () => {
    const { container } = abrir()

    expect(container.textContent).not.toContain('R$')
    conferirRedacao(container.textContent)
  })

  it('começa no topo ao montar sem abrirNaAncora, mesmo com #canais no endereço', () => {
    window.history.replaceState(null, '', '/#canais')
    abrir({ abrirNaAncora: false })

    expect(window.scrollTo).toHaveBeenCalledWith(0, 0)
    expect(Element.prototype.scrollIntoView).not.toHaveBeenCalled()
  })

  it('vai à seção da âncora com abrirNaAncora', () => {
    window.history.replaceState(null, '', '/#canais')
    const { container } = abrir({ abrirNaAncora: true })

    expect(Element.prototype.scrollIntoView).toHaveBeenCalledTimes(1)
    expect(Element.prototype.scrollIntoView.mock.contexts[0]).toBe(
      container.querySelector('#canais')
    )
    expect(window.scrollTo).not.toHaveBeenCalled()
  })

  it('começa no topo com abrirNaAncora e âncora que não é de seção', () => {
    window.history.replaceState(null, '', '/#outra')
    abrir({ abrirNaAncora: true })

    expect(window.scrollTo).toHaveBeenCalledWith(0, 0)
  })
})
