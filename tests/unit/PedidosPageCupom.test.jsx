import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import PedidosPage from '../../src/pages/PedidosPage.jsx'
import { listar } from '../../src/services/cardapioService.js'
import { buscarDiaAtual } from '../../src/services/diaService.js'
import { buscarPedido, registrarPedido } from '../../src/services/pedidoService.js'
import {
  CARDAPIO,
  adiado,
  botaoRegistrar,
  cardapioNaTela,
  dia,
  escolher,
  nomesDoPedido,
  pedidoDoCupom,
  preencher,
  recusaDeCampo,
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
  listar: vi.fn(async (diaId) => ({ diaId, estado: 'EM_ANDAMENTO', itens: [] })),
  cancelar: vi.fn(),
}))

async function abrir() {
  render(<PedidosPage />)
  await cardapioNaTela()
}

async function montar(usuario) {
  await escolher(usuario, 'Marmita grande', 2)
  await escolher(usuario, 'Suco natural')
  await usuario.type(screen.getByLabelText('Buscar item'), 'suco')
  await usuario.type(screen.getByLabelText('Observação (opcional)'), 'sem pimenta')
  await preencher(usuario, { canal: 'WhatsApp/Balcão', forma: 'Dinheiro' })
  await usuario.click(screen.getByRole('button', { name: 'R$ 100,00' }))
}

beforeEach(() => {
  vi.clearAllMocks()
  obterItensVendidos.mockResolvedValue(relacaoVazia())
  listar.mockResolvedValue(CARDAPIO)
  buscarDiaAtual.mockResolvedValue(dia())
  registrarPedido.mockResolvedValue(pedidoDoCupom())
})

describe('PedidosPage, cupom depois do registro', () => {
  it('no 201 limpa o pedido e a busca e abre a janela com a resposta, sem nova leitura', async () => {
    const usuario = userEvent.setup()
    await abrir()
    await montar(usuario)

    await usuario.click(botaoRegistrar())

    const janela = await screen.findByRole('dialog', { name: 'Pedido 4' })
    const texto = textoDe(janela)
    for (const trecho of [
      'Pedido 4',
      '01/12/2026 às 12:35',
      'Cliente: Maria',
      '2 x Marmita grande',
      'R$ 28,00 cada',
      'R$ 64,00',
      'WhatsApp/Balcão',
      'Dinheiro',
      'R$ 100,00',
      'R$ 36,00',
      'Observação: sem pimenta',
    ]) {
      expect(texto).toContain(trecho)
    }
    expect(buscarPedido).not.toHaveBeenCalled()
    expect(nomesDoPedido()).toEqual([])
    expect(screen.getByLabelText('Buscar item')).toHaveValue('')
    expect(screen.getByLabelText('Nome do cliente')).toHaveValue('')
    expect(screen.getByLabelText('Observação (opcional)')).toHaveValue('')
    expect(screen.queryByText('Pedido 4 registrado.')).toBeNull()
    expect(screen.queryByText(/registrado\./)).toBeNull()
    expect(within(janela).getByRole('button', { name: 'Imprimir' })).toHaveFocus()
  })

  it('Registrar pedido já está habilitado quando a janela abre', async () => {
    const envio = adiado()
    registrarPedido.mockReturnValue(envio.promessa)
    const usuario = userEvent.setup()
    await abrir()
    await montar(usuario)
    await usuario.click(botaoRegistrar())
    expect(botaoRegistrar()).toBeDisabled()

    await act(async () => envio.resolver(pedidoDoCupom()))

    expect(screen.getByRole('dialog', { name: 'Pedido 4' })).toBeInTheDocument()
    expect(botaoRegistrar()).toBeEnabled()
  })

  it('Fechar some com a janela e devolve o foco a Registrar pedido', async () => {
    const usuario = userEvent.setup()
    await abrir()
    await montar(usuario)
    await usuario.click(botaoRegistrar())
    const janela = await screen.findByRole('dialog', { name: 'Pedido 4' })

    await usuario.click(within(janela).getByRole('button', { name: 'Fechar' }))

    expect(screen.queryByRole('dialog')).toBeNull()
    expect(botaoRegistrar()).toHaveFocus()
  })

  it('Esc fecha e devolve o foco a Registrar pedido', async () => {
    const usuario = userEvent.setup()
    await abrir()
    await montar(usuario)
    await usuario.click(botaoRegistrar())
    await screen.findByRole('dialog', { name: 'Pedido 4' })

    await usuario.keyboard('{Escape}')

    expect(screen.queryByRole('dialog')).toBeNull()
    expect(botaoRegistrar()).toHaveFocus()
  })

  it('depois de uma recusa, nenhuma janela abre e o pedido fica', async () => {
    registrarPedido.mockRejectedValue(
      recusaDeCampo('cliente', 'O nome do cliente deve ter no máximo 60 caracteres.')
    )
    const usuario = userEvent.setup()
    await abrir()
    await montar(usuario)

    await usuario.click(botaoRegistrar())

    expect(
      await screen.findByText('O nome do cliente deve ter no máximo 60 caracteres.')
    ).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(nomesDoPedido()).toEqual(['Marmita grande', 'Suco natural'])
  })
})
