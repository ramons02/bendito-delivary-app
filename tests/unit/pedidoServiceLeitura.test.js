import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ErroApi } from '../../src/services/api.js'
import { buscarPedido } from '../../src/services/pedidoService.js'
import { pedidoDoCupom } from './apoioPedido.js'

function resposta(corpo, { ok = true, status = 200 } = {}) {
  return {
    ok,
    status,
    text: async () => (corpo === undefined ? '' : JSON.stringify(corpo)),
  }
}

const apiResponse = (mensagem) => ({ sucesso: false, mensagem, dados: null, erros: [mensagem] })

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn())
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('pedidoService.buscarPedido', () => {
  it('lê a rota do pedido no dia e devolve o pedido no 200', async () => {
    const pedido = pedidoDoCupom({ cancelado: true, canceladoEm: '2026-12-01T13:02:00-03:00' })
    fetch.mockResolvedValue(resposta(pedido))

    const lido = await buscarPedido(17, 312)

    expect(lido).toEqual(pedido)
    const [endereco, opcoes] = fetch.mock.calls[0]
    expect(endereco).toBe('/api/v1/dias/17/pedidos/312')
    expect(opcoes.method).toBe('GET')
    expect(opcoes.credentials).toBe('include')
    expect(opcoes.body).toBeUndefined()
  })

  it('codifica os identificadores no caminho', async () => {
    fetch.mockResolvedValue(resposta(pedidoDoCupom()))

    await buscarPedido('1 7', 'a/b')

    expect(fetch.mock.calls[0][0]).toBe('/api/v1/dias/1%207/pedidos/a%2Fb')
  })

  it.each([
    [404, 'Pedido não encontrado.'],
    [404, 'Dia não encontrado.'],
    [500, 'Erro interno. Tente novamente em instantes.'],
  ])('rejeita o %i com o status e a mensagem', async (status, mensagem) => {
    fetch.mockResolvedValue(resposta(apiResponse(mensagem), { ok: false, status }))

    const falha = await buscarPedido(17, 312).catch((erro) => erro)

    expect(falha).toBeInstanceOf(ErroApi)
    expect(falha.status).toBe(status)
    expect(falha.message).toBe(mensagem)
  })

  it('rejeita a falha de rede com o status zero', async () => {
    fetch.mockRejectedValue(new TypeError('Failed to fetch'))

    const falha = await buscarPedido(17, 312).catch((erro) => erro)

    expect(falha).toBeInstanceOf(ErroApi)
    expect(falha.status).toBe(0)
    expect(falha.message).toBe(
      'Não foi possível falar com o servidor. Verifique a conexão e tente de novo.'
    )
  })
})
