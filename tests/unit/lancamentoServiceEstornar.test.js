import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ErroApi } from '../../src/services/api.js'
import { estornar } from '../../src/services/lancamentoService.js'
import { venda } from './apoioMovimentos.js'

function resposta(corpo, { ok = true, status = 200 } = {}) {
  return {
    ok,
    status,
    text: async () => (corpo === undefined ? '' : JSON.stringify(corpo)),
  }
}

const recusa = (status, mensagem) =>
  resposta({ sucesso: false, mensagem, dados: null, erros: [mensagem] }, { ok: false, status })

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn())
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('lancamentoService.estornar', () => {
  it('envia o estorno sem corpo e devolve o lançamento estornado', async () => {
    const estornada = venda({ estornado: true, estornadoEm: '2026-12-01T12:41:17-03:00' })
    fetch.mockResolvedValue(resposta(estornada))

    expect(await estornar(17, 4822)).toEqual(estornada)
    const [endereco, opcoes] = fetch.mock.calls[0]
    expect(endereco).toBe('/api/v1/dias/17/lancamentos/4822/estorno')
    expect(opcoes.method).toBe('POST')
    expect(opcoes.body).toBeUndefined()
  })

  it.each([
    [404, 'Dia não encontrado.'],
    [404, 'Movimentação não encontrada.'],
    [
      422,
      'Este dia está encerrado e não aceita lançamentos. A tela foi atualizada para o dia em andamento.',
    ],
    [422, 'Esta movimentação já foi estornada.'],
  ])('repassa o %i com a mensagem "%s"', async (status, mensagem) => {
    fetch.mockResolvedValue(recusa(status, mensagem))

    const falha = await estornar(17, 4822).catch((erro) => erro)

    expect(falha).toBeInstanceOf(ErroApi)
    expect(falha.status).toBe(status)
    expect(falha.message).toBe(mensagem)
  })

  it('repassa o 500 com o status', async () => {
    fetch.mockResolvedValue(resposta({ message: 'Erro interno.' }, { ok: false, status: 500 }))

    const falha = await estornar(17, 4822).catch((erro) => erro)

    expect(falha.status).toBe(500)
  })

  it('transforma a falha de rede em erro com status zero', async () => {
    fetch.mockRejectedValue(new TypeError('Failed to fetch'))

    const falha = await estornar(17, 4822).catch((erro) => erro)

    expect(falha).toBeInstanceOf(ErroApi)
    expect(falha.status).toBe(0)
  })
})
