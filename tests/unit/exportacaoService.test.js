import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ErroApi } from '../../src/services/api.js'
import { baixarCsvDetalhe, baixarCsvLista } from '../../src/services/exportacaoService.js'

const CSV = '﻿Data;Início\r\n'

/** Resposta do fetch com o corpo em Blob e os cabeçalhos informados. */
function resposta({ ok = true, status = 200, corpo = CSV, cabecalhos = {} } = {}) {
  const mapa = new Map(
    Object.entries(cabecalhos).map(([nome, valor]) => [nome.toLowerCase(), valor])
  )
  return {
    ok,
    status,
    headers: { get: (nome) => mapa.get(nome.toLowerCase()) ?? null },
    blob: async () => new Blob([corpo], { type: 'text/csv' }),
    text: async () => corpo,
  }
}

function sucesso(nome) {
  return resposta({
    cabecalhos: {
      'Content-Type': 'text/csv; charset=UTF-8',
      ...(nome ? { 'Content-Disposition': `attachment; filename="${nome}"` } : {}),
    },
  })
}

function falha(status) {
  return resposta({
    ok: false,
    status,
    corpo: JSON.stringify({ sucesso: false, mensagem: 'Recusado.' }),
    cabecalhos: { 'Content-Type': 'application/json' },
  })
}

const ORIGINAIS = { criar: URL.createObjectURL, liberar: URL.revokeObjectURL }

let cliques
let criarEndereco
let liberarEndereco

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn())
  cliques = []
  criarEndereco = vi.fn(() => 'blob:endereco-temporario')
  liberarEndereco = vi.fn()
  URL.createObjectURL = criarEndereco
  URL.revokeObjectURL = liberarEndereco
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function registrar() {
    cliques.push({ href: this.href, download: this.download, ligado: this.isConnected })
  })
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  URL.createObjectURL = ORIGINAIS.criar
  URL.revokeObjectURL = ORIGINAIS.liberar
})

describe('baixarCsvLista', () => {
  // Desde a HU-013 o download leva o cookie da sessão.
  it('envia o pedido com o cookie da sessão', async () => {
    fetch.mockResolvedValue(sucesso('caixas-bendito-fogao.csv'))

    await baixarCsvLista()
    await baixarCsvDetalhe(17)

    expect(fetch.mock.calls[0][1].credentials).toBe('include')
    expect(fetch.mock.calls[1][1].credentials).toBe('include')
  })

  it('pede a rota da lista sem parâmetros quando o filtro está vazio', async () => {
    fetch.mockResolvedValue(sucesso('caixas-bendito-fogao.csv'))

    await baixarCsvLista({ dataInicial: '', dataFinal: '' })

    const [endereco, opcoes] = fetch.mock.calls[0]
    expect(endereco).toBe('/api/v1/dias/encerrados/exportacao')
    expect(opcoes.method).toBe('GET')
    expect(opcoes.body).toBeUndefined()
  })

  it('manda só as datas preenchidas', async () => {
    fetch.mockResolvedValue(sucesso('caixas-bendito-fogao.csv'))

    await baixarCsvLista({ dataInicial: '2026-03-10', dataFinal: '' })
    await baixarCsvLista({ dataFinal: '2026-03-11' })
    await baixarCsvLista({ dataInicial: '2026-03-10', dataFinal: '2026-03-11' })
    await baixarCsvLista()

    expect(fetch.mock.calls.map(([endereco]) => endereco)).toEqual([
      '/api/v1/dias/encerrados/exportacao?dataInicial=2026-03-10',
      '/api/v1/dias/encerrados/exportacao?dataFinal=2026-03-11',
      '/api/v1/dias/encerrados/exportacao?dataInicial=2026-03-10&dataFinal=2026-03-11',
      '/api/v1/dias/encerrados/exportacao',
    ])
  })

  it('baixa o corpo com o nome de Content-Disposition e libera o endereço temporário', async () => {
    fetch.mockResolvedValue(sucesso('caixas-do-servidor.csv'))

    await baixarCsvLista({})

    const blob = criarEndereco.mock.calls[0][0]
    expect(blob).toBeInstanceOf(Blob)
    expect(blob.size).toBe(new Blob([CSV]).size)
    expect(cliques).toEqual([
      { href: 'blob:endereco-temporario', download: 'caixas-do-servidor.csv', ligado: true },
    ])
    expect(liberarEndereco).toHaveBeenCalledWith('blob:endereco-temporario')
    expect(document.querySelector('a[download]')).toBeNull()
  })

  it('usa o nome de reserva quando a resposta não traz Content-Disposition', async () => {
    fetch.mockResolvedValue(sucesso(null))

    await baixarCsvLista({})

    expect(cliques[0].download).toBe('caixas-bendito-fogao.csv')
    expect(liberarEndereco).toHaveBeenCalledTimes(1)
  })

  it('lê o nome sem aspas e o nome codificado de Content-Disposition', async () => {
    fetch
      .mockResolvedValueOnce(
        resposta({ cabecalhos: { 'Content-Disposition': 'attachment; filename=lista.csv' } })
      )
      .mockResolvedValueOnce(
        resposta({
          cabecalhos: {
            'Content-Disposition': "attachment; filename*=UTF-8''caixas%20de%20mar%C3%A7o.csv",
          },
        })
      )

    await baixarCsvLista({})
    await baixarCsvLista({})

    expect(cliques.map((clique) => clique.download)).toEqual(['lista.csv', 'caixas de março.csv'])
  })

  it.each([400, 404, 422, 500])('rejeita com o status %s, sem baixar nada', async (status) => {
    fetch.mockResolvedValue(falha(status))

    const erro = await baixarCsvLista({}).catch((motivo) => motivo)

    expect(erro).toBeInstanceOf(ErroApi)
    expect(erro.status).toBe(status)
    expect(criarEndereco).not.toHaveBeenCalled()
    expect(cliques).toEqual([])
  })

  it('rejeita com status zero na falha de rede, sem baixar nada', async () => {
    fetch.mockRejectedValue(new TypeError('Failed to fetch'))

    const erro = await baixarCsvLista({}).catch((motivo) => motivo)

    expect(erro).toBeInstanceOf(ErroApi)
    expect(erro.status).toBe(0)
    expect(criarEndereco).not.toHaveBeenCalled()
    expect(cliques).toEqual([])
  })

  it('rejeita com status zero quando o corpo não chega, sem baixar nada', async () => {
    fetch.mockResolvedValue({
      ...sucesso('caixas-bendito-fogao.csv'),
      blob: async () => {
        throw new TypeError('network error')
      },
    })

    const erro = await baixarCsvLista({}).catch((motivo) => motivo)

    expect(erro).toBeInstanceOf(ErroApi)
    expect(erro.status).toBe(0)
    expect(cliques).toEqual([])
  })
})

describe('baixarCsvDetalhe', () => {
  it('pede a rota do detalhe do dia informado', async () => {
    fetch.mockResolvedValue(sucesso('caixa-11-03-2026.csv'))

    await baixarCsvDetalhe(17)

    const [endereco, opcoes] = fetch.mock.calls[0]
    expect(endereco).toBe('/api/v1/dias/17/exportacao')
    expect(opcoes.method).toBe('GET')
  })

  it('codifica o identificador no caminho', async () => {
    fetch.mockResolvedValue(sucesso('caixa-11-03-2026.csv'))

    await baixarCsvDetalhe('1/2')

    expect(fetch.mock.calls[0][0]).toBe('/api/v1/dias/1%2F2/exportacao')
  })

  it('baixa com o nome de Content-Disposition e libera o endereço temporário', async () => {
    fetch.mockResolvedValue(sucesso('caixa-11-03-2026.csv'))

    await baixarCsvDetalhe(17, { dataInicio: '2026-01-01' })

    expect(cliques).toEqual([
      { href: 'blob:endereco-temporario', download: 'caixa-11-03-2026.csv', ligado: true },
    ])
    expect(liberarEndereco).toHaveBeenCalledWith('blob:endereco-temporario')
  })

  it('usa o nome de reserva com a data de início quando falta Content-Disposition', async () => {
    fetch.mockResolvedValue(sucesso(null))

    await baixarCsvDetalhe(17, { dataInicio: '2026-03-11' })

    expect(cliques[0].download).toBe('caixa-11-03-2026.csv')
    expect(liberarEndereco).toHaveBeenCalledTimes(1)
  })

  it.each([400, 404, 422, 500])('rejeita com o status %s, sem baixar nada', async (status) => {
    fetch.mockResolvedValue(falha(status))

    const erro = await baixarCsvDetalhe(17).catch((motivo) => motivo)

    expect(erro).toBeInstanceOf(ErroApi)
    expect(erro.status).toBe(status)
    expect(criarEndereco).not.toHaveBeenCalled()
    expect(cliques).toEqual([])
  })

  it('rejeita com status zero na falha de rede, sem baixar nada', async () => {
    fetch.mockRejectedValue(new TypeError('Failed to fetch'))

    const erro = await baixarCsvDetalhe(17).catch((motivo) => motivo)

    expect(erro).toBeInstanceOf(ErroApi)
    expect(erro.status).toBe(0)
    expect(cliques).toEqual([])
  })
})
