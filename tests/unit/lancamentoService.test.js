import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { registrarVenda, valorParaApi } from '../../src/services/lancamentoService.js'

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

describe('valorParaApi', () => {
  it('converte a vírgula para ponto e remove o separador de milhar', () => {
    expect(valorParaApi('32,50')).toBe('32.50')
    expect(valorParaApi('1.234,50')).toBe('1234.50')
    expect(valorParaApi(' 10,5 ')).toBe('10.5')
  })

  it('mantém o texto sem vírgula para a API validar', () => {
    expect(valorParaApi('32.50')).toBe('32.50')
    expect(valorParaApi('')).toBe('')
    expect(valorParaApi(null)).toBe('')
  })
})

describe('registrarVenda', () => {
  // Desde a HU-013 todo pedido do caixa leva o cookie da sessão.
  it('envia o pedido com o cookie da sessão', async () => {
    fetch.mockResolvedValue(resposta({ id: 1 }))

    await registrarVenda(17, { valor: '10,00', canal: 'IFOOD', formaPagamento: 'PIX' })

    expect(fetch.mock.calls[0][1].credentials).toBe('include')
  })

  it('envia a venda com o tipo, o valor convertido e só os campos preenchidos', async () => {
    fetch.mockResolvedValue(resposta({ id: 4821 }, { status: 201 }))

    const venda = await registrarVenda(17, {
      valor: '1.234,50',
      canal: 'IFOOD',
      formaPagamento: 'PIX',
      descricao: '  Duas marmitas  ',
    })

    expect(venda.id).toBe(4821)
    const [caminho, opcoes] = fetch.mock.calls[0]
    expect(caminho).toBe('/api/v1/dias/17/lancamentos')
    expect(opcoes.method).toBe('POST')
    expect(JSON.parse(opcoes.body)).toEqual({
      tipo: 'VENDA',
      valor: '1234.50',
      canal: 'IFOOD',
      formaPagamento: 'PIX',
      descricao: 'Duas marmitas',
    })
  })

  it('não envia a descrição quando ela está vazia ou só com espaços', async () => {
    fetch.mockResolvedValue(resposta({ id: 4822 }, { status: 201 }))

    await registrarVenda(17, {
      valor: '32,50',
      canal: 'WHATSAPP_BALCAO',
      formaPagamento: 'DINHEIRO',
      valorRecebido: '50,00',
      descricao: '   ',
    })

    const corpo = JSON.parse(fetch.mock.calls[0][1].body)
    expect(corpo).not.toHaveProperty('descricao')
  })

  it('devolve o campo indicado no erro 400', async () => {
    fetch.mockResolvedValue(
      resposta(
        {
          message: '[valor] Informe um valor maior que zero.',
          severity: 'WARNING',
          status: 400,
        },
        { ok: false, status: 400 }
      )
    )

    await expect(
      registrarVenda(17, {
        valor: '0,00',
        canal: 'IFOOD',
        formaPagamento: 'PIX',
      })
    ).rejects.toMatchObject({
      status: 400,
      campo: 'valor',
      mensagemCampo: 'Informe um valor maior que zero.',
    })
  })

  it('devolve a mensagem fixa no erro de dia encerrado', async () => {
    fetch.mockResolvedValue(
      resposta(
        {
          sucesso: false,
          mensagem:
            'Este dia está encerrado e não aceita lançamentos. A tela foi atualizada para o dia em andamento.',
        },
        { ok: false, status: 422 }
      )
    )

    await expect(
      registrarVenda(17, { valor: '10,00', canal: 'IFOOD', formaPagamento: 'PIX' })
    ).rejects.toMatchObject({
      status: 422,
      message:
        'Este dia está encerrado e não aceita lançamentos. A tela foi atualizada para o dia em andamento.',
    })
  })

  it('devolve uma mensagem própria quando o servidor não responde', async () => {
    fetch.mockRejectedValue(new Error('rede fora'))

    await expect(
      registrarVenda(17, { valor: '10,00', canal: 'IFOOD', formaPagamento: 'PIX' })
    ).rejects.toMatchObject({
      status: 0,
      message: 'Não foi possível falar com o servidor. Verifique a conexão e tente de novo.',
    })
  })
})
