import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import AvisoWhatsApp from '../../src/components/AvisoWhatsApp.jsx'
import { copiarTexto } from '../../src/utils/copiar.js'
import { linkWhatsApp, mensagemPedido } from '../../src/utils/whatsapp.js'
import { pedidoDoCupom } from './apoioPedido.js'

vi.mock('../../src/utils/copiar.js', () => ({ copiarTexto: vi.fn() }))

const secao = () => screen.getByRole('region', { name: 'WhatsApp' })
const opcao = (nome) => screen.getByRole('radio', { name: nome })
const previa = () => secao().querySelector('pre')
const linkAbrir = () => screen.queryByRole('link', { name: 'Abrir no WhatsApp' })
const copiar = () => screen.getByRole('button', { name: /Copiar mensagem|Copiado/ })

beforeEach(() => {
  vi.clearAllMocks()
  copiarTexto.mockResolvedValue(true)
  vi.stubGlobal('fetch', vi.fn())
  localStorage.clear()
  sessionStorage.clear()
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('AvisoWhatsApp', () => {
  it('é a região WhatsApp, com título, fora do papel', () => {
    render(<AvisoWhatsApp pedido={pedidoDoCupom()} />)

    expect(secao()).toHaveClass('nao-imprimir')
    expect(within(secao()).getByRole('heading', { name: 'WhatsApp' })).toBeInTheDocument()
  })

  it('tem o grupo Mensagem para o cliente com as três opções e Pedido recebido escolhida', () => {
    render(<AvisoWhatsApp pedido={pedidoDoCupom()} />)

    const grupo = screen.getByRole('group', { name: 'Mensagem para o cliente' })
    expect(
      within(grupo)
        .getAllByRole('radio')
        .map((elemento) => elemento.labels[0].textContent)
    ).toEqual(['Pedido recebido', 'Saiu para entrega', 'Pronto para retirada'])
    expect(opcao('Pedido recebido')).toBeChecked()
    expect(previa().textContent).toBe(mensagemPedido(pedidoDoCupom(), 'recebido'))
  })

  it('as setas escolhem a próxima opção e trocam a prévia', async () => {
    const usuario = userEvent.setup()
    render(<AvisoWhatsApp pedido={pedidoDoCupom()} />)
    opcao('Pedido recebido').focus()

    await usuario.keyboard('{ArrowDown}')
    expect(opcao('Saiu para entrega')).toBeChecked()
    expect(opcao('Saiu para entrega')).toHaveFocus()
    expect(previa().textContent).toBe(mensagemPedido(pedidoDoCupom(), 'entrega'))

    await usuario.keyboard('{ArrowRight}')
    expect(opcao('Pronto para retirada')).toBeChecked()
    expect(previa().textContent).toBe(mensagemPedido(pedidoDoCupom(), 'retirada'))
  })

  it('com telefone, mostra o cliente e o link da mensagem escolhida, que muda com ela', async () => {
    const usuario = userEvent.setup()
    render(<AvisoWhatsApp pedido={pedidoDoCupom()} />)

    expect(within(secao()).getByText('Cliente: (91) 98888-7777')).toBeInTheDocument()
    expect(linkAbrir()).toHaveAttribute(
      'href',
      linkWhatsApp('91988887777', mensagemPedido(pedidoDoCupom(), 'recebido'))
    )
    expect(linkAbrir()).toHaveAttribute('target', '_blank')
    expect(linkAbrir()).toHaveAttribute('rel', 'noopener noreferrer')
    expect(linkAbrir()).toHaveClass('botao', 'botao-principal')

    await usuario.click(opcao('Pronto para retirada'))

    expect(linkAbrir()).toHaveAttribute(
      'href',
      linkWhatsApp('91988887777', mensagemPedido(pedidoDoCupom(), 'retirada'))
    )
    expect(copiar()).toBeInTheDocument()
  })

  it('sem telefone, mostra o aviso para copiar e nenhum link', () => {
    render(<AvisoWhatsApp pedido={pedidoDoCupom({ telefone: null })} />)

    expect(
      within(secao()).getByText(
        'Este pedido não tem telefone. Copie a mensagem e cole na conversa.'
      )
    ).toBeInTheDocument()
    expect(linkAbrir()).toBeNull()
    expect(within(secao()).queryByText(/^Cliente:/)).toBeNull()
    expect(copiar()).toBeInTheDocument()
  })

  it('Copiar mensagem copia o texto escolhido, e trocar a mensagem volta o rótulo', async () => {
    const usuario = userEvent.setup()
    render(<AvisoWhatsApp pedido={pedidoDoCupom({ telefone: null })} />)

    await usuario.click(copiar())
    expect(copiarTexto).toHaveBeenLastCalledWith(
      mensagemPedido(pedidoDoCupom(), 'recebido'),
      undefined
    )
    await waitFor(() => expect(copiar()).toHaveTextContent('Copiado'))

    await usuario.click(opcao('Saiu para entrega'))
    expect(copiar()).toHaveTextContent('Copiar mensagem')

    await usuario.click(copiar())
    expect(copiarTexto).toHaveBeenLastCalledWith(
      mensagemPedido(pedidoDoCupom(), 'entrega'),
      undefined
    )
  })

  it('não chama serviço nem grava nada no navegador', async () => {
    const usuario = userEvent.setup()
    const gravarLocal = vi.spyOn(Storage.prototype, 'setItem')
    render(<AvisoWhatsApp pedido={pedidoDoCupom()} />)

    await usuario.click(opcao('Saiu para entrega'))
    await usuario.click(opcao('Pronto para retirada'))
    await usuario.click(copiar())

    expect(fetch).not.toHaveBeenCalled()
    expect(gravarLocal).not.toHaveBeenCalled()
    expect(localStorage).toHaveLength(0)
    expect(sessionStorage).toHaveLength(0)
    gravarLocal.mockRestore()
  })
})
