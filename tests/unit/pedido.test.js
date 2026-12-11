import { describe, expect, it } from 'vitest'
import {
  adicionarItem,
  atualizarLinhasComCardapio,
  centavosParaTexto,
  filtrarItens,
  montarCorpoPedido,
  mudarQuantidade,
  normalizarBusca,
  removerItem,
  soDigitos,
  telefoneValido,
  totalEmCentavos,
  validarPedido,
} from '../../src/utils/pedido.js'

const MARMITA = { id: 3, nome: 'Marmita grande', preco: '28.00', ativo: true }
const SUCO = { id: 7, nome: 'Suco natural', preco: '8.00', ativo: true }
const REFRI = { id: 9, nome: 'Refrigerante lata', preco: '6.00', ativo: true }
const FEIJAO = { id: 11, nome: 'Feijão tropeiro', preco: '15.00', ativo: true }

const linha = (item, quantidade) => ({
  itemCardapioId: item.id,
  nome: item.nome,
  preco: item.preco,
  quantidade,
})

const VALIDO = {
  cliente: 'Maria',
  telefone: '',
  linhas: [linha(MARMITA, 2), linha(SUCO, 1)],
  canal: 'IFOOD',
  formaPagamento: 'PIX',
  valorRecebido: '',
}

describe('adicionarItem', () => {
  it('acrescenta o item novo com quantidade 1 no fim do pedido', () => {
    const linhas = adicionarItem(adicionarItem([], MARMITA), SUCO)
    expect(linhas).toEqual([linha(MARMITA, 1), linha(SUCO, 1)])
  })

  it('soma 1 quando o item já está no pedido, sem mudar a ordem', () => {
    const linhas = adicionarItem([linha(MARMITA, 1), linha(SUCO, 1)], MARMITA)
    expect(linhas).toEqual([linha(MARMITA, 2), linha(SUCO, 1)])
  })

  it('mantém 999 quando o item já está no máximo', () => {
    expect(adicionarItem([linha(REFRI, 999)], REFRI)).toEqual([linha(REFRI, 999)])
  })

  it('não altera a lista recebida', () => {
    const original = [linha(MARMITA, 1)]
    adicionarItem(original, MARMITA)
    expect(original).toEqual([linha(MARMITA, 1)])
  })
})

describe('mudarQuantidade', () => {
  it('sobe até 999 e não passa dele', () => {
    expect(mudarQuantidade([linha(SUCO, 1)], SUCO.id, 1)).toEqual([linha(SUCO, 2)])
    expect(mudarQuantidade([linha(SUCO, 998)], SUCO.id, 1)).toEqual([linha(SUCO, 999)])
    expect(mudarQuantidade([linha(SUCO, 999)], SUCO.id, 1)).toEqual([linha(SUCO, 999)])
  })

  it('desce e tira a linha que chega a zero', () => {
    const linhas = [linha(MARMITA, 2), linha(SUCO, 1)]
    expect(mudarQuantidade(linhas, MARMITA.id, -1)).toEqual([linha(MARMITA, 1), linha(SUCO, 1)])
    expect(mudarQuantidade(linhas, SUCO.id, -1)).toEqual([linha(MARMITA, 2)])
  })
})

describe('removerItem', () => {
  it('tira só a linha do item', () => {
    expect(removerItem([linha(MARMITA, 2), linha(SUCO, 1)], MARMITA.id)).toEqual([linha(SUCO, 1)])
  })
})

describe('totalEmCentavos', () => {
  it('soma preço vezes quantidade em centavos exatos', () => {
    expect(totalEmCentavos([linha(MARMITA, 2), linha(SUCO, 1)])).toBe(6400)
    expect(totalEmCentavos([])).toBe(0)
  })

  it('não erra com ponto flutuante', () => {
    const dezCentavos = { id: 1, nome: 'Bala', preco: '0.10' }
    expect(totalEmCentavos([linha(dezCentavos, 3)])).toBe(30)
    expect(centavosParaTexto(totalEmCentavos([linha(dezCentavos, 3)]))).toBe('0.30')
  })

  it('escreve os centavos como texto decimal com duas casas', () => {
    expect(centavosParaTexto(6400)).toBe('64.00')
    expect(centavosParaTexto(5)).toBe('0.05')
    expect(centavosParaTexto(9999999)).toBe('99999.99')
  })
})

describe('filtrarItens', () => {
  const itens = [MARMITA, SUCO, REFRI, FEIJAO]
  const nomes = (lista) => lista.map((item) => item.nome)

  it('acha sem diferenciar maiúsculas', () => {
    expect(nomes(filtrarItens(itens, 'REFRIGER'))).toEqual(['Refrigerante lata'])
  })

  it('acha sem diferenciar acentos', () => {
    expect(nomes(filtrarItens(itens, 'feijao'))).toEqual(['Feijão tropeiro'])
    expect(nomes(filtrarItens(itens, 'FEIJÃO'))).toEqual(['Feijão tropeiro'])
  })

  it('ignora os espaços das pontas', () => {
    expect(nomes(filtrarItens(itens, '  suco  '))).toEqual(['Suco natural'])
  })

  it('devolve todos com a busca vazia e nenhum sem combinação', () => {
    expect(filtrarItens(itens, '   ')).toEqual(itens)
    expect(filtrarItens(itens, 'zzz')).toEqual([])
  })

  it('normaliza o texto da busca', () => {
    expect(normalizarBusca('  Ação  ')).toBe('acao')
  })
})

describe('telefone', () => {
  it('tira tudo que não é dígito', () => {
    expect(soDigitos('(91) 98888-7777')).toBe('91988887777')
  })

  it('aceita 10 e 11 dígitos, com ou sem máscara', () => {
    expect(telefoneValido('9198888777')).toBe(true)
    expect(telefoneValido('(91) 98888-7777')).toBe(true)
    expect(telefoneValido('(91) 9888-77')).toBe(false)
    expect(telefoneValido('919888877771')).toBe(false)
  })
})

describe('validarPedido', () => {
  it('aceita o pedido completo', () => {
    expect(validarPedido(VALIDO)).toEqual({})
  })

  it('mostra todas as mensagens do formulário vazio de uma vez', () => {
    expect(
      validarPedido({
        cliente: '   ',
        telefone: '',
        linhas: [],
        canal: '',
        formaPagamento: '',
        valorRecebido: '',
      })
    ).toEqual({
      cliente: 'Informe o nome do cliente.',
      itens: 'Adicione ao menos um item ao pedido.',
      canal: 'Escolha o canal de venda.',
      formaPagamento: 'Escolha a forma de pagamento.',
    })
  })

  it('aceita o telefone com máscara e em branco e recusa o incompleto', () => {
    expect(validarPedido({ ...VALIDO, telefone: '(91) 98888-7777' })).toEqual({})
    expect(validarPedido({ ...VALIDO, telefone: '   ' })).toEqual({})
    expect(validarPedido({ ...VALIDO, telefone: '(91) 9888-77' })).toEqual({
      telefone: 'Informe o telefone com DDD, 10 ou 11 números.',
    })
  })

  it('recusa o total acima de R$ 99.999,99', () => {
    const caro = { id: 1, nome: 'Banquete', preco: '99999.99' }
    expect(validarPedido({ ...VALIDO, linhas: [linha(caro, 1)] })).toEqual({})
    expect(validarPedido({ ...VALIDO, linhas: [linha(caro, 2)] })).toEqual({
      total: 'O total do pedido deve ser de no máximo R$ 99.999,99.',
    })
  })

  it('confere o valor recebido em dinheiro na ordem do contrato', () => {
    const emDinheiro = (valorRecebido) =>
      validarPedido({ ...VALIDO, formaPagamento: 'DINHEIRO', valorRecebido }).valorRecebido
    expect(emDinheiro('')).toBe('Informe quanto o cliente entregou, em reais.')
    expect(emDinheiro('abc')).toBe('Informe um valor recebido válido, em reais.')
    expect(emDinheiro('100,555')).toBe('Use no máximo duas casas decimais.')
    expect(emDinheiro('100000')).toBe('O valor recebido deve ser de no máximo R$ 99.999,99.')
    expect(emDinheiro('63,99')).toBe('O valor recebido é menor que o total do pedido.')
    expect(emDinheiro('64')).toBeUndefined()
    expect(emDinheiro('100,00')).toBeUndefined()
  })

  it('ignora o valor recebido fora do dinheiro', () => {
    expect(validarPedido({ ...VALIDO, formaPagamento: 'PIX', valorRecebido: 'abc' })).toEqual({})
  })
})

describe('montarCorpoPedido', () => {
  it('monta o corpo em dinheiro com o telefone só com dígitos e a vírgula trocada', () => {
    expect(
      montarCorpoPedido({
        ...VALIDO,
        cliente: '  Maria  ',
        telefone: '(91) 98888-7777',
        observacao: '  sem pimenta  ',
        canal: 'WHATSAPP_BALCAO',
        formaPagamento: 'DINHEIRO',
        valorRecebido: '100,00',
      })
    ).toEqual({
      cliente: 'Maria',
      telefone: '91988887777',
      observacao: 'sem pimenta',
      canal: 'WHATSAPP_BALCAO',
      formaPagamento: 'DINHEIRO',
      valorRecebido: '100.00',
      total: '64.00',
      itens: [
        { itemCardapioId: 3, quantidade: 2 },
        { itemCardapioId: 7, quantidade: 1 },
      ],
    })
  })

  it('deixa de fora o telefone, a observação e o valor recebido quando não valem', () => {
    const corpo = montarCorpoPedido({
      ...VALIDO,
      telefone: '  ',
      observacao: '   ',
      valorRecebido: '100,00',
    })
    expect(corpo).toEqual({
      cliente: 'Maria',
      canal: 'IFOOD',
      formaPagamento: 'PIX',
      total: '64.00',
      itens: [
        { itemCardapioId: 3, quantidade: 2 },
        { itemCardapioId: 7, quantidade: 1 },
      ],
    })
  })

  it('envia os itens na ordem em que foram acrescentados', () => {
    const corpo = montarCorpoPedido({ ...VALIDO, linhas: [linha(SUCO, 1), linha(MARMITA, 1)] })
    expect(corpo.itens.map((item) => item.itemCardapioId)).toEqual([7, 3])
    expect(corpo.total).toBe('36.00')
  })
})

describe('atualizarLinhasComCardapio', () => {
  it('troca o preço e o nome pelos atuais e mantém a ordem e as quantidades', () => {
    const linhas = [linha(MARMITA, 2), linha(SUCO, 1)]
    const atuais = [
      { ...SUCO, preco: '9.00' },
      { ...MARMITA, nome: 'Marmita G', preco: '30.00' },
    ]
    expect(atualizarLinhasComCardapio(linhas, atuais)).toEqual([
      { itemCardapioId: 3, nome: 'Marmita G', preco: '30.00', quantidade: 2 },
      { itemCardapioId: 7, nome: 'Suco natural', preco: '9.00', quantidade: 1 },
    ])
  })

  it('retira as linhas cujo item saiu do cardápio', () => {
    const linhas = [linha(MARMITA, 2), linha(SUCO, 1)]
    expect(atualizarLinhasComCardapio(linhas, [MARMITA])).toEqual([linha(MARMITA, 2)])
  })
})
