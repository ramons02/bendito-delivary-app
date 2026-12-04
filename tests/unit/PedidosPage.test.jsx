import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import PedidosPage from '../../src/pages/PedidosPage.jsx'
import { listar } from '../../src/services/cardapioService.js'
import { buscarDiaAtual } from '../../src/services/diaService.js'
import { ErroApi } from '../../src/services/api.js'
import {
  CARDAPIO,
  MARMITA,
  SUCO,
  adiado,
  botaoRegistrar,
  cardapioNaTela,
  dia,
  escolher,
  nomesDoPedido,
  relacaoVazia,
} from './apoioPedido.js'
import { obter as obterItensVendidos } from '../../src/services/itensVendidosService.js'

vi.mock('../../src/services/cardapioService.js', () => ({ listar: vi.fn() }))
vi.mock('../../src/services/diaService.js', () => ({ buscarDiaAtual: vi.fn() }))
// A seção de itens vendidos da aba pede a relação; aqui ela vem vazia.
vi.mock('../../src/services/itensVendidosService.js', () => ({ obter: vi.fn() }))
vi.mock('../../src/services/pedidoService.js', () => ({
  registrarPedido: vi.fn(),
  listar: vi.fn(async (diaId) => ({ diaId, estado: 'EM_ANDAMENTO', itens: [] })),
  cancelar: vi.fn(),
}))

const CARREGANDO = 'Carregando os itens do cardápio.'
const FALHA = 'Não foi possível carregar o cardápio.'

/** Alterna entre a aba Pedidos e outra, como o App faz com o estado `aba`. */
function ComAbas() {
  const [aba, setAba] = useState('pedidos')
  return (
    <>
      <button type="button" onClick={() => setAba('pedidos')}>
        Pedidos
      </button>
      <button type="button" onClick={() => setAba('cardapio')}>
        Cardápio
      </button>
      {aba === 'pedidos' && <PedidosPage />}
    </>
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  obterItensVendidos.mockResolvedValue(relacaoVazia())
})

describe('PedidosPage, carga', () => {
  it('pede o dia atual e os itens ativos e mostra o carregamento com o registro indisponível', async () => {
    const diaPedido = adiado()
    buscarDiaAtual.mockReturnValue(diaPedido.promessa)
    listar.mockResolvedValue(CARDAPIO)

    render(<PedidosPage />)

    expect(screen.getByRole('status')).toHaveTextContent(CARREGANDO)
    expect(botaoRegistrar()).toBeDisabled()
    expect(buscarDiaAtual).toHaveBeenCalledTimes(1)
    expect(listar).toHaveBeenCalledTimes(1)
    expect(listar).toHaveBeenCalledWith()

    await act(async () => diaPedido.resolver(dia()))

    await cardapioNaTela()
    expect(screen.queryByText(CARREGANDO)).toBeNull()
    expect(botaoRegistrar()).toBeEnabled()
  })

  it('na falha do cardápio avisa com Tentar de novo, indisponível enquanto pede', async () => {
    buscarDiaAtual.mockResolvedValue(dia())
    listar.mockRejectedValueOnce(new ErroApi(0, {}))
    const segunda = adiado()
    listar.mockReturnValueOnce(segunda.promessa)
    const usuario = userEvent.setup()

    render(<PedidosPage />)

    expect(await screen.findByRole('alert')).toHaveTextContent(FALHA)
    expect(botaoRegistrar()).toBeDisabled()
    await usuario.click(screen.getByRole('button', { name: 'Tentar de novo' }))

    expect(screen.getByRole('button', { name: 'Tentar de novo' })).toBeDisabled()
    expect(buscarDiaAtual).toHaveBeenCalledTimes(2)
    expect(listar).toHaveBeenCalledTimes(2)

    await act(async () => segunda.resolver(CARDAPIO))
    await cardapioNaTela()
    expect(screen.queryByText(FALHA)).toBeNull()
    expect(botaoRegistrar()).toBeEnabled()
  })

  it('na falha do dia atual também avisa e não habilita o registro', async () => {
    buscarDiaAtual.mockRejectedValue(new ErroApi(500, {}))
    listar.mockResolvedValue(CARDAPIO)

    render(<PedidosPage />)

    expect(await screen.findByRole('alert')).toHaveTextContent(FALHA)
    expect(screen.queryByRole('list', { name: 'Itens do cardápio' })).toBeNull()
    expect(botaoRegistrar()).toBeDisabled()
  })

  it('aplica só a resposta da carga mais recente', async () => {
    buscarDiaAtual.mockResolvedValue(dia())
    listar.mockRejectedValueOnce(new ErroApi(0, {}))
    const antiga = adiado()
    const recente = adiado()
    listar.mockReturnValueOnce(antiga.promessa).mockReturnValueOnce(recente.promessa)

    render(<PedidosPage />)
    await screen.findByRole('alert')
    const botao = screen.getByRole('button', { name: 'Tentar de novo' })
    // Dois pedidos sobrepostos: o segundo toque chega antes de o botão ficar indisponível.
    await act(async () => {
      botao.click()
      botao.click()
    })
    expect(listar).toHaveBeenCalledTimes(3)

    await act(async () => recente.resolver([SUCO]))
    await act(async () => antiga.resolver([MARMITA]))

    await cardapioNaTela()
    expect(screen.getByRole('button', { name: /^Suco natural/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Marmita grande/ })).toBeNull()
  })

  it('pede o cardápio de novo ao voltar à aba e descarta o pedido em montagem', async () => {
    buscarDiaAtual.mockResolvedValue(dia())
    listar.mockResolvedValue(CARDAPIO)
    const usuario = userEvent.setup()

    render(<ComAbas />)
    await cardapioNaTela()
    await escolher(usuario, 'Marmita grande')
    await usuario.type(screen.getByLabelText('Nome do cliente'), 'Maria')
    expect(nomesDoPedido()).toEqual(['Marmita grande'])

    await usuario.click(screen.getByRole('button', { name: 'Cardápio' }))
    await usuario.click(screen.getByRole('button', { name: 'Pedidos' }))

    await cardapioNaTela()
    expect(listar).toHaveBeenCalledTimes(2)
    expect(buscarDiaAtual).toHaveBeenCalledTimes(2)
    expect(nomesDoPedido()).toEqual([])
    expect(screen.getByLabelText('Nome do cliente')).toHaveValue('')
  })
})
