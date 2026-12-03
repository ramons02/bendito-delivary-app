import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { conferirCaixa, encerrarDia } from '../../src/services/diaService.js'

function resposta(corpo, { ok = true, status = 200 } = {}) {
  return { ok, status, text: async () => (corpo === undefined ? '' : JSON.stringify(corpo)) }
}

function corpoEnviado() {
  return JSON.parse(fetch.mock.calls[0][1].body)
}

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn())
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('diaService, fechamento do caixa', () => {
  it('confere com o diaId como texto e os valores convertidos da vírgula', async () => {
    fetch.mockResolvedValue(resposta({ diaId: 17, valorEsperado: '75.00' }))

    const conferencia = await conferirCaixa(17, { valorContado: '80,00', trocoInicial: '1.234,50' })

    expect(conferencia.valorEsperado).toBe('75.00')
    expect(fetch.mock.calls[0][0]).toBe('/api/v1/dias/atual/conferir')
    expect(fetch.mock.calls[0][1].method).toBe('POST')
    expect(corpoEnviado()).toEqual({ diaId: '17', valorContado: '80.00', trocoInicial: '1234.50' })
  })

  it('não envia o troco em branco nem o esperado na conferência', async () => {
    fetch.mockResolvedValue(resposta({}))
    await conferirCaixa(17, { valorContado: '80', trocoInicial: '   ' })
    expect(corpoEnviado()).toEqual({ diaId: '17', valorContado: '80' })
  })

  it('encerra com o esperado da conferência', async () => {
    fetch.mockResolvedValue(resposta({ diaEncerrado: { id: 17 }, diaEmAndamento: { id: 18 } }))

    const resultado = await encerrarDia(17, {
      valorContado: '80.00',
      trocoInicial: '20.00',
      valorEsperado: '75.00',
    })

    expect(resultado.diaEmAndamento.id).toBe(18)
    expect(fetch.mock.calls[0][0]).toBe('/api/v1/dias/atual/encerrar')
    expect(corpoEnviado()).toEqual({
      diaId: '17',
      valorContado: '80.00',
      trocoInicial: '20.00',
      valorEsperado: '75.00',
    })
  })

  it.each([
    [
      400,
      { message: '[valorContado] Informe o valor contado na gaveta.' },
      'Informe o valor contado na gaveta.',
    ],
    [404, { mensagem: 'Dia não encontrado.' }, 'Dia não encontrado.'],
    [
      422,
      { mensagem: 'Os lançamentos do dia mudaram depois da conferência. Confira o caixa de novo.' },
      'Os lançamentos do dia mudaram depois da conferência. Confira o caixa de novo.',
    ],
    [
      500,
      { mensagem: 'Erro interno. Tente novamente em instantes.' },
      'Erro interno. Tente novamente em instantes.',
    ],
  ])('repassa o status %i e a mensagem da falha', async (status, corpo, mensagem) => {
    fetch.mockResolvedValue(resposta(corpo, { ok: false, status }))
    const falha = await conferirCaixa(17, { valorContado: '1' }).catch((e) => e)
    expect(falha.status).toBe(status)
    expect(falha.mensagemCampo).toBe(mensagem)
  })

  it('repassa a falha de rede com status zero', async () => {
    fetch.mockRejectedValue(new TypeError('Failed to fetch'))
    const falha = await encerrarDia(17, { valorContado: '1', valorEsperado: '1' }).catch((e) => e)
    expect(falha.status).toBe(0)
  })
})
