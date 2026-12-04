import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ErroApi } from '../../src/services/api.js'
import { registrarPedido } from '../../src/services/pedidoService.js'

function resposta(corpo, { ok = true, status = 200 } = {}) {
  return {
    ok,
    status,
    text: async () => (corpo === undefined ? '' : JSON.stringify(corpo)),
  }
}

const DADOS = {
  cliente: ' Maria ',
  telefone: '(91) 98888-7777',
  observacao: 'sem pimenta',
  canal: 'WHATSAPP_BALCAO',
  formaPagamento: 'DINHEIRO',
  valorRecebido: '100,00',
  linhas: [
    { itemCardapioId: 3, nome: 'Marmita grande', preco: '28.00', quantidade: 2 },
    { itemCardapioId: 7, nome: 'Suco natural', preco: '8.00', quantidade: 1 },
  ],
}

const PEDIDO = {
  id: 312,
  diaId: 17,
  numero: 4,
  registradoEm: '2026-12-01T12:35:09-03:00',
  cliente: 'Maria',
  telefone: '91988887777',
  observacao: 'sem pimenta',
  canal: 'WHATSAPP_BALCAO',
  formaPagamento: 'DINHEIRO',
  total: '64.00',
  valorRecebido: '100.00',
  troco: '36.00',
  lancamentoId: 4821,
  itens: [],
}

const apiResponse = (mensagem) => ({ sucesso: false, mensagem, dados: null, erros: [mensagem] })

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn())
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('pedidoService.registrarPedido', () => {
  it('envia o corpo montado para a rota do dia e devolve o pedido gravado no 201', async () => {
    fetch.mockResolvedValue(resposta(PEDIDO, { status: 201 }))

    const pedido = await registrarPedido(17, DADOS)

    expect(pedido).toEqual(PEDIDO)
    const [endereco, opcoes] = fetch.mock.calls[0]
    expect(endereco).toBe('/api/v1/dias/17/pedidos')
    expect(opcoes.method).toBe('POST')
    expect(opcoes.credentials).toBe('include')
    expect(JSON.parse(opcoes.body)).toEqual({
      cliente: 'Maria',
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

  it('rejeita o 400 com o campo e a mensagem sem o prefixo', async () => {
    fetch.mockResolvedValue(
      resposta(
        { message: '[cliente] Informe o nome do cliente.', status: 400 },
        { ok: false, status: 400 }
      )
    )

    const falha = await registrarPedido(17, DADOS).catch((erro) => erro)

    expect(falha).toBeInstanceOf(ErroApi)
    expect(falha.status).toBe(400)
    expect(falha.campo).toBe('cliente')
    expect(falha.mensagemCampo).toBe('Informe o nome do cliente.')
  })

  it('rejeita o 404 com a mensagem do dia não encontrado', async () => {
    fetch.mockResolvedValue(
      resposta(apiResponse('Dia não encontrado.'), { ok: false, status: 404 })
    )

    const falha = await registrarPedido(99, DADOS).catch((erro) => erro)

    expect(falha.status).toBe(404)
    expect(falha.message).toBe('Dia não encontrado.')
  })

  it('rejeita o 422 com a mensagem do preço alterado ou do dia encerrado', async () => {
    const PRECO = 'O preço de algum item mudou. Confira o total e registre de novo.'
    fetch.mockResolvedValue(resposta(apiResponse(PRECO), { ok: false, status: 422 }))

    const falha = await registrarPedido(17, DADOS).catch((erro) => erro)

    expect(falha.status).toBe(422)
    expect(falha.message).toBe(PRECO)
    expect(falha.campo).toBeNull()
  })

  it('rejeita o 500 com o status', async () => {
    fetch.mockResolvedValue(
      resposta(apiResponse('Erro interno. Tente novamente em instantes.'), {
        ok: false,
        status: 500,
      })
    )

    const falha = await registrarPedido(17, DADOS).catch((erro) => erro)

    expect(falha).toBeInstanceOf(ErroApi)
    expect(falha.status).toBe(500)
  })

  it('rejeita a falha de rede com status zero', async () => {
    fetch.mockRejectedValue(new TypeError('Failed to fetch'))

    const falha = await registrarPedido(17, DADOS).catch((erro) => erro)

    expect(falha).toBeInstanceOf(ErroApi)
    expect(falha.status).toBe(0)
  })
})
