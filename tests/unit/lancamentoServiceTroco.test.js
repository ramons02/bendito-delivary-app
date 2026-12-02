import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { registrarVenda } from '../../src/services/lancamentoService.js'

function resposta(corpo, status = 201) {
  return { ok: true, status, text: async () => JSON.stringify(corpo) }
}

function corpoEnviado() {
  return JSON.parse(fetch.mock.calls[0][1].body)
}

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(resposta({ id: 4821 })))
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('registrarVenda, valor recebido', () => {
  it('envia o valor recebido com ponto na venda em dinheiro', async () => {
    await registrarVenda(17, {
      valor: '32,50',
      canal: 'WHATSAPP_BALCAO',
      formaPagamento: 'DINHEIRO',
      valorRecebido: '1.050,00',
    })

    expect(corpoEnviado()).toEqual({
      tipo: 'VENDA',
      valor: '32.50',
      canal: 'WHATSAPP_BALCAO',
      formaPagamento: 'DINHEIRO',
      valorRecebido: '1050.00',
    })
  })

  it('não envia o valor recebido fora de dinheiro', async () => {
    await registrarVenda(17, {
      valor: '32,50',
      canal: 'IFOOD',
      formaPagamento: 'PIX',
      valorRecebido: '50,00',
    })

    expect(corpoEnviado()).not.toHaveProperty('valorRecebido')
  })

  it('nunca envia o troco', async () => {
    await registrarVenda(17, {
      valor: '32,50',
      canal: 'IFOOD',
      formaPagamento: 'DINHEIRO',
      valorRecebido: '50,00',
      troco: '17,50',
    })

    expect(corpoEnviado()).not.toHaveProperty('troco')
  })
})
