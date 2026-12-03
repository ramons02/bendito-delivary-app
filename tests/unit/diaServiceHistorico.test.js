import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { listarEncerrados } from '../../src/services/diaService.js'

function resposta(corpo, { ok = true, status = 200 } = {}) {
  return {
    ok,
    status,
    text: async () => (corpo === undefined ? '' : JSON.stringify(corpo)),
  }
}

const CORPO = {
  hoje: '2026-12-01',
  historicoVazio: false,
  totais: {
    quantidadeDias: 0,
    totalEntradas: '0.00',
    totalDespesas: '0.00',
    totalSangrias: '0.00',
    resultado: '0.00',
  },
  itens: [],
}

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn())
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('diaService.listarEncerrados com filtro de período', () => {
  it('sem argumento chama a rota sem parâmetros e devolve o corpo', async () => {
    fetch.mockResolvedValue(resposta(CORPO))

    await expect(listarEncerrados()).resolves.toEqual(CORPO)
    expect(fetch).toHaveBeenCalledWith(
      '/api/v1/dias/encerrados',
      expect.objectContaining({ method: 'GET' })
    )
  })

  it('com o filtro vazio chama a rota sem parâmetros', async () => {
    fetch.mockResolvedValue(resposta(CORPO))

    await listarEncerrados({ dataInicial: '', dataFinal: '' })

    expect(fetch.mock.calls[0][0]).toBe('/api/v1/dias/encerrados')
  })

  it('leva as duas datas quando preenchidas', async () => {
    fetch.mockResolvedValue(resposta(CORPO))

    await listarEncerrados({ dataInicial: '2026-11-29', dataFinal: '2026-11-30' })

    expect(fetch.mock.calls[0][0]).toBe(
      '/api/v1/dias/encerrados?dataInicial=2026-11-29&dataFinal=2026-11-30'
    )
  })

  it('leva só a data inicial quando só ela está preenchida', async () => {
    fetch.mockResolvedValue(resposta(CORPO))

    await listarEncerrados({ dataInicial: '2026-11-29', dataFinal: '' })

    expect(fetch.mock.calls[0][0]).toBe('/api/v1/dias/encerrados?dataInicial=2026-11-29')
  })

  it('leva só a data final quando só ela está preenchida', async () => {
    fetch.mockResolvedValue(resposta(CORPO))

    await listarEncerrados({ dataFinal: '2026-11-28' })

    expect(fetch.mock.calls[0][0]).toBe('/api/v1/dias/encerrados?dataFinal=2026-11-28')
  })

  it.each([400, 500])('preserva o status %i da falha', async (status) => {
    fetch.mockResolvedValue(
      resposta(
        { message: '[dataInicial] Informe a data inicial no formato AAAA-MM-DD.' },
        { ok: false, status }
      )
    )

    await expect(listarEncerrados({ dataInicial: '2026-02-30' })).rejects.toMatchObject({
      name: 'ErroApi',
      status,
    })
  })

  it('preserva a falha de rede com status zero', async () => {
    fetch.mockRejectedValue(new TypeError('Failed to fetch'))

    await expect(listarEncerrados()).rejects.toMatchObject({ name: 'ErroApi', status: 0 })
  })
})
