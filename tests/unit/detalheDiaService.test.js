import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ErroApi } from '../../src/services/api.js'
import { obterDetalhe } from '../../src/services/detalheDiaService.js'
import { detalheDoExemplo } from './apoioDetalhe.js'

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

describe('obterDetalhe', () => {
  // Desde a HU-013 todo pedido do caixa leva o cookie da sessão.
  it('envia o pedido com o cookie da sessão', async () => {
    fetch.mockResolvedValue(resposta(detalheDoExemplo()))

    await obterDetalhe(17)

    expect(fetch.mock.calls[0][1].credentials).toBe('include')
  })

  it('pede o detalhe do dia informado e devolve o corpo como veio', async () => {
    const exemplo = detalheDoExemplo()
    fetch.mockResolvedValue(resposta(exemplo))

    const detalhe = await obterDetalhe(17)

    expect(detalhe).toEqual(exemplo)
    const [endereco, opcoes] = fetch.mock.calls[0]
    expect(endereco).toBe('/api/v1/dias/17/detalhe')
    expect(opcoes.method).toBe('GET')
    expect(opcoes.body).toBeUndefined()
  })

  it('codifica o identificador no caminho', async () => {
    fetch.mockResolvedValue(resposta(detalheDoExemplo()))

    await obterDetalhe('1/2')

    expect(fetch.mock.calls[0][0]).toBe('/api/v1/dias/1%2F2/detalhe')
  })

  it('repassa o 404 do dia não encontrado com o status e a mensagem', async () => {
    fetch.mockResolvedValue(
      resposta(
        {
          sucesso: false,
          mensagem: 'Dia não encontrado.',
          dados: null,
          erros: ['Dia não encontrado.'],
        },
        { ok: false, status: 404 }
      )
    )

    const falha = await obterDetalhe(99).catch((erro) => erro)

    expect(falha).toBeInstanceOf(ErroApi)
    expect(falha.status).toBe(404)
    expect(falha.message).toBe('Dia não encontrado.')
  })

  it('repassa o 422 do dia em andamento com o status e a mensagem', async () => {
    fetch.mockResolvedValue(
      resposta(
        {
          sucesso: false,
          mensagem: 'Este dia ainda não foi encerrado.',
          dados: null,
          erros: ['Este dia ainda não foi encerrado.'],
        },
        { ok: false, status: 422 }
      )
    )

    const falha = await obterDetalhe(18).catch((erro) => erro)

    expect(falha).toBeInstanceOf(ErroApi)
    expect(falha.status).toBe(422)
    expect(falha.message).toBe('Este dia ainda não foi encerrado.')
  })

  it('repassa o 500 com o status preservado', async () => {
    fetch.mockResolvedValue(
      resposta({ message: 'Erro interno.', status: 500 }, { ok: false, status: 500 })
    )

    const falha = await obterDetalhe(17).catch((erro) => erro)

    expect(falha).toBeInstanceOf(ErroApi)
    expect(falha.status).toBe(500)
    expect(falha.message).toBe('Erro interno.')
  })

  it('transforma a falha de rede em erro com status zero', async () => {
    fetch.mockRejectedValue(new TypeError('Failed to fetch'))

    const falha = await obterDetalhe(17).catch((erro) => erro)

    expect(falha).toBeInstanceOf(ErroApi)
    expect(falha.status).toBe(0)
  })
})
