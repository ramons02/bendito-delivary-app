import {
  BOTOES_LINHA,
  DIA_EM_ANDAMENTO,
  TEXTOS_LISTA_PEDIDOS as T,
} from '../constants/listaPedidos.js'
import { horaDoRegistro, nomeFormaPagamento } from '../constants/movimentacoes.js'

/** Soma das quantidades dos itens do pedido. */
export function quantidadeItens(pedido) {
  return (pedido?.itens ?? []).reduce((soma, item) => soma + (Number(item.quantidade) || 0), 0)
}

/** `1 item` no singular e `N itens` no plural. */
export function textoQuantidade(quantidade) {
  return `${quantidade} ${quantidade === 1 ? T.ITEM : T.ITENS}`
}

/**
 * Linha de apoio do pedido: `hh:mm · 1 item · <forma>`. O horário é recortado
 * do texto de `registradoEm`, já no fuso do restaurante, sem converter para o
 * fuso do aparelho, e a forma usa o nome mostrado na venda.
 */
export function textoLinhaPedido(pedido) {
  return [
    horaDoRegistro(pedido?.registradoEm),
    textoQuantidade(quantidadeItens(pedido)),
    nomeFormaPagamento(pedido?.formaPagamento),
  ].join(' · ')
}

/**
 * Botões da linha: `Reimprimir` sempre; `WhatsApp` no pedido não cancelado,
 * também no dia encerrado; `Cancelar pedido` só no pedido não cancelado de um
 * dia em andamento.
 */
export function botoesDaLinha(pedido, estadoDia) {
  const botoes = [BOTOES_LINHA.REIMPRIMIR]
  if (!pedido?.cancelado) botoes.push(BOTOES_LINHA.WHATSAPP)
  if (!pedido?.cancelado && estadoDia === DIA_EM_ANDAMENTO) botoes.push(BOTOES_LINHA.CANCELAR)
  return botoes
}
