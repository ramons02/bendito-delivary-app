import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import CardapioPedido from '../../src/components/CardapioPedido.jsx'
import PedidosPage from '../../src/pages/PedidosPage.jsx'
import { listar } from '../../src/services/cardapioService.js'
import { buscarDiaAtual } from '../../src/services/diaService.js'
import {
  CARDAPIO,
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

function ComBusca() {
  const [busca, setBusca] = useState('')
  return <CardapioPedido itens={CARDAPIO} busca={busca} onBusca={setBusca} />
}

const nomesDaLista = () =>
  within(screen.getByRole('list', { name: 'Itens do cardápio' }))
    .getAllByRole('button')
    .map((botao) => botao.querySelector('.botao-item-nome').textContent)

beforeEach(() => {
  vi.clearAllMocks()
  obterItensVendidos.mockResolvedValue(relacaoVazia())
  listar.mockResolvedValue(CARDAPIO)
  buscarDiaAtual.mockResolvedValue(dia())
})

describe('CardapioPedido, busca', () => {
  it('tem o rótulo Buscar item e o texto de exemplo', () => {
    render(<ComBusca />)

    const busca = screen.getByLabelText('Buscar item')
    expect(busca).toHaveAttribute('placeholder', 'Digite parte do nome')
    expect(busca).toHaveValue('')
  })

  it('filtra sem diferenciar acentos nem maiúsculas, ignorando as pontas', async () => {
    const usuario = userEvent.setup()
    render(<ComBusca />)
    const busca = screen.getByLabelText('Buscar item')

    await usuario.type(busca, 'REFRIGER')
    expect(nomesDaLista()).toEqual(['Refrigerante lata'])

    await usuario.clear(busca)
    await usuario.type(busca, 'feijao')
    expect(nomesDaLista()).toEqual(['Feijão tropeiro'])

    await usuario.clear(busca)
    await usuario.type(busca, '  suco  ')
    expect(nomesDaLista()).toEqual(['Suco natural'])
  })

  it('mostra a mensagem quando nenhum item combina', async () => {
    const usuario = userEvent.setup()
    render(<ComBusca />)

    await usuario.type(screen.getByLabelText('Buscar item'), 'zzz')

    expect(screen.getByText('Nenhum item combina com a busca.')).toBeInTheDocument()
    expect(screen.queryByRole('list')).toBeNull()
    expect(screen.queryByText(/Não há itens ativos/)).toBeNull()
  })

  it('não muda o pedido montado', async () => {
    const usuario = userEvent.setup()
    render(<PedidosPage />)
    await cardapioNaTela()

    await escolher(usuario, 'Marmita grande')
    await usuario.type(screen.getByLabelText('Buscar item'), 'suco')

    expect(nomesDaLista()).toEqual(['Suco natural'])
    expect(nomesDoPedido()).toEqual(['Marmita grande'])

    await escolher(usuario, 'Suco natural')
    expect(nomesDoPedido()).toEqual(['Marmita grande', 'Suco natural'])
    expect(screen.getByLabelText('Buscar item')).toHaveValue('suco')
  })
})
