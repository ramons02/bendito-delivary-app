import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ErroApi } from '../../src/services/api.js'
import { obterResumo } from '../../src/services/resumoDiaService.js'
import { resumoDoExemplo } from './apoioResumo.js'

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

describe('obterResumo', () => {
  // Desde a HU-013 todo pedido do caixa leva o cookie da sessão.
  it('envia o pedido com o cookie da sessão', async () => {
    fetch.mockResolvedValue(resposta(resumoDoExemplo()))

    await obterResumo(17)

    expect(fetch.mock.calls[0][1].credentials).toBe('include')
  })

  it('pede o resumo do dia informado e devolve o corpo como veio', async () => {
    const exemplo = resumoDoExemplo()
    fetch.mockResolvedValue(resposta(exemplo))

    const resumo = await obterResumo(17)

    expect(resumo).toEqual(exemplo)
    const [endereco, opcoes] = fetch.mock.calls[0]
    expect(endereco).toBe('/api/v1/dias/17/resumo')
    expect(opcoes.method).toBe('GET')
    expect(opcoes.body).toBeUndefined()
  })

  it('repassa o 404 do dia não encontrado com o status e a mensagem', async () => {
    fetch.mockResolvedValue(
      resposta({ sucesso: false, mensagem: 'Dia não encontrado.' }, { ok: false, status: 404 })
    )

    const falha = await obterResumo(99).catch((erro) => erro)

    expect(falha).toBeInstanceOf(ErroApi)
    expect(falha.status).toBe(404)
    expect(falha.message).toBe('Dia não encontrado.')
  })

  it('repassa o 500 com o status preservado', async () => {
    fetch.mockResolvedValue(
      resposta({ message: 'Erro interno.', status: 500 }, { ok: false, status: 500 })
    )

    const falha = await obterResumo(17).catch((erro) => erro)

    expect(falha).toBeInstanceOf(ErroApi)
    expect(falha.status).toBe(500)
  })

  it('transforma a falha de rede em erro com status zero', async () => {
    fetch.mockRejectedValue(new TypeError('Failed to fetch'))

    const falha = await obterResumo(17).catch((erro) => erro)

    expect(falha).toBeInstanceOf(ErroApi)
    expect(falha.status).toBe(0)
  })
})
