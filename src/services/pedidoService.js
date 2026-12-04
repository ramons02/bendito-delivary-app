import { montarCorpoPedido } from '../utils/pedido.js'
import { requisitar } from './api.js'

/**
 * Registra o pedido no dia exibido e devolve o pedido gravado, com o número do
 * dia. O corpo é montado por `montarCorpoPedido`: a tela envia o total que
 * mostrou e os itens com a quantidade, e o servidor recalcula o total, numera o
 * pedido e lança a venda ligada. A falha chega como ErroApi, com o status e a
 * mensagem do corpo (zero na falha de rede).
 */
export function registrarPedido(diaId, dados) {
  return requisitar(`/api/v1/dias/${encodeURIComponent(String(diaId))}/pedidos`, {
    metodo: 'POST',
    corpo: montarCorpoPedido(dados),
  })
}

/**
 * Lê um pedido do dia, com o estado atual do cancelamento, para a janela do
 * pedido aberta pela reimpressão. Só leitura. A falha chega como ErroApi, com
 * o status e a mensagem do corpo (zero na falha de rede).
 */
export function buscarPedido(diaId, pedidoId) {
  const dia = encodeURIComponent(String(diaId))
  const pedido = encodeURIComponent(String(pedidoId))
  return requisitar(`/api/v1/dias/${dia}/pedidos/${pedido}`)
}
