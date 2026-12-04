import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ErroApi } from '../../src/services/api.js'
import { atualizar, criar, inativar, listar, reativar } from '../../src/services/cardapioService.js'

function resposta(corpo, { ok = true, status = 200 } = {}) {
  return {
    ok,
    status,
    text: async () => (corpo === undefined ? '' : JSON.stringify(corpo)),
  }
}

const ITEM = { id: 7, nome: 'Marmita grande', preco: '28.00', ativo: true }

const RECUSA_DE_CAMPO = {
  message: '[nome] Já existe um item com esse nome.',
  severity: 'WARNING',
  timestamp: '2026-12-01T10:15:00',
  status: 400,
}

const NAO_ENCONTRADO = {
  sucesso: false,
  mensagem: 'Item do cardápio não encontrado.',
  dados: null,
  erros: ['Item do cardápio não encontrado.'],
}

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn())
})

afterEach(() => {
  vi.unstubAllGlobals()
})

/**
 * Rejeições comuns a todas as chamadas do serviço: o status e a mensagem do
 * corpo (`message` no ErrorResponse, `mensagem` no ApiResponse), ou a falha
 * de rede com status zero.
 */
function testesDeRejeicao(chamar) {
  it('rejeita o 400 com o status, o campo e a mensagem sem o prefixo', async () => {
    fetch.mockResolvedValue(resposta(RECUSA_DE_CAMPO, { ok: false, status: 400 }))

    const falha = await chamar().catch((erro) => erro)

    expect(falha).toBeInstanceOf(ErroApi)
    expect(falha.status).toBe(400)
    expect(falha.campo).toBe('nome')
    expect(falha.mensagemCampo).toBe('Já existe um item com esse nome.')
  })

  it('rejeita o 404 com a mensagem do ApiResponse', async () => {
    fetch.mockResolvedValue(resposta(NAO_ENCONTRADO, { ok: false, status: 404 }))

    const falha = await chamar().catch((erro) => erro)

    expect(falha.status).toBe(404)
    expect(falha.message).toBe('Item do cardápio não encontrado.')
    expect(falha.campo).toBeNull()
  })

  it('rejeita o 500 com o status preservado', async () => {
    fetch.mockResolvedValue(
      resposta(
        { sucesso: false, mensagem: 'Erro interno. Tente novamente em instantes.' },
        { ok: false, status: 500 }
      )
    )

    const falha = await chamar().catch((erro) => erro)

    expect(falha).toBeInstanceOf(ErroApi)
    expect(falha.status).toBe(500)
  })

  it('rejeita a falha de rede com status zero', async () => {
    fetch.mockRejectedValue(new TypeError('Failed to fetch'))

    const falha = await chamar().catch((erro) => erro)

    expect(falha).toBeInstanceOf(ErroApi)
    expect(falha.status).toBe(0)
  })
}

describe('cardapioService.listar', () => {
  it('pede só os ativos sem o parâmetro e com o cookie da sessão', async () => {
    fetch.mockResolvedValue(resposta([ITEM]))

    const itens = await listar()

    expect(itens).toEqual([ITEM])
    const [endereco, opcoes] = fetch.mock.calls[0]
    expect(endereco).toBe('/api/v1/itens-cardapio')
    expect(opcoes.method).toBe('GET')
    expect(opcoes.credentials).toBe('include')
  })

  it('pede todos os itens com inativos=true', async () => {
    fetch.mockResolvedValue(resposta([ITEM, { ...ITEM, id: 8, ativo: false }]))

    const itens = await listar({ incluirInativos: true })

    expect(itens).toHaveLength(2)
    expect(fetch.mock.calls[0][0]).toBe('/api/v1/itens-cardapio?inativos=true')
  })

  it('devolve a lista vazia para o cardápio vazio', async () => {
    fetch.mockResolvedValue(resposta([]))

    expect(await listar({ incluirInativos: true })).toEqual([])
  })

  testesDeRejeicao(() => listar({ incluirInativos: true }))
})

describe('cardapioService.criar', () => {
  it('envia o nome aparado e o preço com ponto, e devolve o item gravado', async () => {
    fetch.mockResolvedValue(resposta(ITEM, { status: 201 }))

    const item = await criar({ nome: '  Marmita grande ', preco: '28,00' })

    expect(item).toEqual(ITEM)
    const [endereco, opcoes] = fetch.mock.calls[0]
    expect(endereco).toBe('/api/v1/itens-cardapio')
    expect(opcoes.method).toBe('POST')
    expect(opcoes.credentials).toBe('include')
    expect(JSON.parse(opcoes.body)).toEqual({ nome: 'Marmita grande', preco: '28.00' })
  })

  it('envia o preço com ponto como foi digitado', async () => {
    fetch.mockResolvedValue(resposta(ITEM, { status: 201 }))

    await criar({ nome: 'Suco', preco: '28.50' })

    expect(JSON.parse(fetch.mock.calls[0][1].body).preco).toBe('28.50')
  })

  testesDeRejeicao(() => criar({ nome: 'Marmita grande', preco: '28,00' }))
})

describe('cardapioService.atualizar', () => {
  it('envia o PUT no caminho do item com o preço convertido e devolve o item gravado', async () => {
    const gravado = { ...ITEM, nome: 'Suco de cupuaçu', preco: '9.50' }
    fetch.mockResolvedValue(resposta(gravado))

    const item = await atualizar(7, { nome: ' Suco de cupuaçu ', preco: '9,50' })

    expect(item).toEqual(gravado)
    const [endereco, opcoes] = fetch.mock.calls[0]
    expect(endereco).toBe('/api/v1/itens-cardapio/7')
    expect(opcoes.method).toBe('PUT')
    expect(opcoes.credentials).toBe('include')
    expect(JSON.parse(opcoes.body)).toEqual({ nome: 'Suco de cupuaçu', preco: '9.50' })
  })

  it('não envia a situação do item', async () => {
    fetch.mockResolvedValue(resposta(ITEM))

    await atualizar(7, { nome: 'Marmita G', preco: '30', ativo: false })

    expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({ nome: 'Marmita G', preco: '30' })
  })

  it('codifica o identificador no caminho', async () => {
    fetch.mockResolvedValue(resposta(ITEM))

    await atualizar('7 a', { nome: 'Marmita G', preco: '30' })

    expect(fetch.mock.calls[0][0]).toBe('/api/v1/itens-cardapio/7%20a')
  })

  testesDeRejeicao(() => atualizar(7, { nome: 'Marmita grande', preco: '28,00' }))
})

describe.each([
  ['inativar', inativar, false],
  ['reativar', reativar, true],
])('cardapioService.%s', (acao, chamar, ativo) => {
  it('envia o PATCH sem corpo no caminho da ação e devolve o item', async () => {
    fetch.mockResolvedValue(resposta({ ...ITEM, ativo }))

    const item = await chamar(7)

    expect(item.ativo).toBe(ativo)
    const [endereco, opcoes] = fetch.mock.calls[0]
    expect(endereco).toBe(`/api/v1/itens-cardapio/7/${acao}`)
    expect(opcoes.method).toBe('PATCH')
    expect(opcoes.credentials).toBe('include')
    expect(opcoes.body).toBeUndefined()
  })

  testesDeRejeicao(() => chamar(7))
})
