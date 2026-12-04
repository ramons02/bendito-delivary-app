import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import JanelaPedido from '../../src/components/JanelaPedido.jsx'
import {
  buscarPedido,
  cancelar,
  listar,
  registrarPedido,
} from '../../src/services/pedidoService.js'
import { textoComanda } from '../../src/utils/comandaTexto.js'
import { copiarTexto } from '../../src/utils/copiar.js'
import { adiado, falhaDeRede, pedidoDoCupom } from './apoioPedido.js'

vi.mock('../../src/services/pedidoService.js', () => ({
  registrarPedido: vi.fn(),
  buscarPedido: vi.fn(),
  listar: vi.fn(),
  cancelar: vi.fn(),
}))
vi.mock('../../src/utils/impressao.js', () => ({ imprimir: vi.fn() }))
vi.mock('../../src/utils/copiar.js', () => ({ copiarTexto: vi.fn() }))

const ROTULO = 'Copiar comanda em texto'

const secao = () => screen.queryByRole('region', { name: 'WhatsApp' })
const copiarComanda = () => screen.queryByRole('button', { name: ROTULO })

function abrirPelaLeitura() {
  return render(<JanelaPedido diaId={17} pedidoId={312} numero={4} onFechar={vi.fn()} />)
}

function nenhumServicoChamado() {
  for (const servico of [registrarPedido, buscarPedido, listar, cancelar]) {
    expect(servico).not.toHaveBeenCalled()
  }
}

beforeEach(() => {
  vi.clearAllMocks()
  copiarTexto.mockResolvedValue(true)
})

describe('Copiar comanda em texto na JanelaPedido', () => {
  it('com o pedido do registro, fica na seção WhatsApp logo depois de Copiar mensagem', () => {
    render(<JanelaPedido pedido={pedidoDoCupom()} onFechar={vi.fn()} />)

    const botoes = within(secao()).getAllByRole('button')
    expect(botoes.map((botao) => botao.textContent)).toEqual(['Copiar mensagem', ROTULO])
    expect(copiarComanda()).toHaveClass('nao-imprimir')
    expect(copiarComanda()).toBeEnabled()
  })

  it('com o pedido sem telefone, o botão também aparece', () => {
    render(<JanelaPedido pedido={pedidoDoCupom({ telefone: null })} onFechar={vi.fn()} />)

    expect(within(secao()).getByRole('button', { name: ROTULO })).toBeInTheDocument()
  })

  it('com o pedido cancelado, não há o botão', () => {
    render(<JanelaPedido pedido={pedidoDoCupom({ cancelado: true })} onFechar={vi.fn()} />)

    expect(copiarComanda()).toBeNull()
  })

  it('na leitura, não há o botão enquanto carrega e há depois do pedido não cancelado', async () => {
    const leitura = adiado()
    buscarPedido.mockReturnValue(leitura.promessa)
    abrirPelaLeitura()

    expect(screen.getByText('Carregando o pedido.')).toBeInTheDocument()
    expect(copiarComanda()).toBeNull()

    await act(async () => leitura.resolver(pedidoDoCupom()))

    expect(copiarComanda()).toBeInTheDocument()
  })

  it('na falha de leitura e no pedido lido cancelado, não há o botão', async () => {
    buscarPedido.mockRejectedValueOnce(falhaDeRede())
    const { unmount } = abrirPelaLeitura()
    expect(await screen.findByText('Não foi possível carregar o pedido.')).toBeInTheDocument()
    expect(copiarComanda()).toBeNull()
    unmount()

    buscarPedido.mockResolvedValueOnce(pedidoDoCupom({ cancelado: true }))
    abrirPelaLeitura()
    expect(await screen.findByText('Pedido cancelado')).toBeInTheDocument()
    expect(copiarComanda()).toBeNull()
  })

  it('cancelado em outra aba depois da leitura, o botão continua e copia o pedido lido', async () => {
    const usuario = userEvent.setup()
    const lido = pedidoDoCupom()
    buscarPedido.mockResolvedValue(lido)
    abrirPelaLeitura()
    await waitFor(() => expect(copiarComanda()).toBeInTheDocument())

    buscarPedido.mockResolvedValue(pedidoDoCupom({ cancelado: true }))
    await usuario.click(copiarComanda())

    expect(copiarTexto).toHaveBeenCalledWith(textoComanda(lido), screen.getByRole('dialog'))
    expect(buscarPedido).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(screen.getByRole('button', { name: 'Copiado' })).toHaveFocus())
  })

  it('ao tocar, copia textoComanda(pedido) sem chamar nenhum serviço', async () => {
    const usuario = userEvent.setup()
    const pedido = pedidoDoCupom()
    render(<JanelaPedido pedido={pedido} onFechar={vi.fn()} />)

    await usuario.click(copiarComanda())

    expect(copiarTexto).toHaveBeenCalledTimes(1)
    expect(copiarTexto).toHaveBeenCalledWith(textoComanda(pedido), screen.getByRole('dialog'))
    await waitFor(() =>
      expect(
        within(secao())
          .getAllByRole('button')
          .map((botao) => botao.textContent)
      ).toEqual(['Copiar mensagem', 'Copiado'])
    )
    nenhumServicoChamado()
  })
})
