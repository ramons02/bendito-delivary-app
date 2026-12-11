import { CANAIS_VENDA, FORMA_DINHEIRO, FORMAS_PAGAMENTO } from '../constants/venda.js'
import { formatarDataHora, formatarMoedaTexto } from './formato.js'

/**
 * Regras de texto do cupom do pedido. Funções puras: o `CupomPedido` só
 * desenha o que elas devolvem. A data e a hora são recortadas do texto com o
 * fuso do restaurante, sem passar pelo relógio do aparelho, e os valores em
 * reais usam a mesma formatação da listagem das movimentações.
 */

/** Data e hora do registro como `dd/mm/aaaa às hh:mm`. */
export function dataHoraCupom(registradoEm) {
  return formatarDataHora(registradoEm)
}

/**
 * Uma linha por item, na ordem do pedido: `<quantidade> x <nome>`, o subtotal
 * e `<preço> cada`, também quando a quantidade é 1.
 */
export function linhasDoCupom(pedido) {
  const itens = Array.isArray(pedido?.itens) ? pedido.itens : []
  return itens.map((item, indice) => ({
    chave: `${item.itemCardapioId ?? 'item'}-${indice}`,
    descricao: `${item.quantidade} x ${item.nome}`,
    subtotal: formatarMoedaTexto(item.subtotal),
    unitario: `${formatarMoedaTexto(item.precoUnitario)} cada`,
  }))
}

function nomeDaLista(lista, codigo) {
  return lista.find((opcao) => opcao.codigo === codigo)?.nome ?? codigo ?? ''
}

/** Nome mostrado do canal de venda. */
export function nomeCanal(codigo) {
  return nomeDaLista(CANAIS_VENDA, codigo)
}

/** Nome mostrado da forma de pagamento. */
export function nomeForma(codigo) {
  return nomeDaLista(FORMAS_PAGAMENTO, codigo)
}

/** `Recebido` e `Troco` só aparecem no pagamento em dinheiro. */
export function mostraTroco(pedido) {
  return pedido?.formaPagamento === FORMA_DINHEIRO
}
