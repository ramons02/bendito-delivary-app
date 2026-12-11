import { render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import DetalheFechamento from '../../src/components/DetalheFechamento.jsx'
import { obterDetalhe } from '../../src/services/detalheDiaService.js'
import { detalheDoExemplo, normalizar } from './apoioDetalhe.js'

vi.mock('../../src/services/detalheDiaService.js', () => ({
  obterDetalhe: vi.fn(),
}))

/**
 * Pedidos do cenário 11 do guia rápido do detalhe, do mais recente para o
 * mais antigo: Carla em PIX, cancelada; Bruno em dinheiro; Ana em PIX.
 */
const PEDIDOS = [
  {
    id: 503,
    numero: 3,
    registradoEm: '2026-12-01T12:40:00-03:00',
    cliente: 'Carla',
    quantidadeItens: 1,
    formaPagamento: 'PIX',
    total: '28.00',
    cancelado: true,
  },
  {
    id: 502,
    numero: 2,
    registradoEm: '2026-12-01T12:20:00-03:00',
    cliente: 'Bruno',
    quantidadeItens: 1,
    formaPagamento: 'DINHEIRO',
    total: '20.00',
    cancelado: false,
  },
  {
    id: 501,
    numero: 1,
    registradoEm: '2026-12-01T12:05:00-03:00',
    cliente: 'Ana',
    quantidadeItens: 2,
    formaPagamento: 'PIX',
    total: '56.00',
    cancelado: false,
  },
]

const ITENS_VENDIDOS = [
  { nome: 'Marmita grande', quantidade: 2, valor: '56.00' },
  { nome: 'Marmita pequena', quantidade: 1, valor: '20.00' },
]

async function abrirCom(extra) {
  obterDetalhe.mockResolvedValue(detalheDoExemplo(extra))
  render(<DetalheFechamento diaId={17} onFechar={vi.fn()} />)
  await screen.findByRole('heading', { name: /^Vendas de/ })
}

function secaoItens() {
  return screen.queryByRole('region', { name: 'Itens vendidos' })
}

function secaoPedidos() {
  return screen.queryByRole('region', { name: 'Pedidos do dia' })
}

function celulas(linha) {
  return [...linha.querySelectorAll('th, td')].map((celula) => normalizar(celula.textContent))
}

function linhasDosPedidos() {
  return within(secaoPedidos()).getAllByRole('listitem')
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe('Itens vendidos e Pedidos do dia no detalhe', () => {
  it('mostra a tabela Item, Quantidade e Valor com o Total de itens vindo do detalhe', async () => {
    await abrirCom({
      pedidos: PEDIDOS,
      itensVendidos: ITENS_VENDIDOS,
      itensVendidosTotal: { quantidade: 3, valor: '76.00' },
    })

    const linhas = within(secaoItens()).getAllByRole('row').map(celulas)
    expect(linhas).toEqual([
      ['Item', 'Quantidade', 'Valor'],
      ['Marmita grande', '2', 'R$ 56,00'],
      ['Marmita pequena', '1', 'R$ 20,00'],
      ['Total de itens', '3', 'R$ 76,00'],
    ])
  })

  it('não soma na tela: o total vem de itensVendidosTotal', async () => {
    await abrirCom({
      pedidos: PEDIDOS,
      itensVendidos: ITENS_VENDIDOS,
      itensVendidosTotal: { quantidade: 9, valor: '99.00' },
    })

    const rodape = within(secaoItens()).getAllByRole('row').at(-1)
    expect(celulas(rodape)).toEqual(['Total de itens', '9', 'R$ 99,00'])
  })

  it('lista os pedidos na ordem recebida, com o cliente, a linha de apoio, o total e Cancelado', async () => {
    await abrirCom({
      pedidos: PEDIDOS,
      itensVendidos: ITENS_VENDIDOS,
      itensVendidosTotal: { quantidade: 3, valor: '76.00' },
    })

    const linhas = linhasDosPedidos()
    expect(linhas).toHaveLength(3)
    const texto = (linha, seletor) => normalizar(linha.querySelector(seletor).textContent)
    expect(linhas.map((linha) => texto(linha, '.pedido-num'))).toEqual([
      'Pedido 3',
      'Pedido 2',
      'Pedido 1',
    ])
    expect(linhas.map((linha) => texto(linha, '.pedido-cliente'))).toEqual([
      'Carla',
      'Bruno',
      'Ana',
    ])
    expect(linhas.map((linha) => texto(linha, '.pedido-meta'))).toEqual([
      '12:40 · 1 item · PIX',
      '12:20 · 1 item · Dinheiro',
      '12:05 · 2 itens · PIX',
    ])
    expect(linhas.map((linha) => texto(linha, '.pedido-total'))).toEqual([
      'R$ 28,00',
      'R$ 20,00',
      'R$ 56,00',
    ])
    expect(within(linhas[0]).getByText('Cancelado')).toBeInTheDocument()
    expect(linhas[0]).toHaveClass('cancelado')
    expect(within(linhas[1]).queryByText('Cancelado')).toBeNull()
    expect(within(linhas[2]).queryByText('Cancelado')).toBeNull()
  })

  it('não oferece nenhum botão nas duas seções', async () => {
    await abrirCom({
      pedidos: PEDIDOS,
      itensVendidos: ITENS_VENDIDOS,
      itensVendidosTotal: { quantidade: 3, valor: '76.00' },
    })

    expect(within(secaoItens()).queryAllByRole('button')).toHaveLength(0)
    expect(within(secaoPedidos()).queryAllByRole('button')).toHaveLength(0)
  })

  it('mostra as seções antes das movimentações, nesta ordem', async () => {
    await abrirCom({
      pedidos: PEDIDOS,
      itensVendidos: ITENS_VENDIDOS,
      itensVendidosTotal: { quantidade: 3, valor: '76.00' },
    })

    const movimentacoes = screen.getByRole('region', { name: 'Movimentações do dia' })
    const segue = (a, b) => a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING
    expect(segue(document.querySelector('dl'), secaoItens())).toBeTruthy()
    expect(segue(secaoItens(), secaoPedidos())).toBeTruthy()
    expect(segue(secaoPedidos(), movimentacoes)).toBeTruthy()
  })

  it('com todos os pedidos cancelados mostra Ainda não há itens vendidos. e os pedidos', async () => {
    await abrirCom({
      pedidos: [{ ...PEDIDOS[2], cancelado: true }],
      itensVendidos: [],
      itensVendidosTotal: { quantidade: 0, valor: '0.00' },
    })

    expect(within(secaoItens()).getByText('Ainda não há itens vendidos.')).toBeInTheDocument()
    expect(within(secaoItens()).queryByRole('table')).toBeNull()
    const [linha] = linhasDosPedidos()
    expect(within(linha).getByText('Cancelado')).toBeInTheDocument()
  })

  it('sem pedidos as duas seções não aparecem', async () => {
    await abrirCom({
      pedidos: [],
      itensVendidos: [],
      itensVendidosTotal: { quantidade: 0, valor: '0.00' },
    })

    expect(secaoItens()).toBeNull()
    expect(secaoPedidos()).toBeNull()
    expect(screen.queryByText('Itens vendidos')).toBeNull()
    expect(screen.queryByText('Pedidos do dia')).toBeNull()
    expect(screen.queryByText('Ainda não há itens vendidos.')).toBeNull()
    expect(screen.getByRole('region', { name: 'Movimentações do dia' })).toBeInTheDocument()
  })
})
