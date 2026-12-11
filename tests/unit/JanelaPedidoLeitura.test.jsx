import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import JanelaPedido from '../../src/components/JanelaPedido.jsx'
import { buscarPedido } from '../../src/services/pedidoService.js'
import { adiado, falhaDeRede, pedidoDoCupom, recusaApi, textoDe } from './apoioPedido.js'

vi.mock('../../src/services/pedidoService.js', () => ({ buscarPedido: vi.fn() }))

const CARREGANDO = 'Carregando o pedido.'
const FALHA = 'Não foi possível carregar o pedido.'
const NAO_ENCONTRADO = 'Pedido não encontrado.'

function abrir(props = {}) {
  const onFechar = vi.fn()
  const resultado = render(
    <JanelaPedido diaId={17} pedidoId={312} numero={4} onFechar={onFechar} {...props} />
  )
  return { ...resultado, onFechar }
}

const janela = () => screen.getByRole('dialog', { name: 'Pedido 4' })
const botao = (nome) => screen.queryByRole('button', { name: nome })

beforeEach(() => {
  vi.clearAllMocks()
})

describe('JanelaPedido aberta pela reimpressão', () => {
  it('mostra a carga com o nome do pedido, só com Fechar e o foco nele', async () => {
    const leitura = adiado()
    buscarPedido.mockReturnValue(leitura.promessa)
    abrir()

    expect(janela()).toHaveAttribute('aria-modal', 'true')
    expect(within(janela()).getByRole('status')).toHaveTextContent(CARREGANDO)
    expect(botao('Fechar')).toHaveFocus()
    expect(botao('Imprimir')).toBeNull()
    expect(buscarPedido).toHaveBeenCalledWith(17, 312)

    await act(async () => leitura.resolver(pedidoDoCupom()))
  })

  it('no 200 mostra o cupom e leva o foco de Fechar para Imprimir', async () => {
    const leitura = adiado()
    buscarPedido.mockReturnValue(leitura.promessa)
    abrir()
    expect(botao('Fechar')).toHaveFocus()

    await act(async () => leitura.resolver(pedidoDoCupom()))

    expect(screen.queryByText(CARREGANDO)).toBeNull()
    expect(textoDe(janela())).toContain('2 x Marmita grande')
    expect(botao('Imprimir')).toHaveFocus()
  })

  it('no 200 não tira o foco de onde ele foi, fora de Fechar', async () => {
    const leitura = adiado()
    buscarPedido.mockReturnValue(leitura.promessa)
    abrir()
    const outro = document.createElement('button')
    janela().appendChild(outro)
    outro.focus()

    await act(async () => leitura.resolver(pedidoDoCupom()))

    expect(outro).toHaveFocus()
    outro.remove()
  })

  it('o pedido cancelado sai com Pedido cancelado e pode ser impresso', async () => {
    buscarPedido.mockResolvedValue(
      pedidoDoCupom({ cancelado: true, canceladoEm: '2026-12-01T13:02:00-03:00' })
    )
    abrir()

    expect(await screen.findByText('Pedido cancelado')).toBeInTheDocument()
    expect(botao('Imprimir')).toBeEnabled()
  })

  it.each([
    ['500', () => recusaApi(500, 'Erro interno. Tente novamente em instantes.')],
    ['falha de rede', falhaDeRede],
  ])(
    '%s mostra a falha com Tentar de novo, que lê de novo e mostra o cupom',
    async (_nome, erro) => {
      const usuario = userEvent.setup()
      buscarPedido.mockRejectedValueOnce(erro())
      const segunda = adiado()
      buscarPedido.mockReturnValueOnce(segunda.promessa)
      abrir()

      const alerta = await screen.findByRole('alert')
      expect(alerta).toHaveTextContent(FALHA)
      expect(botao('Fechar')).toBeInTheDocument()
      expect(botao('Imprimir')).toBeNull()

      await usuario.click(botao('Tentar de novo'))
      expect(botao('Tentar de novo')).toBeDisabled()
      expect(buscarPedido).toHaveBeenCalledTimes(2)

      await act(async () => segunda.resolver(pedidoDoCupom()))

      expect(screen.queryByText(FALHA)).toBeNull()
      expect(botao('Tentar de novo')).toBeNull()
      expect(textoDe(janela())).toContain('Feito no dia, feito com amor!')
      expect(botao('Imprimir')).toBeInTheDocument()
    }
  )

  it('Tentar de novo que falha de novo volta a ficar disponível', async () => {
    const usuario = userEvent.setup()
    buscarPedido.mockRejectedValue(falhaDeRede())
    abrir()
    await screen.findByText(FALHA)

    await usuario.click(botao('Tentar de novo'))

    await vi.waitFor(() => expect(botao('Tentar de novo')).toBeEnabled())
    expect(screen.getByRole('alert')).toHaveTextContent(FALHA)
    expect(buscarPedido).toHaveBeenCalledTimes(2)
  })

  it.each(['Pedido não encontrado.', 'Dia não encontrado.'])(
    '404 (%s) mostra Pedido não encontrado. só com Fechar',
    async (mensagem) => {
      buscarPedido.mockRejectedValue(recusaApi(404, mensagem))
      abrir()

      const alerta = await screen.findByRole('alert')
      expect(alerta).toHaveTextContent(NAO_ENCONTRADO)
      expect(screen.getAllByRole('button').map((elemento) => elemento.textContent)).toEqual([
        'Fechar',
      ])
    }
  )

  it('descarta a resposta de uma leitura antiga', async () => {
    const antiga = adiado()
    const nova = adiado()
    buscarPedido.mockReturnValueOnce(antiga.promessa).mockReturnValueOnce(nova.promessa)
    const { rerender, onFechar } = abrir()

    rerender(<JanelaPedido diaId={17} pedidoId={313} numero={4} onFechar={onFechar} />)
    await act(async () => nova.resolver(pedidoDoCupom({ cliente: 'Nova' })))
    await act(async () => antiga.resolver(pedidoDoCupom({ cliente: 'Antiga' })))

    expect(textoDe(janela())).toContain('Cliente: Nova')
    expect(textoDe(janela())).not.toContain('Antiga')
  })

  it('resposta que chega depois de fechar não tem efeito', async () => {
    const leitura = adiado()
    buscarPedido.mockReturnValue(leitura.promessa)
    const erros = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { unmount } = abrir()

    unmount()
    await act(async () => leitura.resolver(pedidoDoCupom()))

    expect(screen.queryByRole('dialog')).toBeNull()
    expect(erros).not.toHaveBeenCalled()
    erros.mockRestore()
  })

  it('Esc fecha também durante a carga', async () => {
    const usuario = userEvent.setup()
    buscarPedido.mockReturnValue(adiado().promessa)
    const { onFechar } = abrir()

    await usuario.keyboard('{Escape}')

    expect(onFechar).toHaveBeenCalledTimes(1)
  })
})
