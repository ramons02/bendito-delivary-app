import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import PedidosPage from '../../src/pages/PedidosPage.jsx'
import { listar } from '../../src/services/cardapioService.js'
import { buscarDiaAtual } from '../../src/services/diaService.js'
import { registrarPedido } from '../../src/services/pedidoService.js'
import {
  CARDAPIO,
  MARMITA,
  MENSAGENS,
  PEQUENA,
  SUCO,
  botaoRegistrar,
  cardapioNaTela,
  dia,
  escolher,
  falhaDeRede,
  nomesDoPedido,
  pedidoGravado,
  preencher,
  recusaApi,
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

/** Monta um pedido válido com uma marmita grande, cliente Maria, iFood e PIX. */
async function montarValido(usuario, extra) {
  await escolher(usuario, 'Marmita grande')
  await preencher(usuario, extra)
}

/** Confere que o pedido montado e os campos continuam como estavam. */
function confereMantido(nomes = ['Marmita grande']) {
  expect(nomesDoPedido()).toEqual(nomes)
  expect(screen.getByLabelText('Nome do cliente')).toHaveValue('Maria')
  expect(screen.getByRole('radio', { name: 'iFood' })).toHaveAttribute('aria-checked', 'true')
}

/** A mensagem de recusa geral fica acima de Registrar pedido. */
function avisoGeral() {
  const alerta = screen
    .getAllByRole('alert')
    .find((elemento) => elemento.classList.contains('aviso-erro'))
  expect(alerta.compareDocumentPosition(botaoRegistrar())).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
  return alerta
}

beforeEach(() => {
  vi.clearAllMocks()
  obterItensVendidos.mockResolvedValue(relacaoVazia())
  listar.mockResolvedValue(CARDAPIO)
  buscarDiaAtual.mockResolvedValue(dia())
})

describe('FormPedido, recusas na tela', () => {
  it('formulário vazio mostra as quatro mensagens de uma vez sem chamar a API', async () => {
    const usuario = userEvent.setup()
    await abrir()

    await usuario.click(botaoRegistrar())

    expect(screen.getByText('Informe o nome do cliente.')).toBeInTheDocument()
    expect(screen.getByText('Adicione ao menos um item ao pedido.')).toBeInTheDocument()
    expect(screen.getByText('Escolha o canal de venda.')).toBeInTheDocument()
    expect(screen.getByText('Escolha a forma de pagamento.')).toBeInTheDocument()
    expect(registrarPedido).not.toHaveBeenCalled()
  })

  it('recusa o telefone incompleto mantendo o que foi digitado', async () => {
    const usuario = userEvent.setup()
    await abrir()
    await montarValido(usuario)
    await usuario.type(screen.getByLabelText('Telefone com DDD (opcional)'), '(91) 9888-77')

    await usuario.click(botaoRegistrar())

    expect(screen.getByText('Informe o telefone com DDD, 10 ou 11 números.')).toBeInTheDocument()
    expect(screen.getByLabelText('Telefone com DDD (opcional)')).toHaveValue('(91) 9888-77')
    expect(registrarPedido).not.toHaveBeenCalled()
    confereMantido()
  })

  it('em dinheiro recusa sem recebido e com recebido menor que o total', async () => {
    const usuario = userEvent.setup()
    await abrir()
    await montarValido(usuario, { forma: 'Dinheiro' })

    await usuario.click(botaoRegistrar())
    expect(screen.getByText('Informe quanto o cliente entregou, em reais.')).toBeInTheDocument()

    await usuario.type(screen.getByLabelText('Valor recebido do cliente'), '20')
    await usuario.click(botaoRegistrar())
    expect(screen.getByText('O valor recebido é menor que o total do pedido.')).toBeInTheDocument()
    expect(registrarPedido).not.toHaveBeenCalled()
    expect(screen.getByLabelText('Valor recebido do cliente')).toHaveValue('20')
  })
})

describe('FormPedido, recusas do servidor', () => {
  it.each([
    ['cliente', 'O nome do cliente deve ter no máximo 60 caracteres.', 'Nome do cliente'],
    ['telefone', 'Informe o telefone com DDD, 10 ou 11 números.', 'Telefone com DDD (opcional)'],
    ['observacao', 'A observação deve ter no máximo 100 caracteres.', 'Observação (opcional)'],
  ])(
    '400 de %s mostra a mensagem sem o prefixo junto do campo',
    async (campo, mensagem, rotulo) => {
      registrarPedido.mockRejectedValue(recusaDeCampo(campo, mensagem))
      const usuario = userEvent.setup()
      await abrir()
      await montarValido(usuario)

      await usuario.click(botaoRegistrar())

      const entrada = screen.getByLabelText(rotulo)
      expect(await within(entrada.closest('.campo')).findByText(mensagem)).toBeInTheDocument()
      expect(screen.queryByText(`[${campo}] ${mensagem}`)).toBeNull()
      confereMantido()
    }
  )

  it.each([
    ['canal', 'Canal de venda inválido.', 'Canal de venda'],
    ['formaPagamento', 'Forma de pagamento inválida.', 'Forma de pagamento'],
  ])('400 de %s aparece junto do grupo', async (campo, mensagem, rotulo) => {
    registrarPedido.mockRejectedValue(recusaDeCampo(campo, mensagem))
    const usuario = userEvent.setup()
    await abrir()
    await montarValido(usuario)

    await usuario.click(botaoRegistrar())

    const grupo = screen.getByRole('radiogroup', { name: rotulo })
    expect(await within(grupo.closest('.campo')).findByText(mensagem)).toBeInTheDocument()
    confereMantido()
  })

  it('400 de valorRecebido aparece junto do valor recebido', async () => {
    registrarPedido.mockRejectedValue(
      recusaDeCampo('valorRecebido', 'O valor recebido é menor que o total do pedido.')
    )
    const usuario = userEvent.setup()
    await abrir()
    await montarValido(usuario, { forma: 'Dinheiro', recebido: '28' })

    await usuario.click(botaoRegistrar())

    const entrada = screen.getByLabelText('Valor recebido do cliente')
    expect(
      await within(entrada.closest('.campo')).findByText(
        'O valor recebido é menor que o total do pedido.'
      )
    ).toBeInTheDocument()
    expect(entrada).toHaveValue('28')
  })

  it('400 de total aparece junto do total', async () => {
    registrarPedido.mockRejectedValue(recusaDeCampo('total', 'Informe o total do pedido.'))
    const usuario = userEvent.setup()
    await abrir()
    await montarValido(usuario)

    await usuario.click(botaoRegistrar())

    const total = document.querySelector('.total-pedido').parentElement
    expect(await within(total).findByText('Informe o total do pedido.')).toBeInTheDocument()
    confereMantido()
  })

  it('400 de item indisponível recarrega o cardápio e tira a linha', async () => {
    registrarPedido.mockRejectedValue(recusaDeCampo('itens', MENSAGENS.ITEM_INDISPONIVEL))
    const usuario = userEvent.setup()
    await abrir()
    await escolher(usuario, 'Suco natural')
    await montarValido(usuario)
    listar.mockResolvedValue([MARMITA, PEQUENA])

    await usuario.click(botaoRegistrar())

    expect(await screen.findByText(MENSAGENS.ITEM_INDISPONIVEL)).toBeInTheDocument()
    expect(listar).toHaveBeenCalledTimes(2)
    expect(buscarDiaAtual).toHaveBeenCalledTimes(1)
    await vi.waitFor(() => expect(nomesDoPedido()).toEqual(['Marmita grande']))
    expect(screen.queryByRole('button', { name: /^Suco natural/ })).toBeNull()
    expect(totalNaTela()).toBe('R$ 28,00')
    confereMantido()
  })

  it('422 de preço alterado avisa, recarrega o cardápio e atualiza os preços e o total', async () => {
    registrarPedido.mockRejectedValueOnce(recusaApi(422, MENSAGENS.PRECO_ALTERADO))
    registrarPedido.mockResolvedValueOnce(pedidoGravado(1))
    const usuario = userEvent.setup()
    await abrir()
    await escolher(usuario, 'Marmita pequena')
    await montarValido(usuario)
    listar.mockResolvedValue([MARMITA, { ...PEQUENA, preco: '22.00' }, SUCO])

    await usuario.click(botaoRegistrar())

    expect(await screen.findByText(MENSAGENS.PRECO_ALTERADO)).toBeInTheDocument()
    avisoGeral()
    await vi.waitFor(() => expect(totalNaTela()).toBe('R$ 50,00'))
    expect(screen.getByText('R$ 22,00 cada')).toBeInTheDocument()
    confereMantido(['Marmita pequena', 'Marmita grande'])

    await usuario.click(botaoRegistrar())
    expect(await screen.findByRole('dialog', { name: 'Pedido 1' })).toBeInTheDocument()
    expect(registrarPedido.mock.calls[1][1].linhas[0].preco).toBe('22.00')
  })

  it.each([
    [422, MENSAGENS.DIA_ENCERRADO],
    [404, MENSAGENS.DIA_NAO_ENCONTRADO],
  ])(
    '%i do dia avisa, pede o dia atual e o próximo envio usa o dia novo',
    async (status, texto) => {
      registrarPedido.mockRejectedValueOnce(recusaApi(status, texto))
      registrarPedido.mockResolvedValueOnce(pedidoGravado(1))
      const usuario = userEvent.setup()
      await abrir()
      await montarValido(usuario)
      buscarDiaAtual.mockResolvedValue(dia(18))

      await usuario.click(botaoRegistrar())

      expect(await screen.findByText(texto)).toBeInTheDocument()
      avisoGeral()
      await vi.waitFor(() => expect(buscarDiaAtual).toHaveBeenCalledTimes(2))
      confereMantido()

      await vi.waitFor(() => expect(botaoRegistrar()).toBeEnabled())
      await usuario.click(botaoRegistrar())
      expect(await screen.findByRole('dialog', { name: 'Pedido 1' })).toBeInTheDocument()
      expect(registrarPedido.mock.calls[0][0]).toBe(17)
      expect(registrarPedido.mock.calls[1][0]).toBe(18)
    }
  )

  it.each([
    ['500', () => recusaApi(500, 'Erro interno. Tente novamente em instantes.')],
    ['falha de rede', falhaDeRede],
  ])('%s mostra a falha de envio e mantém tudo', async (_nome, criarErro) => {
    registrarPedido.mockRejectedValue(criarErro())
    const usuario = userEvent.setup()
    await abrir()
    await montarValido(usuario)

    await usuario.click(botaoRegistrar())

    expect(await screen.findByText(MENSAGENS.FALHA_ENVIO)).toBeInTheDocument()
    avisoGeral()
    confereMantido()
    expect(botaoRegistrar()).toBeEnabled()
  })

  it('não move o foco ao mostrar as mensagens', async () => {
    registrarPedido.mockRejectedValue(falhaDeRede())
    const usuario = userEvent.setup()
    await abrir()
    await montarValido(usuario)
    const botao = botaoRegistrar()

    await usuario.click(botao)
    await screen.findByText(MENSAGENS.FALHA_ENVIO)

    expect(document.activeElement).toBe(botao)
  })
})
