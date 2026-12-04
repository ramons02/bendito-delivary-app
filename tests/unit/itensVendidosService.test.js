import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ErroApi } from '../../src/services/api.js'
import { obter } from '../../src/services/itensVendidosService.js'

function resposta(corpo, { ok = true, status = 200 } = {}) {
  return {
    ok,
    status,
    text: async () => (corpo === undefined ? '' : JSON.stringify(corpo)),
  }
}

const RELACAO = {
  diaId: 17,
  itens: [
    { nome: 'Marmita grande', quantidade: 3, valor: '84.00' },
    { nome: 'Suco natural', quantidade: 1, valor: '8.00' },
  ],
  total: { quantidade: 4, valor: '92.00' },
}

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn())
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('itensVendidosService.obter', () => {
  it('pede a relação do dia pela rota, com o cookie da sessão e sem corpo', async () => {
    fetch.mockResolvedValue(resposta(RELACAO))

    await obter(17)

    const [endereco, opcoes] = fetch.mock.calls[0]
    expect(endereco).toBe('/api/v1/dias/17/itens-vendidos')
    expect(opcoes.method).toBe('GET')
    expect(opcoes.body).toBeUndefined()
    expect(opcoes.credentials).toBe('include')
  })

  it('devolve a relação como veio no 200', async () => {
    fetch.mockResolvedValue(resposta(RELACAO))

    expect(await obter(17)).toEqual(RELACAO)
  })

  it('codifica o identificador no caminho', async () => {
    fetch.mockResolvedValue(resposta(RELACAO))

    await obter('1/2')

    expect(fetch.mock.calls[0][0]).toBe('/api/v1/dias/1%2F2/itens-vendidos')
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

    const falha = await obter(99).catch((erro) => erro)

    expect(falha).toBeInstanceOf(ErroApi)
    expect(falha.status).toBe(404)
    expect(falha.message).toBe('Dia não encontrado.')
  })

  it('repassa o 500 com o status e a mensagem', async () => {
    fetch.mockResolvedValue(
      resposta({ message: 'Erro interno.', status: 500 }, { ok: false, status: 500 })
    )

    const falha = await obter(17).catch((erro) => erro)

    expect(falha).toBeInstanceOf(ErroApi)
    expect(falha.status).toBe(500)
    expect(falha.message).toBe('Erro interno.')
  })

  it('transforma a falha de rede em erro com status zero e mensagem', async () => {
    fetch.mockRejectedValue(new TypeError('Failed to fetch'))

    const falha = await obter(17).catch((erro) => erro)

    expect(falha).toBeInstanceOf(ErroApi)
    expect(falha.status).toBe(0)
    expect(falha.message).toMatch(/^Não foi possível falar com o servidor/)
  })
})
