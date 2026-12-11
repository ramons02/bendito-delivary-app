import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import PedidosPage from '../../src/pages/PedidosPage.jsx'
import { listar } from '../../src/services/cardapioService.js'
import { buscarDiaAtual } from '../../src/services/diaService.js'
import {
  CARDAPIO,
  cardapioNaTela,
  dia,
  escolher,
  item,
  linhaDoPedido,
  nomesDoPedido,
  quantidadeDe,
  textoDe,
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

const TETO = 'O total do pedido deve ser de no máximo R$ 99.999,99.'

async function abrir(itens = CARDAPIO) {
  listar.mockResolvedValue(itens)
  render(<PedidosPage />)
  await cardapioNaTela()
}

beforeEach(() => {
  vi.clearAllMocks()
  obterItensVendidos.mockResolvedValue(relacaoVazia())
  buscarDiaAtual.mockResolvedValue(dia())
})

describe('FormPedido, montagem', () => {
  it('começa vazio, com o total zerado', async () => {
    await abrir()

    expect(screen.getByText('Toque em um item do cardápio para adicionar.')).toBeInTheDocument()
    expect(screen.queryByRole('list', { name: 'Itens' })).toBeNull()
    expect(totalNaTela()).toBe('R$ 0,00')
    expect(screen.getByText('Total do pedido')).toBeInTheDocument()
  })

  it('mostra cada linha com o preço, as quantidades, o subtotal e Remover', async () => {
    const usuario = userEvent.setup()
    await abrir()

    await escolher(usuario, 'Marmita grande', 2)
    await escolher(usuario, 'Suco natural')

    expect(nomesDoPedido()).toEqual(['Marmita grande', 'Suco natural'])
    const marmita = linhaDoPedido('Marmita grande')
    expect(textoDe(marmita)).toContain('R$ 28,00 cada')
    expect(textoDe(marmita.querySelector('.linha-subtotal'))).toBe('R$ 56,00')
    expect(quantidadeDe('Marmita grande')).toBe('2')
    expect(within(marmita).getByRole('button', { name: 'Diminuir Marmita grande' })).toBeEnabled()
    expect(within(marmita).getByRole('button', { name: 'Aumentar Marmita grande' })).toBeEnabled()
    expect(
      within(marmita).getByRole('button', { name: 'Remover Marmita grande' })
    ).toHaveTextContent('Remover')
    expect(textoDe(linhaDoPedido('Suco natural').querySelector('.linha-subtotal'))).toBe('R$ 8,00')
    expect(totalNaTela()).toBe('R$ 64,00')
  })

  it('atualiza o total a cada mudança e tira a linha que chega a zero', async () => {
    const usuario = userEvent.setup()
    await abrir()
    await escolher(usuario, 'Marmita grande', 2)
    await escolher(usuario, 'Suco natural')

    await usuario.click(screen.getByRole('button', { name: 'Aumentar Suco natural' }))
    expect(totalNaTela()).toBe('R$ 72,00')
    await usuario.click(screen.getByRole('button', { name: 'Diminuir Marmita grande' }))
    expect(totalNaTela()).toBe('R$ 44,00')

    await usuario.click(screen.getByRole('button', { name: 'Diminuir Suco natural' }))
    await usuario.click(screen.getByRole('button', { name: 'Diminuir Suco natural' }))
    expect(nomesDoPedido()).toEqual(['Marmita grande'])
    expect(totalNaTela()).toBe('R$ 28,00')

    await usuario.click(screen.getByRole('button', { name: 'Remover Marmita grande' }))
    expect(nomesDoPedido()).toEqual([])
    expect(totalNaTela()).toBe('R$ 0,00')
    expect(screen.getByText('Toque em um item do cardápio para adicionar.')).toBeInTheDocument()
  })

  it('desabilita Aumentar em 999 e mantém 999 ao tocar no item', async () => {
    const usuario = userEvent.setup()
    await abrir([item(9, 'Refrigerante lata', '6.00')])

    await escolher(usuario, 'Refrigerante lata')
    const aumentar = screen.getByRole('button', { name: 'Aumentar Refrigerante lata' })
    act(() => {
      for (let vez = 1; vez < 999; vez += 1) aumentar.click()
    })

    expect(await screen.findByText('999')).toBeInTheDocument()
    expect(aumentar).toBeDisabled()
    await escolher(usuario, 'Refrigerante lata')
    expect(quantidadeDe('Refrigerante lata')).toBe('999')
    expect(totalNaTela()).toBe('R$ 5.994,00')
  })

  it('mostra a mensagem do teto junto do total acima de R$ 99.999,99', async () => {
    const usuario = userEvent.setup()
    await abrir([item(1, 'Banquete', '60000.00')])

    await escolher(usuario, 'Banquete')
    expect(screen.queryByText(TETO)).toBeNull()

    await escolher(usuario, 'Banquete')
    expect(totalNaTela()).toBe('R$ 120.000,00')
    const total = document.querySelector('.total-pedido').parentElement
    expect(within(total).getByText(TETO)).toBeInTheDocument()

    await usuario.click(screen.getByRole('button', { name: 'Diminuir Banquete' }))
    expect(screen.queryByText(TETO)).toBeNull()
  })
})
