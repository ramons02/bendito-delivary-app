import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import ListaPedidos from '../../src/components/ListaPedidos.jsx'
import PedidosPage from '../../src/pages/PedidosPage.jsx'
import { listar as listarCardapio } from '../../src/services/cardapioService.js'
import { buscarDiaAtual } from '../../src/services/diaService.js'
import { obter as obterItensVendidos } from '../../src/services/itensVendidosService.js'
import { buscarPedido, listar as listarPedidos } from '../../src/services/pedidoService.js'
import {
  CARDAPIO,
  MENSAGENS_LISTA,
  cancelado,
  cardapioNaTela,
  dia,
  linhaDaLista,
  listaDoDia,
  pedidosDoGuia,
  relacaoVazia,
  textoDe,
} from './apoioPedido.js'

vi.mock('../../src/services/cardapioService.js', () => ({ listar: vi.fn() }))
vi.mock('../../src/services/diaService.js', () => ({ buscarDiaAtual: vi.fn() }))
vi.mock('../../src/services/itensVendidosService.js', () => ({ obter: vi.fn() }))
vi.mock('../../src/services/pedidoService.js', () => ({
  registrarPedido: vi.fn(),
  buscarPedido: vi.fn(),
  listar: vi.fn(),
  cancelar: vi.fn(),
}))

const whatsDa = (numero) => within(linhaDaLista(numero)).queryByRole('button', { name: 'WhatsApp' })

function listaComCancelado(extra) {
  const [carla, bruno, ana] = pedidosDoGuia()
  return listaDoDia([carla, cancelado(bruno), ana], extra)
}

beforeEach(() => {
  vi.resetAllMocks()
  obterItensVendidos.mockResolvedValue(relacaoVazia())
  listarCardapio.mockResolvedValue(CARDAPIO)
  buscarDiaAtual.mockResolvedValue(dia())
  listarPedidos.mockResolvedValue(listaDoDia())
})

describe('botão WhatsApp da lista', () => {
  it.each([['EM_ANDAMENTO'], ['ENCERRADO']])(
    'com o dia %s, a linha não cancelada tem WhatsApp e a cancelada não',
    (estado) => {
      render(<ListaPedidos lista={listaComCancelado({ estado })} onReimprimir={vi.fn()} />)

      expect(whatsDa(3)).toBeInTheDocument()
      expect(whatsDa(1)).toBeInTheDocument()
      expect(whatsDa(2)).toBeNull()
      expect(whatsDa(1)).toHaveClass('botao-mini')
    }
  )

  it('tocar chama a ação de abrir a janela com o pedido, o botão e a origem WhatsApp', async () => {
    const usuario = userEvent.setup()
    const onReimprimir = vi.fn()
    render(<ListaPedidos lista={listaDoDia()} onReimprimir={onReimprimir} />)

    const botao = whatsDa(2)
    await usuario.click(botao)

    expect(onReimprimir).toHaveBeenCalledTimes(1)
    expect(onReimprimir.mock.calls[0][0]).toMatchObject({ id: 313, numero: 2 })
    expect(onReimprimir.mock.calls[0][1]).toBe(botao)
    expect(onReimprimir.mock.calls[0][2]).toBe('whatsapp')
  })

  it('na aba Pedidos, abre a janela no modo de leitura com o foco em Pedido recebido e o devolve ao fechar', async () => {
    const usuario = userEvent.setup()
    const [carla] = pedidosDoGuia()
    buscarPedido.mockResolvedValue(carla)
    render(<PedidosPage />)
    await cardapioNaTela()
    await waitFor(() => expect(screen.queryByText(MENSAGENS_LISTA.CARREGANDO)).toBeNull())

    const botao = whatsDa(3)
    await usuario.click(botao)

    const janela = await screen.findByRole('dialog', { name: 'Pedido 3' })
    expect(buscarPedido).toHaveBeenCalledWith(17, 314)
    await waitFor(() =>
      expect(within(janela).getByRole('radio', { name: 'Pedido recebido' })).toHaveFocus()
    )
    expect(textoDe(janela)).toContain('Olá, Carla! Recebemos o seu pedido 3 no Bendito Fogão.')

    await usuario.click(within(janela).getByRole('button', { name: 'Fechar' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    await waitFor(() => expect(botao).toHaveFocus())
  })

  it('Reimprimir continua abrindo com o foco em Imprimir', async () => {
    const usuario = userEvent.setup()
    const [carla] = pedidosDoGuia()
    buscarPedido.mockResolvedValue(carla)
    render(<PedidosPage />)
    await cardapioNaTela()
    await waitFor(() => expect(screen.queryByText(MENSAGENS_LISTA.CARREGANDO)).toBeNull())

    await usuario.click(within(linhaDaLista(3)).getByRole('button', { name: 'Reimprimir' }))

    const janela = await screen.findByRole('dialog', { name: 'Pedido 3' })
    await waitFor(() =>
      expect(within(janela).getByRole('button', { name: 'Imprimir' })).toHaveFocus()
    )
  })
})
