import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { registrarAvisoSessaoPerdida, requisicao } from '../../src/services/http.js'

function resposta(status) {
  return { ok: status >= 200 && status < 300, status, text: async () => '' }
}

let desligar

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn())
})

afterEach(() => {
  desligar?.()
  desligar = undefined
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe('requisicao', () => {
  it('envia credentials include e o endereço base em todo pedido', async () => {
    vi.stubEnv('VITE_API_URL', 'https://api.exemplo.test/')
    fetch.mockResolvedValue(resposta(200))

    await requisicao('/api/v1/dias/atual')
    await requisicao('/api/v1/sessao', { metodo: 'POST', corpo: { usuario: 'admin' } })

    const [[endereco1, opcoes1], [endereco2, opcoes2]] = fetch.mock.calls
    expect(endereco1).toBe('https://api.exemplo.test/api/v1/dias/atual')
    expect(opcoes1).toMatchObject({ method: 'GET', credentials: 'include' })
    expect(opcoes1.body).toBeUndefined()
    expect(endereco2).toBe('https://api.exemplo.test/api/v1/sessao')
    expect(opcoes2).toMatchObject({ method: 'POST', credentials: 'include' })
    expect(opcoes2.headers['Content-Type']).toBe('application/json')
    expect(JSON.parse(opcoes2.body)).toEqual({ usuario: 'admin' })
  })

  it('usa caminho relativo sem endereço base', async () => {
    vi.stubEnv('VITE_API_URL', '')
    fetch.mockResolvedValue(resposta(200))

    await requisicao('/api/v1/dias/atual')

    expect(fetch.mock.calls[0][0]).toBe('/api/v1/dias/atual')
  })

  it('devolve a resposta para o chamador tratar o status', async () => {
    const recebida = resposta(422)
    fetch.mockResolvedValue(recebida)

    await expect(requisicao('/api/v1/dias/atual')).resolves.toBe(recebida)
  })

  it('rejeita na falha de rede', async () => {
    fetch.mockRejectedValue(new TypeError('Failed to fetch'))

    await expect(requisicao('/api/v1/dias/atual')).rejects.toThrow()
  })

  it('avisa a sessão perdida no 401 de uma rota do caixa', async () => {
    const aviso = vi.fn()
    desligar = registrarAvisoSessaoPerdida(aviso)
    fetch.mockResolvedValue(resposta(401))

    await requisicao('/api/v1/dias/atual')

    expect(aviso).toHaveBeenCalledTimes(1)
  })

  it('não avisa no 401 das rotas de sessão', async () => {
    const aviso = vi.fn()
    desligar = registrarAvisoSessaoPerdida(aviso)
    fetch.mockResolvedValue(resposta(401))

    await requisicao('/api/v1/sessao', { metodo: 'POST', corpo: {} })
    await requisicao('/api/v1/sessao')

    expect(aviso).not.toHaveBeenCalled()
  })

  it.each([400, 422, 429])('não avisa no %i', async (status) => {
    const aviso = vi.fn()
    desligar = registrarAvisoSessaoPerdida(aviso)
    fetch.mockResolvedValue(resposta(status))

    await requisicao('/api/v1/dias/atual')

    expect(aviso).not.toHaveBeenCalled()
  })

  it('não avisa depois de desligado', async () => {
    const aviso = vi.fn()
    registrarAvisoSessaoPerdida(aviso)()
    fetch.mockResolvedValue(resposta(401))

    await requisicao('/api/v1/dias/atual')

    expect(aviso).not.toHaveBeenCalled()
  })
})
