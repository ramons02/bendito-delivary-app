import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ErroApi } from '../../src/services/api.js'
import { listar } from '../../src/services/lancamentoService.js'
import { listagemDoExemplo } from './apoioMovimentos.js'

function resposta(corpo, { ok = true, status = 200 } = {}) {
  return {
    ok,
    status,
    text: async () => (corpo === undefined ? '' : JSON.stringify(corpo)),
  }
}

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn())
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('lancamentoService.listar', () => {
  it('pede as movimentações do dia e devolve o dia, o estado e os itens', async () => {
    const exemplo = listagemDoExemplo()
    fetch.mockResolvedValue(resposta(exemplo))

    const lista = await listar(17)

    expect(lista).toEqual({ diaId: 17, estado: 'EM_ANDAMENTO', itens: exemplo.itens })
    const [endereco, opcoes] = fetch.mock.calls[0]
    expect(endereco).toBe('/api/v1/dias/17/lancamentos')
    expect(opcoes.method).toBe('GET')
    expect(opcoes.body).toBeUndefined()
  })

  it('devolve a lista vazia do dia sem lançamentos', async () => {
    fetch.mockResolvedValue(resposta({ diaId: 18, estado: 'ENCERRADO', itens: [] }))

    expect(await listar(18)).toEqual({ diaId: 18, estado: 'ENCERRADO', itens: [] })
  })

  it('repassa o 404 do dia não encontrado com o status e a mensagem', async () => {
    fetch.mockResolvedValue(
      resposta({ sucesso: false, mensagem: 'Dia não encontrado.' }, { ok: false, status: 404 })
    )

    const falha = await listar(99).catch((erro) => erro)

    expect(falha).toBeInstanceOf(ErroApi)
    expect(falha.status).toBe(404)
    expect(falha.message).toBe('Dia não encontrado.')
  })

  it('repassa o 500 com o status', async () => {
    fetch.mockResolvedValue(resposta({ message: 'Erro interno.' }, { ok: false, status: 500 }))

    const falha = await listar(17).catch((erro) => erro)

    expect(falha).toBeInstanceOf(ErroApi)
    expect(falha.status).toBe(500)
  })

  it('transforma a falha de rede em erro com status zero', async () => {
    fetch.mockRejectedValue(new TypeError('Failed to fetch'))

    const falha = await listar(17).catch((erro) => erro)

    expect(falha).toBeInstanceOf(ErroApi)
    expect(falha.status).toBe(0)
  })
})
