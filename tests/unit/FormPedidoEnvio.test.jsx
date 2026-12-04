import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import PedidosPage from '../../src/pages/PedidosPage.jsx'
import { listar } from '../../src/services/cardapioService.js'
import { buscarDiaAtual } from '../../src/services/diaService.js'
import { registrarPedido } from '../../src/services/pedidoService.js'
import {
  CARDAPIO,
  adiado,
  botaoRegistrar,
  cardapioNaTela,
  dia,
  escolher,
  fecharJanelaDoPedido,
  nomesDoPedido,
  pedidoGravado,
  preencher,
  recusaDeCampo,
  totalNaTela,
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

async function abrir() {
  render(<PedidosPage />)
  await cardapioNaTela()
}

beforeEach(() => {
  vi.clearAllMocks()
  obterItensVendidos.mockResolvedValue(relacaoVazia())
  listar.mockResolvedValue(CARDAPIO)
  buscarDiaAtual.mockResolvedValue(dia())
})

describe('FormPedido, envio', () => {
  it('dois toques rápidos geram uma única chamada, com o botão indisponível até o fim', async () => {
    const envio = adiado()
    registrarPedido.mockReturnValue(envio.promessa)
    const usuario = userEvent.setup()
    await abrir()
    await escolher(usuario, 'Marmita grande')
    await preencher(usuario)
    const botao = botaoRegistrar()

    await act(async () => {
      botao.click()
      botao.click()
    })

    expect(registrarPedido).toHaveBeenCalledTimes(1)
    expect(botao).toBeDisabled()
    await usuario.click(botao)
    expect(registrarPedido).toHaveBeenCalledTimes(1)

    await act(async () => envio.resolver(pedidoGravado(1)))
    expect(botao).toBeEnabled()
  })

  it('volta a habilitar o botão depois de uma recusa', async () => {
    const envio = adiado()
    registrarPedido.mockReturnValue(envio.promessa)
    const usuario = userEvent.setup()
    await abrir()
    await escolher(usuario, 'Marmita grande')
    await preencher(usuario)

    await usuario.click(botaoRegistrar())
    expect(botaoRegistrar()).toBeDisabled()

    await act(async () => envio.rejeitar(recusaDeCampo('cliente', 'Informe o nome do cliente.')))
    expect(botaoRegistrar()).toBeEnabled()
    expect(screen.getByText('Informe o nome do cliente.')).toBeInTheDocument()
  })

  it('Limpar pedido esvazia tudo sem chamar a API', async () => {
    const usuario = userEvent.setup()
    await abrir()
    await usuario.click(botaoRegistrar())
    expect(screen.getByText('Escolha o canal de venda.')).toBeInTheDocument()
    await escolher(usuario, 'Marmita grande', 2)
    await usuario.type(screen.getByLabelText('Buscar item'), 'mar')
    await usuario.type(screen.getByLabelText('Telefone com DDD (opcional)'), '91')
    await usuario.type(screen.getByLabelText('Observação (opcional)'), 'sem cebola')
    await preencher(usuario, { forma: 'Dinheiro', recebido: '100' })

    await usuario.click(screen.getByRole('button', { name: 'Limpar pedido' }))

    expect(nomesDoPedido()).toEqual([])
    expect(totalNaTela()).toBe('R$ 0,00')
    expect(screen.getByLabelText('Buscar item')).toHaveValue('')
    expect(screen.getByLabelText('Nome do cliente')).toHaveValue('')
    expect(screen.getByLabelText('Telefone com DDD (opcional)')).toHaveValue('')
    expect(screen.getByLabelText('Observação (opcional)')).toHaveValue('')
    expect(screen.queryByLabelText('Valor recebido do cliente')).toBeNull()
    expect(screen.getByRole('radio', { name: 'iFood' })).toHaveAttribute('aria-checked', 'false')
    expect(screen.queryByText('Escolha o canal de venda.')).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(registrarPedido).not.toHaveBeenCalled()
  })

  it('dois registros seguidos mostram os números da resposta', async () => {
    registrarPedido.mockResolvedValueOnce(pedidoGravado(1))
    registrarPedido.mockResolvedValueOnce(pedidoGravado(2))
    const usuario = userEvent.setup()
    await abrir()

    await escolher(usuario, 'Marmita grande')
    await preencher(usuario)
    await usuario.click(botaoRegistrar())
    await fecharJanelaDoPedido(usuario, 1)

    await escolher(usuario, 'Suco natural')
    await preencher(usuario, { cliente: 'Bia' })
    await usuario.click(botaoRegistrar())
    expect(await screen.findByRole('dialog', { name: 'Pedido 2' })).toBeInTheDocument()
    expect(screen.queryByRole('dialog', { name: 'Pedido 1' })).toBeNull()
    expect(registrarPedido).toHaveBeenCalledTimes(2)
  })
})
