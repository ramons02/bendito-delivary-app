import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import PedidosPage from '../../src/pages/PedidosPage.jsx'
import { listar } from '../../src/services/cardapioService.js'
import { buscarDiaAtual } from '../../src/services/diaService.js'
import { registrarPedido } from '../../src/services/pedidoService.js'
import { montarCorpoPedido } from '../../src/utils/pedido.js'
import {
  CARDAPIO,
  botaoRegistrar,
  cardapioNaTela,
  dia,
  escolher,
  fecharJanelaDoPedido,
  nomesDoPedido,
  pedidoGravado,
  preencher,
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

const CANAIS = ['WhatsApp/Balcão', 'Telefone', 'iFood', 'App Próprio', 'Rappi/Outros']
const FORMAS = [
  'Dinheiro',
  'PIX',
  'Cartão de Crédito',
  'Cartão de Débito',
  'Voucher/VR',
  'Pago Online no App',
]

async function abrir() {
  render(<PedidosPage />)
  await cardapioNaTela()
}

const nomesDoGrupo = (rotulo) =>
  within(screen.getByRole('radiogroup', { name: rotulo }))
    .getAllByRole('radio')
    .map((opcao) => opcao.textContent)

beforeEach(() => {
  vi.clearAllMocks()
  obterItensVendidos.mockResolvedValue(relacaoVazia())
  listar.mockResolvedValue(CARDAPIO)
  buscarDiaAtual.mockResolvedValue(dia())
  registrarPedido.mockResolvedValue(pedidoGravado(1))
})

describe('FormPedido, campos do registro', () => {
  it('tem os rótulos, os limites de digitação e as opções da constituição', async () => {
    await abrir()

    expect(screen.getByLabelText('Nome do cliente')).toHaveAttribute('maxLength', '60')
    expect(screen.getByLabelText('Telefone com DDD (opcional)')).toHaveAttribute('type', 'tel')
    expect(screen.getByLabelText('Observação (opcional)')).toHaveAttribute('maxLength', '100')
    expect(nomesDoGrupo('Canal de venda')).toEqual(CANAIS)
    expect(nomesDoGrupo('Forma de pagamento')).toEqual(FORMAS)
    expect(screen.getByRole('button', { name: 'Limpar pedido' })).toBeInTheDocument()
  })

  it('mostra a calculadora só em dinheiro, com o total do pedido, e descarta o recebido ao trocar', async () => {
    const usuario = userEvent.setup()
    await abrir()
    await escolher(usuario, 'Marmita grande', 2)
    await escolher(usuario, 'Suco natural')

    expect(screen.queryByLabelText('Valor recebido do cliente')).toBeNull()
    await usuario.click(screen.getByRole('radio', { name: 'Dinheiro' }))
    const recebido = screen.getByLabelText('Valor recebido do cliente')
    expect(recebido).toHaveAttribute('inputMode', 'decimal')

    await usuario.type(recebido, '20')
    expect(textoDe(screen.getByText(/Faltam/))).toBe('Faltam R$ 44,00 para cobrir a venda.')
    await usuario.click(screen.getByRole('button', { name: 'R$ 100,00' }))
    expect(recebido).toHaveValue('100,00')
    expect(textoDe(screen.getByText('Troco a devolver').parentElement)).toContain('R$ 36,00')

    await usuario.click(screen.getByRole('radio', { name: 'PIX' }))
    expect(screen.queryByLabelText('Valor recebido do cliente')).toBeNull()
    await usuario.click(screen.getByRole('radio', { name: 'Dinheiro' }))
    expect(screen.getByLabelText('Valor recebido do cliente')).toHaveValue('')
  })
})

describe('FormPedido, registro com sucesso', () => {
  it('envia o pedido montado com o dia exibido', async () => {
    const usuario = userEvent.setup()
    await abrir()
    await escolher(usuario, 'Marmita grande', 2)
    await escolher(usuario, 'Suco natural')
    await usuario.type(screen.getByLabelText('Nome do cliente'), '  Paulo  ')
    await usuario.type(screen.getByLabelText('Telefone com DDD (opcional)'), '(91) 98888-7777')
    await usuario.type(screen.getByLabelText('Observação (opcional)'), ' sem pimenta ')
    await usuario.click(screen.getByRole('radio', { name: 'WhatsApp/Balcão' }))
    await usuario.click(screen.getByRole('radio', { name: 'Dinheiro' }))
    await usuario.click(screen.getByRole('button', { name: 'R$ 100,00' }))

    await usuario.click(botaoRegistrar())

    expect(registrarPedido).toHaveBeenCalledTimes(1)
    const [diaId, dados] = registrarPedido.mock.calls[0]
    expect(diaId).toBe(17)
    expect(montarCorpoPedido(dados)).toEqual({
      cliente: 'Paulo',
      telefone: '91988887777',
      observacao: 'sem pimenta',
      canal: 'WHATSAPP_BALCAO',
      formaPagamento: 'DINHEIRO',
      valorRecebido: '100.00',
      total: '64.00',
      itens: [
        { itemCardapioId: 3, quantidade: 2 },
        { itemCardapioId: 7, quantidade: 1 },
      ],
    })
  })

  it('limpa o formulário e a busca e abre a janela Pedido N, sem o aviso', async () => {
    registrarPedido.mockResolvedValue(pedidoGravado(4))
    const usuario = userEvent.setup()
    await abrir()
    await escolher(usuario, 'Marmita grande', 2)
    await usuario.type(screen.getByLabelText('Buscar item'), 'suco')
    await usuario.type(screen.getByLabelText('Telefone com DDD (opcional)'), '91988887777')
    await usuario.type(screen.getByLabelText('Observação (opcional)'), 'sem pimenta')
    await preencher(usuario)

    await usuario.click(botaoRegistrar())

    expect(await screen.findByRole('dialog', { name: 'Pedido 4' })).toBeInTheDocument()
    expect(screen.queryByText('Pedido 4 registrado.')).toBeNull()
    expect(nomesDoPedido()).toEqual([])
    expect(totalNaTela()).toBe('R$ 0,00')
    expect(screen.getByLabelText('Buscar item')).toHaveValue('')
    expect(screen.getByLabelText('Nome do cliente')).toHaveValue('')
    expect(screen.getByLabelText('Telefone com DDD (opcional)')).toHaveValue('')
    expect(screen.getByLabelText('Observação (opcional)')).toHaveValue('')
    expect(screen.getByRole('radio', { name: 'iFood' })).toHaveAttribute('aria-checked', 'false')
    expect(screen.getByRole('radio', { name: 'PIX' })).toHaveAttribute('aria-checked', 'false')
    expect(botaoRegistrar()).toBeEnabled()
  })

  it('depois de fechar a janela, o próximo item começa um pedido novo', async () => {
    const usuario = userEvent.setup()
    await abrir()
    await escolher(usuario, 'Marmita grande')
    await preencher(usuario)
    await usuario.click(botaoRegistrar())
    await fecharJanelaDoPedido(usuario, 1)

    await escolher(usuario, 'Suco natural')

    expect(nomesDoPedido()).toEqual(['Suco natural'])
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('depois de fechar a janela, enviar de novo valida o formulário vazio', async () => {
    const usuario = userEvent.setup()
    await abrir()
    await escolher(usuario, 'Marmita grande')
    await preencher(usuario)
    await usuario.click(botaoRegistrar())
    await fecharJanelaDoPedido(usuario, 1)

    await usuario.click(botaoRegistrar())

    expect(screen.getByText('Informe o nome do cliente.')).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(registrarPedido).toHaveBeenCalledTimes(1)
  })

  it('depois de fechar a janela, Limpar pedido não reabre nada', async () => {
    const usuario = userEvent.setup()
    await abrir()
    await escolher(usuario, 'Marmita grande')
    await preencher(usuario)
    await usuario.click(botaoRegistrar())
    await fecharJanelaDoPedido(usuario, 1)

    await usuario.click(screen.getByRole('button', { name: 'Limpar pedido' }))

    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.queryByRole('status')).toBeNull()
  })
})
