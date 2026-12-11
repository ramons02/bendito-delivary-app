import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import PedidosPage from '../../src/pages/PedidosPage.jsx'
import { listar as listarCardapio } from '../../src/services/cardapioService.js'
import { buscarDiaAtual } from '../../src/services/diaService.js'
import {
  buscarPedido,
  listar as listarPedidos,
  registrarPedido,
} from '../../src/services/pedidoService.js'
import {
  CARDAPIO,
  MENSAGENS_LISTA,
  adiado,
  botaoRegistrar,
  cardapioNaTela,
  dia,
  escolher,
  falhaDeRede,
  linhaDaLista,
  linhasDaLista,
  listaDoDia,
  pedidoDoCupom,
  pedidosDoGuia,
  preencher,
  recusaApi,
  textoDe,
  relacaoVazia,
} from './apoioPedido.js'
import { obter as obterItensVendidos } from '../../src/services/itensVendidosService.js'

vi.mock('../../src/services/cardapioService.js', () => ({ listar: vi.fn() }))
vi.mock('../../src/services/diaService.js', () => ({ buscarDiaAtual: vi.fn() }))
// A seção de itens vendidos da aba pede a relação; aqui ela vem vazia.
vi.mock('../../src/services/itensVendidosService.js', () => ({ obter: vi.fn() }))
vi.mock('../../src/services/pedidoService.js', () => ({
  registrarPedido: vi.fn(),
  buscarPedido: vi.fn(),
  listar: vi.fn(),
  cancelar: vi.fn(),
}))

function ComAbas() {
  const [aba, setAba] = useState('pedidos')
  return (
    <>
      <button type="button" onClick={() => setAba('pedidos')}>
        Pedidos
      </button>
      <button type="button" onClick={() => setAba('caixa')}>
        Vendas do dia
      </button>
      {aba === 'pedidos' && <PedidosPage />}
    </>
  )
}

async function abrir(elemento = <PedidosPage />) {
  render(elemento)
  await cardapioNaTela()
  await waitFor(() => expect(screen.queryByText(MENSAGENS_LISTA.CARREGANDO)).toBeNull())
}

beforeEach(() => {
  vi.resetAllMocks()
  obterItensVendidos.mockResolvedValue(relacaoVazia())
  listarCardapio.mockResolvedValue(CARDAPIO)
  buscarDiaAtual.mockResolvedValue(dia())
  listarPedidos.mockResolvedValue(listaDoDia())
  buscarPedido.mockResolvedValue(pedidoDoCupom())
})

describe('PedidosPage, lista dos pedidos do dia', () => {
  it('pede a lista do dia depois que o dia atual chega, e mostra o carregamento até ela', async () => {
    const diaPedido = adiado()
    buscarDiaAtual.mockReturnValueOnce(diaPedido.promessa)
    const lista = adiado()
    listarPedidos.mockReturnValueOnce(lista.promessa)

    render(<PedidosPage />)
    expect(listarPedidos).not.toHaveBeenCalled()
    expect(screen.queryByRole('region', { name: 'Pedidos de hoje' })).toBeNull()

    await act(async () => diaPedido.resolver(dia()))
    expect(listarPedidos).toHaveBeenCalledWith(17)
    expect(screen.getByText(MENSAGENS_LISTA.CARREGANDO)).toBeInTheDocument()
    expect(screen.queryByText(MENSAGENS_LISTA.VAZIA)).toBeNull()

    await act(async () => lista.resolver(listaDoDia()))
    expect(linhasDaLista()).toHaveLength(3)
    expect(screen.queryByText(MENSAGENS_LISTA.CARREGANDO)).toBeNull()
  })

  it('mostra a lista vazia num dia sem pedidos', async () => {
    listarPedidos.mockResolvedValue(listaDoDia([]))
    await abrir()
    expect(screen.getByText(MENSAGENS_LISTA.VAZIA)).toBeInTheDocument()
  })

  it('pede a lista de novo depois de um registro com sucesso', async () => {
    const usuario = userEvent.setup()
    listarPedidos.mockResolvedValueOnce(listaDoDia([]))
    registrarPedido.mockResolvedValue(pedidoDoCupom({ numero: 1, id: 400 }))
    await abrir()
    expect(listarPedidos).toHaveBeenCalledTimes(1)

    listarPedidos.mockResolvedValueOnce(listaDoDia([pedidoDoCupom({ numero: 1, id: 400 })]))
    await escolher(usuario, 'Marmita grande')
    await preencher(usuario)
    await usuario.click(botaoRegistrar())

    await screen.findByRole('dialog', { name: 'Pedido 1' })
    await waitFor(() => expect(listarPedidos).toHaveBeenCalledTimes(2))
    expect(listarPedidos).toHaveBeenLastCalledWith(17)
    await waitFor(() => expect(linhasDaLista()).toHaveLength(1))
  })

  it('pede a lista de novo ao voltar à aba, sem pedido periódico', async () => {
    const usuario = userEvent.setup()
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      await abrir(<ComAbas />)
      expect(listarPedidos).toHaveBeenCalledTimes(1)
      await act(async () => vi.advanceTimersByTime(120_000))
      expect(listarPedidos).toHaveBeenCalledTimes(1)

      await usuario.click(screen.getByRole('button', { name: 'Vendas do dia' }))
      await usuario.click(screen.getByRole('button', { name: 'Pedidos' }))
      await waitFor(() => expect(listarPedidos).toHaveBeenCalledTimes(2))
    } finally {
      vi.useRealTimers()
    }
  })

  it('ao passar a exibir outro dia descarta as linhas e pede a lista dele', async () => {
    const usuario = userEvent.setup()
    await abrir()
    expect(linhasDaLista()).toHaveLength(3)

    // O registro recusado pelo dia encerrado faz a página reler o dia atual.
    registrarPedido.mockRejectedValue(
      recusaApi(
        422,
        'Este dia está encerrado e não aceita lançamentos. A tela foi atualizada para o dia em andamento.'
      )
    )
    buscarDiaAtual.mockResolvedValue(dia(18))
    const novaLista = adiado()
    listarPedidos.mockReturnValueOnce(novaLista.promessa)
    await escolher(usuario, 'Marmita grande')
    await preencher(usuario)
    await usuario.click(botaoRegistrar())

    await waitFor(() => expect(listarPedidos).toHaveBeenLastCalledWith(18))
    expect(linhasDaLista()).toEqual([])
    expect(screen.getByText(MENSAGENS_LISTA.CARREGANDO)).toBeInTheDocument()

    await act(async () => novaLista.resolver(listaDoDia([], { diaId: 18 })))
    expect(screen.getByText(MENSAGENS_LISTA.VAZIA)).toBeInTheDocument()
  })

  it('na falha avisa e Tentar de novo pede a lista de novo, mantendo as linhas', async () => {
    const usuario = userEvent.setup()
    listarPedidos.mockRejectedValueOnce(falhaDeRede())
    render(<PedidosPage />)
    await cardapioNaTela()

    const aviso = await screen.findByText(MENSAGENS_LISTA.FALHA_LISTA)
    expect(aviso).toHaveAttribute('role', 'alert')
    expect(screen.queryByText(MENSAGENS_LISTA.VAZIA)).toBeNull()

    const segunda = adiado()
    listarPedidos.mockReturnValueOnce(segunda.promessa)
    const secao = screen.getByRole('region', { name: 'Pedidos de hoje' })
    await usuario.click(within(secao).getByRole('button', { name: 'Tentar de novo' }))
    expect(within(secao).getByRole('button', { name: 'Tentar de novo' })).toBeDisabled()
    expect(listarPedidos).toHaveBeenCalledTimes(2)

    await act(async () => segunda.resolver(listaDoDia()))
    expect(screen.queryByText(MENSAGENS_LISTA.FALHA_LISTA)).toBeNull()
    expect(linhasDaLista()).toHaveLength(3)
  })

  it('aplica só a resposta da lista mais recente', async () => {
    listarPedidos.mockRejectedValueOnce(falhaDeRede())
    render(<PedidosPage />)
    await screen.findByText(MENSAGENS_LISTA.FALHA_LISTA)

    const antiga = adiado()
    const recente = adiado()
    listarPedidos.mockReturnValueOnce(antiga.promessa).mockReturnValueOnce(recente.promessa)
    const botao = within(screen.getByRole('region', { name: 'Pedidos de hoje' })).getByRole(
      'button',
      { name: 'Tentar de novo' }
    )
    await act(async () => {
      botao.click()
      botao.click()
    })
    expect(listarPedidos).toHaveBeenCalledTimes(3)

    const [carla] = pedidosDoGuia()
    await act(async () => recente.resolver(listaDoDia([carla])))
    await act(async () => antiga.resolver(listaDoDia()))
    expect(linhasDaLista()).toHaveLength(1)
    expect(linhaDaLista(3)).toBeDefined()
  })

  it('no 404 relê o dia atual uma única vez e pede a lista do dia novo', async () => {
    listarPedidos
      .mockRejectedValueOnce(recusaApi(404, 'Dia não encontrado.'))
      .mockResolvedValueOnce(listaDoDia([], { diaId: 18 }))
    buscarDiaAtual.mockResolvedValueOnce(dia(17)).mockResolvedValueOnce(dia(18))

    render(<PedidosPage />)
    await screen.findByText(MENSAGENS_LISTA.VAZIA)

    expect(buscarDiaAtual).toHaveBeenCalledTimes(2)
    expect(listarPedidos.mock.calls).toEqual([[17], [18]])
  })

  it('no 404 com o mesmo dia não entra em laço e avisa a falha', async () => {
    listarPedidos.mockRejectedValue(recusaApi(404, 'Dia não encontrado.'))

    render(<PedidosPage />)
    await screen.findByText(MENSAGENS_LISTA.FALHA_LISTA)

    expect(buscarDiaAtual).toHaveBeenCalledTimes(2)
    expect(listarPedidos).toHaveBeenCalledTimes(1)
  })

  it('no 404 com a releitura do dia falhando avisa a falha da lista', async () => {
    listarPedidos.mockRejectedValue(recusaApi(404, 'Dia não encontrado.'))
    buscarDiaAtual.mockResolvedValueOnce(dia()).mockRejectedValueOnce(falhaDeRede())

    render(<PedidosPage />)
    await screen.findByText(MENSAGENS_LISTA.FALHA_LISTA)
    expect(listarPedidos).toHaveBeenCalledTimes(1)
  })

  it('com a lista do dia encerrado mostra as linhas sem Cancelar pedido e não troca de dia', async () => {
    listarPedidos.mockResolvedValue(listaDoDia(pedidosDoGuia(), { estado: 'ENCERRADO' }))
    await abrir()

    expect(linhasDaLista()).toHaveLength(3)
    expect(screen.queryByRole('button', { name: 'Cancelar pedido' })).toBeNull()
    expect(buscarDiaAtual).toHaveBeenCalledTimes(1)
  })

  it('Reimprimir abre a janela do pedido no modo de leitura e devolve o foco ao fechar', async () => {
    const usuario = userEvent.setup()
    const [, bruno] = pedidosDoGuia()
    buscarPedido.mockResolvedValue(bruno)
    await abrir()

    const botao = within(linhaDaLista(2)).getByRole('button', { name: 'Reimprimir' })
    await usuario.click(botao)

    const janela = await screen.findByRole('dialog', { name: 'Pedido 2' })
    expect(buscarPedido).toHaveBeenCalledWith(17, 313)
    await waitFor(() => expect(textoDe(janela)).toContain('Cliente: Bruno'))

    await usuario.click(within(janela).getByRole('button', { name: 'Fechar' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(botao).toHaveFocus()
  })
})
