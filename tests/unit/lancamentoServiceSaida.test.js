import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { registrarSaida } from '../../src/services/lancamentoService.js'

function resposta(corpo, { ok = true, status = 200 } = {}) {
  return {
    ok,
    status,
    text: async () => (corpo === undefined ? '' : JSON.stringify(corpo)),
  }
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

describe('registrarSaida', () => {
  it('envia a saída com o tipo, o valor com ponto e os códigos escolhidos', async () => {
    fetch.mockResolvedValue(resposta({ id: 4822, tipo: 'SAIDA' }, { status: 201 }))

    const saida = await registrarSaida(17, {
      valor: '1.060,00',
      categoria: 'PAGAMENTO_MOTOBOY',
      origemRecurso: 'CONTA_PIX',
      descricao: '  Diária  ',
    })

    expect(saida.id).toBe(4822)
    const [caminho, opcoes] = fetch.mock.calls[0]
    expect(caminho).toBe('/api/v1/dias/17/lancamentos')
    expect(opcoes.method).toBe('POST')
    expect(corpoEnviado()).toEqual({
      tipo: 'SAIDA',
      valor: '1060.00',
      categoria: 'PAGAMENTO_MOTOBOY',
      origemRecurso: 'CONTA_PIX',
      descricao: 'Diária',
    })
  })

  it('aceita o valor já com ponto e não envia descrição vazia', async () => {
    fetch.mockResolvedValue(resposta({ id: 4823 }, { status: 201 }))

    await registrarSaida(17, {
      valor: '35.90',
      categoria: 'COMPRA_INSUMOS',
      origemRecurso: 'GAVETA',
      descricao: '   ',
    })

    expect(corpoEnviado()).toEqual({
      tipo: 'SAIDA',
      valor: '35.90',
      categoria: 'COMPRA_INSUMOS',
      origemRecurso: 'GAVETA',
    })
  })

  it('na sangria envia sempre a origem da gaveta', async () => {
    fetch.mockResolvedValue(resposta({ id: 4824 }, { status: 201 }))

    await registrarSaida(17, { valor: '100', categoria: 'SANGRIA', origemRecurso: '' })

    expect(corpoEnviado()).toEqual({
      tipo: 'SAIDA',
      valor: '100',
      categoria: 'SANGRIA',
      origemRecurso: 'GAVETA',
    })
  })

  it('devolve o campo indicado no erro 400', async () => {
    fetch.mockResolvedValue(
      resposta(
        { message: '[origemRecurso] Escolha de onde saiu o dinheiro.', status: 400 },
        { ok: false, status: 400 }
      )
    )

    await expect(
      registrarSaida(17, { valor: '10,00', categoria: 'OUTRAS_DESPESAS' })
    ).rejects.toMatchObject({
      status: 400,
      campo: 'origemRecurso',
      mensagemCampo: 'Escolha de onde saiu o dinheiro.',
    })
  })
})
