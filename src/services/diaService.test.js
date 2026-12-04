import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { buscarDiaAtual, encerrarDia, listarEncerrados } from './diaService.js'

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

describe('diaService', () => {
  // Desde a HU-013 todo pedido do caixa leva o cookie da sessão.
  it('envia o pedido com o cookie da sessão', async () => {
    fetch.mockResolvedValue(resposta({ id: 17 }))

    await buscarDiaAtual()

    expect(fetch.mock.calls[0][1].credentials).toBe('include')
  })

  it('lê o dia em andamento', async () => {
    fetch.mockResolvedValue(resposta({ id: 17, estado: 'EM_ANDAMENTO' }))

    await expect(buscarDiaAtual()).resolves.toEqual({ id: 17, estado: 'EM_ANDAMENTO' })
    expect(fetch).toHaveBeenCalledWith(
      '/api/v1/dias/atual',
      expect.objectContaining({ method: 'GET' })
    )
  })

  it('devolve a mensagem da API quando a leitura falha', async () => {
    fetch.mockResolvedValue(
      resposta({ mensagem: 'Dia não encontrado.' }, { ok: false, status: 404 })
    )

    await expect(buscarDiaAtual()).rejects.toMatchObject({
      name: 'ErroApi',
      status: 404,
      message: 'Dia não encontrado.',
    })
  })

  it('encerra o dia exibido enviando o identificador como texto', async () => {
    fetch.mockResolvedValue(resposta({ diaEncerrado: { id: 17 }, diaEmAndamento: { id: 18 } }))

    // Desde a HU-008 o encerramento leva os valores da conferência.
    const resultado = await encerrarDia(17, { valorContado: '10.00', valorEsperado: '10.00' })

    expect(resultado.diaEmAndamento.id).toBe(18)
    const [caminho, opcoes] = fetch.mock.calls[0]
    expect(caminho).toBe('/api/v1/dias/atual/encerrar')
    expect(opcoes.method).toBe('POST')
    expect(JSON.parse(opcoes.body)).toEqual({
      diaId: '17',
      valorContado: '10.00',
      valorEsperado: '10.00',
    })
  })

  it('lista os dias encerrados', async () => {
    fetch.mockResolvedValue(resposta({ itens: [{ id: 16 }] }))

    await expect(listarEncerrados()).resolves.toEqual({ itens: [{ id: 16 }] })
    expect(fetch).toHaveBeenCalledWith(
      '/api/v1/dias/encerrados',
      expect.objectContaining({ method: 'GET' })
    )
  })
})
