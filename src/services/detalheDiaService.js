import { requisitar } from './api.js'

/**
 * Detalhe de um dia encerrado: o dia, o resumo, os valores do fechamento, as
 * movimentações, os itens vendidos e os pedidos, lidos de uma vez pelo
 * servidor. A rota só lê. A falha chega como ErroApi, com o status e a
 * mensagem preservados para a janela separar as recusas (404 e 422) da falha
 * de carregamento.
 */
export function obterDetalhe(diaId) {
  return requisitar(`/api/v1/dias/${encodeURIComponent(String(diaId))}/detalhe`)
}
