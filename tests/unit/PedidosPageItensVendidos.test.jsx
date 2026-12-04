import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import PedidosPage from '../../src/pages/PedidosPage.jsx'
import { listar as listarCardapio } from '../../src/services/cardapioService.js'
import { buscarDiaAtual } from '../../src/services/diaService.js'
import { obter as obterItensVendidos } from '../../src/services/itensVendidosService.js'
import {
  buscarPedido,
  cancelar as cancelarPedido,
  listar as listarPedidos,
  registrarPedido,
} from '../../src/services/pedidoService.js'
import {
  CARDAPIO,
  MENSAGENS,
  botaoRegistrar,
  cancelado,
  cardapioNaTela,
  dia,
  escolher,
  falhaDeRede,
  fecharJanelaDoPedido,
  linhaDaLista,
  linhasDaLista,
  listaDoDia,
  pedidoDoCupom,
  pedidosDoGuia,
  preencher,
  recusaApi,
  recusaDeCampo,
  relacaoVazia,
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

const FALHA = 'Não foi possível carregar os itens vendidos.'

const RELACAO = {
  diaId: 17,
  itens: [
    { nome: 'Marmita grande', quantidade: 3, valor: '84.00' },
    { nome: 'Suco natural', quantidade: 1, valor: '8.00' },
  ],
  total: { quantidade: 4, valor: '92.00' },
}

function secaoItens() {
  return screen.getByRole('region', { name: 'Itens vendidos hoje' })
}

const botaoNa = (numero, nome) => within(linhaDaLista(numero)).getByRole('button', { name: nome })

async function abrir() {
  render(<PedidosPage />)
  await cardapioNaTela()
  await waitFor(() => expect(linhasDaLista()).toHaveLength(3))
  await within(secaoItens()).findByRole('table')
}

async function registrar(usuario) {
  await escolher(usuario, 'Suco natural')
  await preencher(usuario)
  await usuario.click(botaoRegistrar())
}

beforeEach(() => {
  vi.resetAllMocks()
  listarCardapio.mockResolvedValue(CARDAPIO)
  buscarDiaAtual.mockResolvedValue(dia())
  listarPedidos.mockResolvedValue(listaDoDia())
  buscarPedido.mockResolvedValue(pedidoDoCupom())
  obterItensVendidos.mockResolvedValue(RELACAO)
})

describe('PedidosPage, itens vendidos hoje', () => {
  it('mostra a seção depois da lista dos pedidos do dia, com a relação do dia exibido', async () => {
    await abrir()

    const lista = screen.getByRole('region', { name: 'Pedidos de hoje' })
    const itens = secaoItens()
    expect(lista.compareDocumentPosition(itens) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(obterItensVendidos).toHaveBeenCalledTimes(1)
    expect(obterItensVendidos).toHaveBeenCalledWith(17)
    expect(within(itens).getByText('Marmita grande')).toBeInTheDocument()
  })

  it('não mostra a seção nem pede a relação antes do dia chegar', () => {
    buscarDiaAtual.mockReturnValue(new Promise(() => {}))
    render(<PedidosPage />)

    expect(screen.queryByRole('region', { name: 'Itens vendidos hoje' })).toBeNull()
    expect(obterItensVendidos).not.toHaveBeenCalled()
  })

  it('pede a relação de novo depois de um registro com sucesso', async () => {
    const usuario = userEvent.setup()
    registrarPedido.mockResolvedValue(pedidoDoCupom({ numero: 4, id: 400 }))
    await abrir()

    await registrar(usuario)
    await fecharJanelaDoPedido(usuario, 4)

    await waitFor(() => expect(obterItensVendidos).toHaveBeenCalledTimes(2))
    expect(obterItensVendidos).toHaveBeenLastCalledWith(17)
  })

  it.each([
    ['recusa de campo', () => recusaDeCampo('cliente', 'Informe o nome do cliente.')],
    ['preço alterado', () => recusaApi(422, MENSAGENS.PRECO_ALTERADO)],
    ['falha de rede', falhaDeRede],
  ])('não pede a relação de novo depois de um registro recusado (%s)', async (_, falha) => {
    const usuario = userEvent.setup()
    registrarPedido.mockRejectedValue(falha())
    await abrir()

    await registrar(usuario)

    await waitFor(() => expect(registrarPedido).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(botaoRegistrar()).toBeEnabled())
    expect(obterItensVendidos).toHaveBeenCalledTimes(1)
  })

  it('pede a relação de novo depois de um cancelamento confirmado', async () => {
    const usuario = userEvent.setup()
    const [, bruno] = pedidosDoGuia()
    cancelarPedido.mockResolvedValue(cancelado(bruno))
    await abrir()

    await usuario.click(botaoNa(2, 'Cancelar pedido'))
    await usuario.click(botaoNa(2, 'Confirmar cancelamento'))

    await waitFor(() => expect(obterItensVendidos).toHaveBeenCalledTimes(2))
    expect(obterItensVendidos).toHaveBeenLastCalledWith(17)
  })

  it('não pede a relação quando o cancelamento é desistido', async () => {
    const usuario = userEvent.setup()
    await abrir()

    await usuario.click(botaoNa(2, 'Cancelar pedido'))
    await usuario.click(botaoNa(2, 'Voltar'))

    expect(cancelarPedido).not.toHaveBeenCalled()
    expect(obterItensVendidos).toHaveBeenCalledTimes(1)
  })

  it('não pede a relação quando o cancelamento é recusado por pedido já cancelado', async () => {
    const usuario = userEvent.setup()
    cancelarPedido.mockRejectedValue(recusaApi(422, 'Este pedido já foi cancelado.'))
    await abrir()

    await usuario.click(botaoNa(2, 'Cancelar pedido'))
    await usuario.click(botaoNa(2, 'Confirmar cancelamento'))

    await screen.findByText('Este pedido já foi cancelado.')
    expect(obterItensVendidos).toHaveBeenCalledTimes(1)
  })

  it('pede a relação do dia novo depois da recusa do registro por dia encerrado', async () => {
    const usuario = userEvent.setup()
    registrarPedido.mockRejectedValue(recusaApi(422, MENSAGENS.DIA_ENCERRADO))
    await abrir()
    buscarDiaAtual.mockResolvedValue(dia(18))
    listarPedidos.mockResolvedValue(listaDoDia([], { diaId: 18 }))
    obterItensVendidos.mockResolvedValue(relacaoVazia(18))

    await registrar(usuario)

    await waitFor(() => expect(obterItensVendidos).toHaveBeenLastCalledWith(18))
    expect(obterItensVendidos).toHaveBeenCalledTimes(2)
    expect(
      await within(secaoItens()).findByText('Ainda não há itens vendidos.')
    ).toBeInTheDocument()
  })

  it('com a seção em falha o registro do pedido continua funcionando', async () => {
    const usuario = userEvent.setup()
    obterItensVendidos.mockRejectedValueOnce(falhaDeRede())
    registrarPedido.mockResolvedValue(pedidoDoCupom({ numero: 4, id: 400 }))
    render(<PedidosPage />)
    await cardapioNaTela()
    expect(await within(secaoItens()).findByRole('alert')).toHaveTextContent(FALHA)

    await registrar(usuario)

    await fecharJanelaDoPedido(usuario, 4)
    expect(registrarPedido).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(obterItensVendidos).toHaveBeenCalledTimes(2))
    await within(secaoItens()).findByRole('table')
    expect(within(secaoItens()).queryByRole('alert')).toBeNull()
  })
})
