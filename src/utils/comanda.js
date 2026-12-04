import { dataHoraCupom, nomeCanal } from './cupom.js'

/**
 * Conteúdo da comanda da cozinha, montado uma única vez a partir do pedido
 * gravado: o número, a data e a hora do registro (`dd/mm/aaaa às hh:mm`, sem o
 * fuso do aparelho), o nome do canal, o cliente, os itens com a quantidade e o
 * nome gravado, na ordem do pedido, a observação (ou `null` quando não há) e
 * o indicador de cancelado. Não leva preço, total, forma de pagamento, valor
 * recebido, troco nem telefone. A comanda impressa desenha este objeto, e a
 * comanda em texto parte dele.
 */
export function montarComanda(pedido) {
  const itens = Array.isArray(pedido?.itens) ? pedido.itens : []
  const observacao = typeof pedido?.observacao === 'string' ? pedido.observacao : ''
  return {
    numero: pedido?.numero,
    dataHora: dataHoraCupom(pedido?.registradoEm),
    canal: nomeCanal(pedido?.canal),
    cliente: pedido?.cliente,
    itens: itens.map((item) => ({ quantidade: item.quantidade, nome: item.nome })),
    observacao: observacao.trim() ? observacao : null,
    cancelado: Boolean(pedido?.cancelado),
  }
}
