import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ErroApi } from '../../src/services/api.js'
import { cancelar, listar } from '../../src/services/pedidoService.js'
import { cancelado, listaDoDia, pedidosDoGuia } from './apoioPedido.js'

function resposta(corpo, { ok = true, status = 200 } = {}) {
  return {
    ok,
    status,
    text: async () => (corpo === undefined ? '' : JSON.stringify(corpo)),
  }
}

const apiResponse = (mensagem) => ({ sucesso: false, mensagem, dados: null, erros: [mensagem] })

const DIA_ENCERRADO =
  'Este dia está encerrado e não aceita lançamentos. A tela foi atualizada para o dia em andamento.'

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn())
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('pedidoService.listar', () => {
  it('lê a rota dos pedidos do dia e devolve diaId, estado e itens', async () => {
    const lista = listaDoDia()
    fetch.mockResolvedValue(resposta(lista))

    const lida = await listar(17)

    expect(lida).toEqual(lista)
    const [endereco, opcoes] = fetch.mock.calls[0]
    expect(endereco).toBe('/api/v1/dias/17/pedidos')
    expect(opcoes.method).toBe('GET')
    expect(opcoes.credentials).toBe('include')
    expect(opcoes.body).toBeUndefined()
  })

  it('codifica o dia no caminho', async () => {
    fetch.mockResolvedValue(resposta(listaDoDia([])))
    await listar('1/7')
    expect(fetch.mock.calls[0][0]).toBe('/api/v1/dias/1%2F7/pedidos')
  })

  it.each([
    [404, 'Dia não encontrado.'],
    [500, 'Erro interno. Tente novamente em instantes.'],
  ])('rejeita o %i com o status e a mensagem', async (status, mensagem) => {
    fetch.mockResolvedValue(resposta(apiResponse(mensagem), { ok: false, status }))

    const falha = await listar(17).catch((erro) => erro)

    expect(falha).toBeInstanceOf(ErroApi)
    expect(falha.status).toBe(status)
    expect(falha.message).toBe(mensagem)
  })

  it('rejeita a falha de rede com o status zero', async () => {
    fetch.mockRejectedValue(new TypeError('Failed to fetch'))
    const falha = await listar(17).catch((erro) => erro)
    expect(falha).toBeInstanceOf(ErroApi)
    expect(falha.status).toBe(0)
  })
})

describe('pedidoService.cancelar', () => {
  it('envia o POST do cancelamento sem corpo e devolve o pedido cancelado', async () => {
    const pedido = cancelado(pedidosDoGuia()[1])
    fetch.mockResolvedValue(resposta(pedido))

    const devolvido = await cancelar(17, 313)

    expect(devolvido).toEqual(pedido)
    const [endereco, opcoes] = fetch.mock.calls[0]
    expect(endereco).toBe('/api/v1/dias/17/pedidos/313/cancelamento')
    expect(opcoes.method).toBe('POST')
    expect(opcoes.credentials).toBe('include')
    expect(opcoes.body).toBeUndefined()
    expect(opcoes.headers['Content-Type']).toBeUndefined()
  })

  it('codifica os identificadores no caminho', async () => {
    fetch.mockResolvedValue(resposta(cancelado(pedidosDoGuia()[0])))
    await cancelar('1 7', 'a/b')
    expect(fetch.mock.calls[0][0]).toBe('/api/v1/dias/1%207/pedidos/a%2Fb/cancelamento')
  })

  it.each([
    [404, 'Dia não encontrado.'],
    [404, 'Pedido não encontrado.'],
    [422, DIA_ENCERRADO],
    [422, 'Este pedido já foi cancelado.'],
    [500, 'Erro interno. Tente novamente em instantes.'],
  ])('rejeita o %i com o status e a mensagem %s', async (status, mensagem) => {
    fetch.mockResolvedValue(resposta(apiResponse(mensagem), { ok: false, status }))

    const falha = await cancelar(17, 313).catch((erro) => erro)

    expect(falha).toBeInstanceOf(ErroApi)
    expect(falha.status).toBe(status)
    expect(falha.message).toBe(mensagem)
  })

  it('rejeita a falha de rede com o status zero', async () => {
    fetch.mockRejectedValue(new TypeError('Failed to fetch'))

    const falha = await cancelar(17, 313).catch((erro) => erro)

    expect(falha).toBeInstanceOf(ErroApi)
    expect(falha.status).toBe(0)
    expect(falha.message).toBe(
      'Não foi possível falar com o servidor. Verifique a conexão e tente de novo.'
    )
  })
})
