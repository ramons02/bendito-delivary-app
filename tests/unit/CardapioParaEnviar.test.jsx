import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import CardapioParaEnviar from '../../src/components/CardapioParaEnviar.jsx'
import * as cardapioService from '../../src/services/cardapioService.js'
import { textoCardapio } from '../../src/utils/textoCardapio.js'
import { linkWhatsApp } from '../../src/utils/whatsapp.js'

vi.mock('../../src/services/cardapioService.js', () => ({
  listar: vi.fn(),
  criar: vi.fn(),
  atualizar: vi.fn(),
  inativar: vi.fn(),
  reativar: vi.fn(),
}))

const item = (id, nome, preco, ativo = true) => ({ id, nome, preco, ativo })

const MASSA = [
  item(1, 'Marmita grande', '28.00'),
  item(2, 'Suco natural', '8.50'),
  item(3, 'Água mineral', '4.00'),
  item(4, 'Prato antigo', '30.00', false),
  item(5, 'Bolo de pote', '9.00'),
]

const TITULO_TEXTO = 'Cardápio do Bendito Fogão'
const AJUDA =
  'Lista só os itens ativos, com preço, pronta para colar na conversa ou no status do WhatsApp.'

const secao = () => screen.getByRole('region', { name: 'Cardápio para enviar' })
const previa = () => secao().querySelector('pre')
const link = () => screen.getByRole('link', { name: 'Abrir no WhatsApp' })
const botaoCopiar = () => screen.getByRole('button')

let escrever

/** Toca no botão de copiar e espera a cópia simulada terminar. */
async function copiar() {
  fireEvent.click(botaoCopiar())
  await act(async () => {})
}

const passar = (ms) => act(() => vi.advanceTimersByTime(ms))

beforeEach(() => {
  vi.useFakeTimers()
  vi.clearAllMocks()
  escrever = vi.fn().mockResolvedValue(undefined)
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: { writeText: escrever },
  })
  document.execCommand = vi.fn().mockReturnValue(false)
})

afterEach(() => {
  vi.useRealTimers()
  delete navigator.clipboard
  delete document.execCommand
})

function semChamadaAoServico() {
  for (const funcao of Object.values(cardapioService)) {
    expect(funcao).not.toHaveBeenCalled()
  }
}

describe('CardapioParaEnviar, com itens ativos', () => {
  it('mostra a seção rotulada, o texto de ajuda e a prévia do texto', () => {
    render(<CardapioParaEnviar itens={MASSA} />)

    expect(secao()).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Cardápio para enviar' })).toBeInTheDocument()
    expect(screen.getByText(AJUDA)).toBeInTheDocument()
    expect(previa().textContent).toBe(textoCardapio(MASSA))
    expect(previa()).toHaveClass('whats-previa')
  })

  it('o link abre o wa.me sem número com o texto, em outra aba sem acesso à página', () => {
    render(<CardapioParaEnviar itens={MASSA} />)

    const texto = textoCardapio(MASSA)
    expect(link()).toHaveAttribute('href', linkWhatsApp(null, texto))
    expect(link().getAttribute('href').startsWith('https://wa.me/?text=')).toBe(true)
    expect(link()).toHaveAttribute('target', '_blank')
    expect(link()).toHaveAttribute('rel', 'noopener noreferrer')
    expect(link()).not.toHaveAttribute('aria-disabled')
    expect(link()).not.toHaveClass('desativado')
  })

  it('copia o texto da prévia, mostra Copiado e volta ao rótulo depois de dois segundos', async () => {
    render(<CardapioParaEnviar itens={MASSA} />)
    expect(botaoCopiar()).toHaveTextContent('Copiar cardápio')

    await copiar()

    expect(escrever).toHaveBeenCalledWith(textoCardapio(MASSA))
    expect(botaoCopiar()).toHaveTextContent('Copiado')
    passar(1999)
    expect(botaoCopiar()).toHaveTextContent('Copiado')
    passar(1)
    expect(botaoCopiar()).toHaveTextContent('Copiar cardápio')
    semChamadaAoServico()
  })

  it('com a cópia recusada mostra Não foi possível copiar pelo mesmo tempo', async () => {
    escrever.mockRejectedValue(new Error('negado'))
    render(<CardapioParaEnviar itens={MASSA} />)

    await copiar()

    expect(document.execCommand).toHaveBeenCalledWith('copy')
    expect(botaoCopiar()).toHaveTextContent('Não foi possível copiar')
    passar(2000)
    expect(botaoCopiar()).toHaveTextContent('Copiar cardápio')
  })

  it('a troca da lista muda a prévia e o endereço do link', () => {
    const { rerender } = render(<CardapioParaEnviar itens={MASSA} />)

    const casos = [
      MASSA.map((linha) => (linha.id === 2 ? { ...linha, ativo: false } : linha)),
      MASSA.map((linha) => (linha.id === 1 ? { ...linha, preco: '30.00' } : linha)),
      MASSA.map((linha) => (linha.id === 5 ? { ...linha, nome: 'Torta de frango' } : linha)),
      [...MASSA, item(6, 'Arroz extra', '5.00')],
    ]
    for (const itens of casos) {
      rerender(<CardapioParaEnviar itens={itens} />)
      const texto = textoCardapio(itens)
      expect(previa().textContent).toBe(texto)
      expect(link()).toHaveAttribute('href', linkWhatsApp(null, texto))
    }
    expect(previa().textContent).toContain('Arroz extra: R$ 5,00')
  })

  it('com 60 itens mostra todas as linhas', () => {
    const muitos = Array.from({ length: 60 }, (_, indice) =>
      item(indice + 1, `Item ${String(indice + 1).padStart(2, '0')}`, '10.00')
    )
    render(<CardapioParaEnviar itens={muitos} />)

    const linhas = previa().textContent.split('\n')
    expect(linhas).toHaveLength(64)
    expect(linhas[2]).toBe('Item 01: R$ 10,00')
    expect(linhas[61]).toBe('Item 60: R$ 10,00')
    expect(decodeURIComponent(link().getAttribute('href').split('text=')[1])).toBe(
      previa().textContent
    )
  })
})

describe('CardapioParaEnviar, sem item ativo', () => {
  const SO_INATIVOS = [item(4, 'Prato antigo', '30.00', false)]

  it('a prévia fica só com o título e o link fica desativado, sem endereço', () => {
    render(<CardapioParaEnviar itens={SO_INATIVOS} />)

    expect(previa().textContent).toBe(TITULO_TEXTO)
    expect(link()).not.toHaveAttribute('href')
    expect(link()).toHaveAttribute('role', 'link')
    expect(link()).toHaveAttribute('aria-disabled', 'true')
    expect(link()).toHaveClass('desativado')
    expect(link()).not.toHaveAttribute('tabindex')
  })

  it('o clique no link não abre nada', () => {
    const abrir = vi.spyOn(window, 'open').mockImplementation(() => null)
    render(<CardapioParaEnviar itens={[]} />)

    const evento = new MouseEvent('click', { bubbles: true, cancelable: true })
    link().dispatchEvent(evento)

    expect(abrir).not.toHaveBeenCalled()
    expect(link()).not.toHaveAttribute('href')
    abrir.mockRestore()
  })

  it('o link fica fora da tabulação: o Tab vai direto ao botão de copiar', async () => {
    vi.useRealTimers()
    const usuario = userEvent.setup()
    render(<CardapioParaEnviar itens={[]} />)

    await usuario.tab()

    expect(botaoCopiar()).toHaveFocus()
    expect(link()).not.toHaveFocus()
  })

  it('a cópia continua disponível e copia só o título', async () => {
    render(<CardapioParaEnviar itens={SO_INATIVOS} />)

    expect(botaoCopiar()).toBeEnabled()
    await copiar()

    expect(escrever).toHaveBeenCalledWith(TITULO_TEXTO)
    expect(botaoCopiar()).toHaveTextContent('Copiado')
    semChamadaAoServico()
  })

  it('volta a ter o link quando um item é reativado', () => {
    const { rerender } = render(<CardapioParaEnviar itens={SO_INATIVOS} />)
    rerender(<CardapioParaEnviar itens={[{ ...SO_INATIVOS[0], ativo: true }]} />)

    expect(link()).toHaveAttribute('href', linkWhatsApp(null, previa().textContent))
    expect(link()).not.toHaveAttribute('aria-disabled')
  })
})
