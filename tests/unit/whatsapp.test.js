import { describe, expect, it } from 'vitest'
import { TEXTOS_WHATSAPP } from '../../src/constants/whatsapp.js'
import {
  ETAPAS_WHATSAPP,
  formatarTelefone,
  linkWhatsApp,
  mensagemPedido,
} from '../../src/utils/whatsapp.js'
import { pedidoDoCupom } from './apoioPedido.js'

/** Texto com o espaço não separável trocado pelo comum. */
const normalizar = (texto) => texto.replace(/ /g, ' ')

const linhas = (texto) => normalizar(texto).split('\n')

describe('ETAPAS_WHATSAPP', () => {
  it('traz as três mensagens na ordem do contrato', () => {
    expect(ETAPAS_WHATSAPP).toEqual([
      { chave: 'recebido', rotulo: 'Pedido recebido' },
      { chave: 'entrega', rotulo: 'Saiu para entrega' },
      { chave: 'retirada', rotulo: 'Pronto para retirada' },
    ])
  })
})

describe('mensagemPedido, Pedido recebido', () => {
  it('monta o texto do exemplo do contrato, linha a linha', () => {
    expect(linhas(mensagemPedido(pedidoDoCupom(), 'recebido'))).toEqual([
      'Olá, Maria! Recebemos o seu pedido 4 no Bendito Fogão.',
      '',
      '2 x Marmita grande',
      '1 x Suco natural',
      'Observação: sem pimenta',
      '',
      'Total: R$ 64,00',
      'Pagamento: Dinheiro',
      '',
      'Feito no dia, feito com amor!',
    ])
  })

  it.each([null, ''])('sem observação (%j) não traz a linha Observação:', (observacao) => {
    const texto = mensagemPedido(pedidoDoCupom({ observacao }), 'recebido')
    expect(texto).not.toContain('Observação')
    expect(linhas(texto).slice(2, 5)).toEqual(['2 x Marmita grande', '1 x Suco natural', ''])
  })

  it('item de quantidade 1 sai como 1 x <nome>', () => {
    const pedido = pedidoDoCupom({
      itens: [{ itemCardapioId: 4, nome: 'Marmita pequena', quantidade: 1 }],
      total: '20.00',
    })
    expect(linhas(mensagemPedido(pedido, 'recebido'))[2]).toBe('1 x Marmita pequena')
  })

  it('com 15 itens, traz 15 linhas na ordem do pedido', () => {
    const itens = Array.from({ length: 15 }, (_, indice) => ({
      itemCardapioId: 100 + indice,
      nome: `Prato ${indice + 1}`,
      quantidade: indice + 1,
    }))
    const texto = linhas(mensagemPedido(pedidoDoCupom({ itens, observacao: null }), 'recebido'))
    expect(texto.slice(2, 17)).toEqual(itens.map((item) => `${item.quantidade} x ${item.nome}`))
    expect(texto[17]).toBe('')
  })

  it.each([
    ['DINHEIRO', 'Dinheiro'],
    ['PIX', 'PIX'],
    ['CARTAO_CREDITO', 'Cartão de Crédito'],
    ['PAGO_ONLINE_APP', 'Pago Online no App'],
  ])('com %s traz Pagamento: %s', (formaPagamento, nome) => {
    const texto = mensagemPedido(pedidoDoCupom({ formaPagamento }), 'recebido')
    expect(linhas(texto)).toContain(`Pagamento: ${nome}`)
  })

  it('em dinheiro com troco, não traz valor recebido, troco, preço de item, canal nem telefone', () => {
    const texto = normalizar(mensagemPedido(pedidoDoCupom(), 'recebido'))
    expect(texto).toContain('Total: R$ 64,00')
    for (const proibido of [
      'R$ 100,00',
      'R$ 36,00',
      'R$ 28,00',
      'R$ 8,00',
      'Recebido',
      'Troco',
      'WhatsApp/Balcão',
      '91988887777',
      '98888-7777',
    ]) {
      expect(texto).not.toContain(proibido)
    }
  })

  it('formata o total com milhar', () => {
    const texto = mensagemPedido(pedidoDoCupom({ total: '1234.56' }), 'recebido')
    expect(linhas(texto)).toContain('Total: R$ 1.234,56')
  })
})

describe('mensagemPedido, Saiu para entrega e Pronto para retirada', () => {
  it('Saiu para entrega dá o texto exato, sem itens e sem R$', () => {
    const texto = mensagemPedido(pedidoDoCupom(), 'entrega')
    expect(texto).toBe(
      'Olá, Maria! O seu pedido 4 do Bendito Fogão saiu para entrega. Bom apetite!\n\nFeito no dia, feito com amor!'
    )
    expect(texto).not.toContain('R$')
    expect(texto).not.toContain('Marmita')
  })

  it('Pronto para retirada dá o texto exato, sem itens e sem R$', () => {
    const texto = mensagemPedido(pedidoDoCupom(), 'retirada')
    expect(texto).toBe(
      'Olá, Maria! O seu pedido 4 do Bendito Fogão está pronto para retirada no balcão.\n\nFeito no dia, feito com amor!'
    )
    expect(texto).not.toContain('R$')
    expect(texto).not.toContain('Marmita')
  })

  it('as três terminam com o lema e não têm emoji, travessão nem código de história', () => {
    for (const { chave } of ETAPAS_WHATSAPP) {
      const texto = mensagemPedido(pedidoDoCupom(), chave)
      expect(texto.endsWith('Feito no dia, feito com amor!')).toBe(true)
      expect(texto).not.toMatch(/[–—]|\p{Extended_Pictographic}|HU-?\d/u)
    }
  })
})

describe('formatarTelefone', () => {
  it('mascara 11 e 10 dígitos e devolve o próprio valor em outro tamanho', () => {
    expect(formatarTelefone('91988887777')).toBe('(91) 98888-7777')
    expect(formatarTelefone('9133334444')).toBe('(91) 3333-4444')
    expect(formatarTelefone('123456')).toBe('123456')
  })
})

describe('linkWhatsApp', () => {
  const texto = 'Zé & Cia #1\n100% sem "cebola"? + farofa\nAçaí'

  it('com telefone, usa wa.me com 55 e o texto codificado', () => {
    const link = linkWhatsApp('91988887777', texto)
    expect(link.startsWith('https://wa.me/5591988887777?text=')).toBe(true)
    const codificado = link.split('?text=')[1]
    expect(codificado).not.toMatch(/[\n&#?+" ]/)
    expect(decodeURIComponent(codificado)).toBe(texto)
  })

  it('sem telefone, deixa a conversa para escolher no WhatsApp', () => {
    const link = linkWhatsApp(null, texto)
    expect(link.startsWith('https://wa.me/?text=')).toBe(true)
    expect(decodeURIComponent(link.split('?text=')[1])).toBe(texto)
  })
})

describe('textos da seção', () => {
  it('não têm emoji, travessão nem código de história', () => {
    for (const valor of Object.values(TEXTOS_WHATSAPP)) {
      expect(valor).not.toMatch(/[–—]|\p{Extended_Pictographic}|HU-?\d/u)
    }
  })
})
