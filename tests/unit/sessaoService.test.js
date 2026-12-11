import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { confirmar, entrar, sair } from '../../src/services/sessaoService.js'

function resposta(status, corpo, cabecalhos = {}) {
  const mapa = new Map(
    Object.entries(cabecalhos).map(([nome, valor]) => [nome.toLowerCase(), valor])
  )
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: (nome) => mapa.get(nome.toLowerCase()) ?? null },
    text: async () => (corpo === undefined ? '' : JSON.stringify(corpo)),
  }
}

const SESSAO = { usuario: 'admin', segundosRestantes: 28800 }

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn())
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('entrar', () => {
  it('envia usuário e senha por POST e devolve a sessão no 200', async () => {
    fetch.mockResolvedValue(resposta(200, SESSAO))

    await expect(entrar('admin', 'segredo')).resolves.toEqual(SESSAO)
    const [caminho, opcoes] = fetch.mock.calls[0]
    expect(caminho).toBe('/api/v1/sessao')
    expect(opcoes.method).toBe('POST')
    expect(opcoes.credentials).toBe('include')
    expect(JSON.parse(opcoes.body)).toEqual({ usuario: 'admin', senha: 'segredo' })
  })

  it('devolve recusa de campos no 400', async () => {
    fetch.mockResolvedValue(resposta(400, { message: '[usuario] Informe o usuário e a senha.' }))

    await expect(entrar('', '')).resolves.toEqual({ recusado: 'campos' })
  })

  it('devolve recusa de credencial no 401', async () => {
    fetch.mockResolvedValue(resposta(401, { mensagem: 'Usuário ou senha incorretos.' }))

    await expect(entrar('admin', 'errada')).resolves.toEqual({ recusado: 'credencial' })
  })

  it('devolve o bloqueio com os segundos do Retry-After no 429', async () => {
    fetch.mockResolvedValue(resposta(429, {}, { 'Retry-After': '30' }))

    await expect(entrar('admin', 'errada')).resolves.toEqual({ bloqueado: 30 })
  })

  it('rejeita na falha de rede', async () => {
    fetch.mockRejectedValue(new TypeError('Failed to fetch'))

    await expect(entrar('admin', 'segredo')).rejects.toThrow()
  })

  it('rejeita no 500', async () => {
    fetch.mockResolvedValue(resposta(500, { mensagem: 'Erro.' }))

    await expect(entrar('admin', 'segredo')).rejects.toThrow()
  })
})

describe('confirmar', () => {
  it('pede GET e devolve a sessão no 200', async () => {
    fetch.mockResolvedValue(resposta(200, SESSAO))

    await expect(confirmar()).resolves.toEqual(SESSAO)
    const [caminho, opcoes] = fetch.mock.calls[0]
    expect(caminho).toBe('/api/v1/sessao')
    expect(opcoes.method).toBe('GET')
    expect(opcoes.credentials).toBe('include')
    expect(opcoes.body).toBeUndefined()
  })

  it('devolve null no 401', async () => {
    fetch.mockResolvedValue(resposta(401, { mensagem: 'Faça o login para continuar.' }))

    await expect(confirmar()).resolves.toBeNull()
  })

  it('rejeita na falha de rede e no 500', async () => {
    fetch.mockRejectedValueOnce(new TypeError('Failed to fetch'))
    await expect(confirmar()).rejects.toThrow()

    fetch.mockResolvedValueOnce(resposta(500, {}))
    await expect(confirmar()).rejects.toThrow()
  })

  it('rejeita no 200 com corpo inesperado', async () => {
    fetch.mockResolvedValue(resposta(200, { ok: true }))

    await expect(confirmar()).rejects.toThrow()
  })
})

describe('sair', () => {
  it('pede DELETE e resolve no 204', async () => {
    fetch.mockResolvedValue(resposta(204))

    await expect(sair()).resolves.toBeUndefined()
    const [caminho, opcoes] = fetch.mock.calls[0]
    expect(caminho).toBe('/api/v1/sessao')
    expect(opcoes.method).toBe('DELETE')
    expect(opcoes.credentials).toBe('include')
  })

  it('rejeita na falha de rede e no 500', async () => {
    fetch.mockRejectedValueOnce(new TypeError('Failed to fetch'))
    await expect(sair()).rejects.toThrow()

    fetch.mockResolvedValueOnce(resposta(500, {}))
    await expect(sair()).rejects.toThrow()
  })
})
